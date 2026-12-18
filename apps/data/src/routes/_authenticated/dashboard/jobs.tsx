import Button from "@dqc/ui/Button";
import { LocalTime } from "@dqc/ui/LocalTime";
import Main from "@dqc/ui/Main";
import { useToast } from "@dqc/ui/Toast";
import { createFileRoute, useRouter } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { PlayIcon } from "lucide-react";
import { useEffect, useState } from "react";
import { pageTitle } from "@/lib/app";
import { JOBS, type JobName, type JobRunStatus } from "@/lib/jobs";
import { getJobs, runJobNow } from "@/server/functions/jobs.functions";

export const Route = createFileRoute("/_authenticated/dashboard/jobs")({
  staticData: { breadcrumb: "Jobs" },
  loader: () => getJobs(),
  head: () => ({ meta: [{ title: pageTitle("Jobs") }] }),
  component: RouteComponent,
});

type JobsData = Awaited<ReturnType<typeof getJobs>>;
type JobItem = JobsData["jobs"][number];
type RunItem = JobsData["runs"][number];

/** How often the page reloads while a run is in progress, in milliseconds. */
const POLL_INTERVAL = 2000;

const STATUS_LABELS: Record<JobRunStatus, string> = {
  running: "Running",
  succeeded: "Succeeded",
  failed: "Failed",
  interrupted: "Interrupted",
};

const STATUS_CLASSES: Record<JobRunStatus, string> = {
  running: "text-sky-300",
  succeeded: "text-emerald-300",
  failed: "text-rose-300",
  interrupted: "text-yellow-200",
};

const jobTitle = (name: string) =>
  JOBS.find((job) => job.name === name)?.title ?? name;

function startedBy(run: RunItem) {
  switch (run.trigger) {
    case "schedule":
      return "on schedule";
    case "cli":
      return "from the command line";
    case "dashboard":
      return `by ${run.startedBy ?? "someone who's since left"}`;
  }
}

/** E.g. "42ms", "3.1s" or "3m 12s". */
function formatDuration(started_at: Date, finished_at: Date) {
  const milliseconds =
    new Date(finished_at).getTime() - new Date(started_at).getTime();
  if (milliseconds < 1000) return `${Math.max(0, milliseconds)}ms`;
  const seconds = milliseconds / 1000;
  if (seconds < 60) return `${seconds.toFixed(1)}s`;
  return `${Math.floor(seconds / 60)}m ${Math.round(seconds % 60)}s`;
}

/** How a run went, when it started, and what started it. */
function RunLine({ run }: { run: RunItem }) {
  return (
    <>
      <span className={STATUS_CLASSES[run.status]}>
        {STATUS_LABELS[run.status]}
      </span>
      , {startedBy(run)}, <LocalTime date={run.startedAt} />
      {run.finishedAt &&
        `, took ${formatDuration(run.startedAt, run.finishedAt)}`}
    </>
  );
}

/** What a run did, or why it failed or stopped. */
function RunResult({ run }: { run: RunItem }) {
  return (
    <>
      {run.summary && <p className="text-sm text-neutral-300">{run.summary}</p>}
      {run.error && (
        <pre className="overflow-x-auto text-sm whitespace-pre-wrap text-red-300">
          {run.error}
        </pre>
      )}
    </>
  );
}

function RouteComponent() {
  const { jobs, runs } = Route.useLoaderData();
  const router = useRouter();
  const toast = useToast();
  const run_now = useServerFn(runJobNow);
  const [starting, set_starting] = useState<JobName | null>(null);

  // Follows runs in progress until they finish.
  const is_running = jobs.some((job) => job.last_run?.status === "running");
  useEffect(() => {
    if (!is_running) return;
    const timer = setInterval(() => void router.invalidate(), POLL_INTERVAL);
    return () => clearInterval(timer);
  }, [is_running, router]);

  const start = async (job: JobItem) => {
    if (starting) return;
    set_starting(job.name);
    try {
      const result = await run_now({ data: { name: job.name } });
      if (result.status === "busy") {
        toast.warning({ title: `${job.title} is already running` });
      } else {
        toast.success({ title: `Started ${job.title}` });
      }
    } catch (error) {
      toast.danger({
        title: `Couldn't start ${job.title}`,
        description: error instanceof Error ? error.message : undefined,
      });
    } finally {
      set_starting(null);
      await router.invalidate();
    }
  };

  return (
    <Main>
      <section className="flex flex-col gap-4">
        <h2 className="text-2xl font-semibold">Jobs</h2>
        <p className="-mt-2 text-sm text-neutral-300">
          The data platform runs these on their schedules, in the server's time
          zone (UTC in production). Run now starts one at once. Only one run of
          a job happens at a time.
        </p>
        <ul className="flex flex-col gap-2">
          {jobs.map((job) => (
            <li
              key={job.name}
              className="flex items-start gap-4 border border-neutral-700 p-3"
            >
              <div className="flex min-w-0 flex-1 flex-col gap-1">
                <h3 className="font-medium">{job.title}</h3>
                <p className="text-sm text-neutral-300">{job.description}</p>
                <p className="text-sm text-neutral-300">
                  Schedule: <code>{job.schedule}</code>
                  {job.next_run && (
                    <>
                      , next <LocalTime date={job.next_run} />
                    </>
                  )}
                </p>
                <p className="text-sm" aria-live="polite">
                  {job.last_run ? (
                    <>
                      Last run: <RunLine run={job.last_run} />
                    </>
                  ) : (
                    <span className="text-neutral-300 italic">
                      Hasn't run yet
                    </span>
                  )}
                </p>
              </div>
              <Button
                aria-disabled={starting !== null}
                className="aria-disabled:opacity-50"
                onClick={() => void start(job)}
              >
                <PlayIcon strokeWidth={1.5} size={16} aria-hidden />
                <span>Run now</span>
              </Button>
            </li>
          ))}
        </ul>
      </section>

      <section className="flex flex-col gap-4">
        <h2 className="text-2xl font-semibold">Recent runs</h2>
        {runs.length === 0 ? (
          <p className="text-neutral-300 italic">No runs yet</p>
        ) : (
          <ul className="flex flex-col gap-2">
            {runs.map((run) => (
              <li
                key={run.id}
                className="flex flex-col gap-1 border border-neutral-700 p-3"
              >
                <p>
                  <span className="font-semibold">{jobTitle(run.job)}</span>,
                  run {run.id}: <RunLine run={run} />
                </p>
                <RunResult run={run} />
              </li>
            ))}
          </ul>
        )}
      </section>
    </Main>
  );
}
