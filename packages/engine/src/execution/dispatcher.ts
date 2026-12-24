import { Backend } from "@sidequest/backend";
import { JobData, logger } from "@sidequest/core";
import { ExecutorManager } from "./executor-manager";
import { QueueManager } from "./queue-manager";

/**
 * Dispatcher for managing job execution and queue polling.
 */
export class Dispatcher {
  /** Indicates if the dispatcher is currently running */
  private isRunning = false;

  /**
   * Creates a new Dispatcher.
   * @param backend The backend instance.
   * @param queueManager The queue manager instance.
   * @param executorManager The executor manager instance.
   */
  constructor(
    private backend: Backend,
    private queueManager: QueueManager,
    private executorManager: ExecutorManager,
    private sleepDelay: number,
  ) {}

  /**
   * Main loop for polling queues and dispatching jobs.
   * @private
   */
  private async listen() {
    while (this.isRunning) {
      try {
        const queues = await this.queueManager.getActiveQueuesWithRunnableJobs();

        let shouldSleep = true;

        for (const queue of queues) {
          if (!this.queueManager.canProcess(queue.name)) continue;
          const availableSlots = this.executorManager.availableSlotsByQueue(queue);
          if (availableSlots <= 0) {
            logger("Dispatcher").debug(`Queue ${queue.name} limit reached!`);
            await this.sleep(this.sleepDelay);
            continue;
          }

          const globalSlots = this.executorManager.availableSlotsGlobal();
          if (globalSlots <= 0) {
            logger("Dispatcher").debug(`Global concurrency limit reached!`);
            await this.sleep(this.sleepDelay);
            continue;
          }

          const jobs: JobData[] = await this.backend.claimPendingJob(queue.name, Math.min(availableSlots, globalSlots));

          if (jobs.length > 0) {
            // if a job was found on any queue do not sleep
            shouldSleep = false;
          }

          for (const job of jobs) {
            // adds jobs to active sets before execution to avoid race conditions
            // because the execution is not awaited. This way we ensure that available slots
            // are correctly calculated.
            this.executorManager.queueJob(queue, job);
            // does not await for job execution. Guard against any unexpected rejection so a single
            // job can never crash the engine with an unhandled promise rejection.
            void this.executorManager.execute(queue, job).catch((error: unknown) => {
              logger("Dispatcher").error(`Unexpected error executing job ${job.id}:`, error);
            });
          }
        }

        if (shouldSleep) {
          await this.sleep(this.sleepDelay);
        }
      } catch (error) {
        // A transient backend error (e.g. a dropped DB connection) must not end the loop, otherwise
        // no job would ever be claimed again and they would pile up in waiting state.
        logger("Dispatcher").error("Dispatcher polling iteration failed, retrying:", error);
        await this.sleep(this.sleepDelay);
      }
    }
  }

  /**
   * Sleeps for the given delay in milliseconds.
   * @param delay The delay in milliseconds.
   * @returns A promise that resolves after the delay.
   * @private
   */
  private sleep(delay: number): Promise<void> {
    return new Promise((r) => setTimeout(r, delay));
  }

  /**
   * Starts the dispatcher loop.
   */
  start() {
    logger("Dispatcher").debug(`Starting dispatcher...`);
    this.isRunning = true;
    void this.listen().catch((error: unknown) => {
      logger("Dispatcher").error("Dispatcher polling loop crashed unexpectedly:", error);
    });
  }

  /**
   * Stops the dispatcher and waits for all active jobs to finish.
   * @returns A promise that resolves when all jobs are finished.
   */
  async stop() {
    this.isRunning = false;
    await this.executorManager.destroy();
  }
}
