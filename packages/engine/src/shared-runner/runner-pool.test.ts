import { sidequestTest, SidequestTestFixture } from "@/tests/fixture";
import { AbortReasonMessage, JobData, JobTimeout } from "@sidequest/core";
import { MessagePort } from "node:worker_threads";
import Piscina from "piscina";
import { beforeEach, describe, expect, vi } from "vitest";
import { DummyJob } from "../test-jobs/dummy-job";
import { RunnerPool } from "./runner-pool";

const piscinaMockInstance = {
  run: vi.fn().mockResolvedValue({ type: "completed", result: "ok" }),
  destroy: vi.fn().mockResolvedValue(undefined),
};

vi.mock("piscina", () => {
  return {
    default: vi.fn().mockImplementation(function () {
      return piscinaMockInstance;
    }),
  };
});

describe("RunnerPool", () => {
  let pool: RunnerPool;
  let jobData: JobData;

  beforeEach<SidequestTestFixture>(async ({ backend, config }) => {
    const job = new DummyJob();
    await job.ready();

    jobData = await backend.createNewJob({
      class: job.className,
      script: job.script,
      args: [],
      attempt: 0,
      queue: "default",
      constructor_args: [],
      state: "waiting",
    });

    pool = new RunnerPool(config);
  });

  sidequestTest("passes the abort signal straight to piscina when grace is 0", async ({ config }) => {
    const signal = new AbortController().signal;
    const result = await pool.run(jobData, signal);

    expect(result).toEqual({ type: "completed", result: "ok" });
    expect(piscinaMockInstance.run).toHaveBeenCalledWith({ jobData, config }, { signal });
  });

  sidequestTest("rejects without running the job when the signal is already aborted", async () => {
    const controller = new AbortController();
    controller.abort(new Error("already gone"));

    await expect(pool.run(jobData, controller.signal)).rejects.toThrow("already gone");
    expect(piscinaMockInstance.run).not.toHaveBeenCalled();
  });

  sidequestTest(
    "with a grace period, delivers the abort over a port and hard-kills after the grace",
    async ({ config }) => {
      vi.useFakeTimers();
      try {
        const gracePool = new RunnerPool({ ...config, abortGracePeriodMs: 1000 });

        let capturedPort: MessagePort | undefined;
        let hardKillSignal: AbortSignal | undefined;
        piscinaMockInstance.run.mockImplementationOnce(
          (value: { abortPort: MessagePort }, opts: { signal: AbortSignal }) => {
            capturedPort = value.abortPort;
            hardKillSignal = opts.signal;
            // Resolve only once piscina is asked to terminate (hard kill).
            return new Promise((resolve) =>
              opts.signal.addEventListener("abort", () => resolve({ type: "completed", result: "killed" })),
            );
          },
        );

        const controller = new AbortController();
        const runPromise = gracePool.run(jobData, controller.signal);

        const message = new Promise<AbortReasonMessage>((resolve) =>
          capturedPort!.once("message", (m: AbortReasonMessage) => resolve(m)),
        );

        controller.abort(new JobTimeout(5000));

        expect(await message).toEqual({ kind: "timeout", timeoutMs: 5000 });
        expect(hardKillSignal!.aborted).toBe(false);

        // Grace elapses -> piscina is asked to terminate the worker.
        await vi.advanceTimersByTimeAsync(1000);
        expect(hardKillSignal!.aborted).toBe(true);

        await runPromise;
      } finally {
        vi.useRealTimers();
      }
    },
  );

  sidequestTest("passes execArgv to piscina when configured", ({ config }) => {
    vi.mocked(Piscina).mockClear();

    new RunnerPool({ ...config, execArgv: ["-r", "tsconfig-paths/register"] });

    expect(Piscina).toHaveBeenCalledWith(expect.objectContaining({ execArgv: ["-r", "tsconfig-paths/register"] }));
  });

  sidequestTest("does not set execArgv on piscina when none is configured", ({ config }) => {
    vi.mocked(Piscina).mockClear();

    new RunnerPool({ ...config, execArgv: [] });

    const options = vi.mocked(Piscina).mock.calls[0][0] as Record<string, unknown>;
    expect(options).not.toHaveProperty("execArgv");
  });

  sidequestTest("should call pool.destroy", () => {
    pool.destroy();
    expect(piscinaMockInstance.destroy).toHaveBeenCalled();
  });
});
