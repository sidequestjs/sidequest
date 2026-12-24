---
outline: deep
title: FAQ
description: "FAQ: Does Sidequest need Redis? Does it run on Bun? Is it production-ready? How does it compare to BullMQ and pg-boss? Common questions answered."
---

# Frequently Asked Questions (FAQ)

This page offers answers to some of the most common questions about Sidequest.js. If you have a question that isn't covered here, we ask you to take a closer look at the [documentation](/introduction/why) - usually your question is answered there. However, if you still haven't got an answer to your doubt, please feel free to [open an issue](https://github.com/sidequestjs/sidequest/issues).

## What is Sidequest.js?

Sidequest is an open-source, production-grade, distributed background job processor for Node.js. Instead of requiring Redis, it persists jobs in the database you already run (PostgreSQL, MySQL, SQLite, or MongoDB). It is a [BullMQ](https://docs.sidequestjs.com/getting-started/migrating-from-bullmq) and pg-boss alternative, with a built-in web dashboard.

## Does Sidequest need Redis?

No. That is the whole point. Most Node.js job queues (Bull, BullMQ, Bee-Queue) require Redis. Sidequest stores jobs in your existing SQL or document database instead, so there is no separate Redis service to provision, secure, pay for, or monitor. See [Why Sidequest](/introduction/why).

## Does Sidequest run on Bun?

Not yet. Sidequest targets **Node.js (>= 22.6.0)**. Bun support is [tracked here](https://github.com/sidequestjs/sidequest/issues/72). It is not a Bun-only or Bun-first library.

## Is Sidequest production-ready, or only for small apps?

It is built for production. Jobs are durably persisted in your database and claimed atomically (`SELECT ... FOR UPDATE SKIP LOCKED` on Postgres/MySQL), so each job runs exactly once even across multiple instances. The engine runs in a forked process and executes jobs in worker threads. It scales from a single node to a distributed multi-node deployment. PostgreSQL is recommended for production; SQLite is intended for local development and tests.

## How does Sidequest compare to BullMQ, pg-boss, Solid Queue, or Oban?

Sidequest shares the "skip Redis, reuse your database" thesis of [Solid Queue](https://dev.37signals.com/introducing-solid-queue/) (Rails) and [Oban](https://getoban.pro/) (Elixir). Compared to **BullMQ** (Redis-based), Sidequest removes the dedicated Redis instance; BullMQ has a higher throughput ceiling on a dedicated cluster, while Sidequest optimizes for operational simplicity. Compared to **pg-boss** (Postgres-only) and **Agenda** (Mongo-only), Sidequest supports multiple databases, ships a dashboard, and isolates jobs in worker threads. See the [comparison](https://sidequestjs.com/vs-bullmq) and the [migration guide](https://docs.sidequestjs.com/getting-started/migrating-from-bullmq).

## What is a Queue?

Each queue is a separate logical channel, with its own concurrency, priority, and state configuration.

More info: [Queues Documentation](/guide/queues/index.md)

## What is a Job?

A job in Sidequest.js is a unit of work that can be executed asynchronously. Jobs are stored in a backend (database) and processed by workers in a queue-based system.

More info: [Jobs Documentation](/guide/jobs/index.md)

## Can I use Sidequest without a dashboard?

Absolutely. To do so, pass a configuration object to the `Sidequest.start` with the `dashboard.enabled` property set to `false`.

```typescript
await Sidequest.start({
  dashboard: {
    enabled: false,
  },
});
```

More info: [Dashboard Documentation](/resources/dashboard)

## Can I use Sidequest without processing jobs - no workers?

Yes, you can start Sidequest without processing jobs by using `Sidequest.configure(...)`. This will enable you to enqueue jobs without starting any workers.

More info: [Engine Documentation](/api/sidequest)

## Can I start only the Dashboard?

Of course. Here's an example of how to start only the Dashboard:

```typescript
import { SidequestDashboard } from "@sidequest/dashboard";

const dashboard = new SidequestDashboard();

await dashboard.start({
  enabled: true,
  port: 8678,
  backendConfig: {
    driver: "@sidequest/postgres-backend",
    config: "postgresql://localhost:5432/sidequest",
  },
});
```

More info: [Starting only the Dashboard](/resources/dashboard#starting-only-the-dashboard)

## Can I use Sidequest without a database?

No. You need a database to store information about jobs, queues, and their states.

More info: [Backend Documentation](/production/backends)

## Which databases are supported by Sidequest.js?

PostgreSQL, MongoDB, MySQL, and SQLite. We recommend PostgreSQL for production use.

More info: [Backend Documentation](/production/backends)

## How does Sidequest load my job script?

Sidequest.js uses dynamic imports to load your job scripts. By specifying the job's type during `Sidequest.build`, Sidequest will automatically find the script and load it.

More info: [Job Script Detection](/guide/jobs/class#job-script-detection)

## How do I avoid the automatic job script detection?

If you want to control the importing/exporting of job classes manually, you can use the [Manual Job Resolution](/production/manual-resolution) feature.
By adding a `sidequest.jobs.js` file that exports all your job classes, you can avoid the chain of `../../../` relative paths.

## Can I run a function directly as a job?

No. Sidequest requires you to create a job class that extends the `Job` base class. This ensures that your job has the necessary structure and methods to be processed correctly.

More info: [Job Class](/guide/jobs/class)

## Sidequest is not finding my job script, what do I do?

Well, in this case, maybe your job is compiled and bundled differently than expected. If you are using Nuxt, Next.js, or something similar, the tool might be bundling your job into a script where it is inaccessible. For now, Sidequest does not support these frameworks out of the box. You can work around it by creating a separate module or package for your jobs, compiled without those frameworks or doing a few shenanigans to make it work.

You can probably find a few workarounds [like this](https://github.com/sidequestjs/sidequest/issues/86) in the [issues](https://github.com/sidequestjs/sidequest/issues) section of our repository.

## My Sidequest instances are running jobs from all queues, how do I restrict them?

Yes. Use `Sidequest.start({ processQueues: ["emails"] })` to limit this worker to the `emails` queue. Omit `processQueues` to process all active queues or pass `[]` to process none. The `queues` option still controls queue settings. Enqueueing, dashboard operations, stale job recovery and cleanup remain backend-wide.

## My lower priority queues are not being processed, what do I do?

Sidequest processes jobs based on their priority. If you have high-priority queues with a lot of jobs, they may be consuming all the available worker capacity, leaving no room for lower-priority queues. [Sidequest Pro](https://sidequestjs.com/plans/) will implement a few strategies to mitigate this issue.

## How do I see the result of a job?

You can use the job operations from the `Sidequest` class to fetch the job and check its result.

```typescript
const job = await Sidequest.job.get(jobId);
console.log(job.result);
```

More info: [Using Sidequest.job and Sidequest.queue](/api/sidequest#using-sidequest-job-and-sidequest-queue)

## I have jobs in the `running` state, but no workers are running. What do I do?

Sidequest will automatically clear stale jobs in the `running` state after a certain timeout. This timeout is configurable via config options passed to `Sidequest.start` or `Sidequest.configure`. You can also manually clear them if you like.

More info: [Stale Job Recovery](/production/graceful-shutdown#stale-job-recovery)

## What is a scheduled/recurring job?

A scheduled/recurring job is a job that is set to run at specific intervals or times, defined by a cron expression. This allows you to automate tasks that need to be performed regularly without manual intervention.

However, scheduled jobs are a bit different from regular jobs. When you call `Sidequest.build(MyJob).schedule("* * * * *")`, Sidequest creates a cron that, when executed, will enqueue a new instance of `MyJob`. This means that the scheduled job itself is not the one doing the work; instead, it acts as a trigger to create and enqueue the actual job you want to run.

Scheduled jobs (crons) are not persisted in the database, even though the jobs they create are. If you restart your Sidequest instance, you will need to re-register your scheduled jobs to ensure they continue to run as expected.

More info: [.schedule](/guide/jobs/enqueueing#schedule-cronexpression-string-args-unknown)

## Can I run TypeScript jobs directly?

Yes, but only if you are using [Node.js >= v23.6.0](https://nodejs.org/en/learn/typescript/run-natively) which has native support for TypeScript. If you are using an older version of Node.js, you will need to compile your TypeScript jobs to JavaScript before running them with Sidequest.

## Is Sidequest.js free to use?

Yes, Sidequest.js is 100% free and open-source under the LGPL-3.0 license.

## How can I contribute to Sidequest.js?

Great question! We welcome contributions from the community. You can contribute by reporting issues, suggesting features, or submitting pull requests on our [GitHub repository](https://github.com/sidequestjs/sidequest). Check out our [contributing guidelines](https://github.com/sidequestjs/sidequest/blob/master/CONTRIBUTING.md) for more details.

## But Senpai, I have a question that isn't answered here!

If your question isn't covered in this FAQ, please take a closer look at the [documentation](/introduction/why). Try using the search functionality up top as well. If you still haven't got an answer to your doubt, feel free to [open an issue](https://github.com/sidequestjs/sidequest/issues), but please make sure to check if your question has already been asked before.
