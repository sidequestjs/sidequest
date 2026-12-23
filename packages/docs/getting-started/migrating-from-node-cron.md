---
outline: deep
title: Migrating from node-cron
description: How to move node-cron tasks to Sidequest recurring jobs, and what changes when a callback becomes a persisted job.
---

# Migrating from node-cron

Sidequest uses [node-cron](https://www.npmjs.com/package/node-cron) for its own schedules, so your cron expressions carry over unchanged. What changes is what a tick does: node-cron runs your callback directly, while Sidequest **enqueues a job** in your database and the engine runs it, with retries and a [dashboard](/resources/dashboard) entry.

If your tasks are cheap, run in a single process, and can be skipped when they fail, node-cron on its own may be all you need.

## Mental model

| node-cron                                 | Sidequest                                                                               |
| ----------------------------------------- | --------------------------------------------------------------------------------------- |
| `cron.schedule(expression, callback)`     | `await Sidequest.build(MyJob).schedule(expression, ...args)`                            |
| Callback function, or path to a task file | A [`Job` class](/guide/jobs/class) with an `async run(...args)` method, in its own file |
| Variables captured by the callback        | Serializable arguments passed to `run(...args)`                                         |
| `{ timezone: "Europe/Berlin" }`           | `.scheduleOptions({ timezone: "Europe/Berlin" })`                                       |
| `{ noOverlap: true }`                     | `.unique(true)` (see [Overlapping runs](#overlapping-runs))                             |
| `{ distributed: true }`                   | `.unique({ period })` (see [Multiple instances](#multiple-instances))                   |
| `task.stop()`                             | The same: `schedule()` resolves to the node-cron task                                   |
| `task.on("execution:failed", ...)`        | Automatic retries, and the error stored on the job                                      |

## Moving a task

Install Sidequest and a [backend driver](/production/backends), then move the callback body into a job class.

::: code-group

```typescript [node-cron]
import cron from "node-cron";

const region = "us-east";

cron.schedule(
  "0 8 * * *",
  async () => {
    await sendSalesReport(region);
  },
  { timezone: "America/New_York" },
);
```

```typescript [Sidequest]
// jobs/SalesReportJob.ts
import { Job } from "sidequest";
import { sendSalesReport } from "../reports.js";

export class SalesReportJob extends Job {
  async run(region: string) {
    await sendSalesReport(region);
  }
}

// app.ts
import { Sidequest } from "sidequest";
import { SalesReportJob } from "./jobs/SalesReportJob.js";

await Sidequest.start({
  backend: { driver: "@sidequest/postgres-backend", config: process.env.DATABASE_URL! },
});

await Sidequest.build(SalesReportJob)
  .unique({ period: "minute" })
  .scheduleOptions({ timezone: "America/New_York" })
  .schedule("0 8 * * *", "us-east");
```

:::

As with node-cron, schedules live in memory: register them every time the app starts. Ticks that pass while the app is down are not backfilled. `schedule()` is async and rejects on an invalid expression, so `await` it.

## What is genuinely different

### Jobs do not share memory with your app

By default jobs run in a worker thread of a forked process, so `run` cannot see variables, caches or connections your app set up at runtime. Pass what it needs as arguments, or create it inside the job. If a job must reach live in-process state, see [Execution Modes](/production/execution-modes).

### Failed runs are retried

node-cron logs a failed callback and waits for the next tick. Sidequest retries the job, up to 5 attempts in total by default, so make tasks safe to run more than once, or set `.maxAttempts(1)` to keep the old behavior.

### Overlapping runs

node-cron's `noOverlap` covers the whole callback. In Sidequest the scheduled callback only enqueues, so `noOverlap` in `.scheduleOptions()` does not stop a tick from adding a job while the previous one is still running. Use one of these instead:

- `.unique(true)` skips the tick while an earlier job of the same class is waiting, running or due for a retry.
- A [queue](/guide/queues/concurrency) with `concurrency: 1` keeps every tick and runs the jobs one at a time. The limit applies to each running engine.

### Multiple instances

Every instance that registers a schedule enqueues its own job per tick. `.unique({ period })` admits one job per calendar window (in UTC), whichever instance ticks first. `"minute"` suits any five-field expression. A period longer than the gap between ticks drops some of them.

Uniqueness is per job class. If you schedule one class several times with different arguments, add `withArgs: true`. A second `.unique()` call replaces the first, so the two modes cannot be combined. If runs must also never overlap, register the schedule on one instance only and use `.unique(true)`; any instance can still run the job.

A tick skipped by `.unique()` is logged by node-cron as a `DuplicatedJobError`. That is expected and does not stop the schedule.

## Next steps

- [Recurring Jobs](/guide/jobs/recurring) - scheduling reference
- [Enqueueing Jobs](/guide/jobs/enqueueing) - retries, uniqueness and the other builder options
- [Backends](/production/backends) - choose and configure your database driver
