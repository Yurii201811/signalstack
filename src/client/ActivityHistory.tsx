import { ChevronLeft, ChevronRight, RefreshCw } from "lucide-react";
import { useEffect, useState } from "react";
import { activityTypes, type ActivityPage, type ActivityType } from "../shared/types";
import { api } from "./api";

const labels: Record<ActivityType, string> = {
  captured: "Captured",
  scored: "Scored",
  moved: "Moved",
  validated: "Validated",
  experiment: "Experiment",
  note: "Note"
};

const stamp = new Intl.DateTimeFormat("en-GB", {
  day: "numeric", month: "short", year: "numeric",
  hour: "2-digit", minute: "2-digit", second: "2-digit",
  hourCycle: "h23", timeZone: "UTC"
});

export function ActivityRows({ activities }: Pick<ActivityPage, "activities">) {
  if (!activities.length) {
    return <p className="history-empty">No events match this view. Choose another activity type or refresh.</p>;
  }
  return (
    <ol className="history-list" aria-label="Workspace events">
      {activities.map((item) => (
        <li key={item.id}>
          <span className={"event-kind event-" + item.type}>{labels[item.type]}</span>
          <div>
            <strong>{item.message}</strong>
            <span>{item.actor}</span>
          </div>
          <time dateTime={item.createdAt}>{stamp.format(new Date(item.createdAt))} UTC</time>
        </li>
      ))}
    </ol>
  );
}

interface View {
  type?: ActivityType;
  cursors: string[];
}

export function ActivityHistory() {
  const [view, setView] = useState<View>({ cursors: [] });
  const [result, setResult] = useState<{ view: View; data?: ActivityPage; error?: string }>();
  // Associate results with the exact request, including refreshes of the same page.
  const current = result?.view === view ? result : undefined;
  const page = current?.data;
  const next = page?.nextBefore;
  const number = view.cursors.length + 1;

  useEffect(() => {
    const controller = new AbortController();
    api.activities({ type: view.type, before: view.cursors.at(-1) }, controller.signal)
      .then((data) => {
        if (!controller.signal.aborted) setResult({ view, data });
      })
      .catch((error: Error) => {
        if (!controller.signal.aborted) setResult({ view, error: error.message });
      });
    return () => controller.abort();
  }, [view]);

  function latest(type?: ActivityType) {
    setView({ type, cursors: [] });
  }

  return (
    <section className="panel history-panel" aria-label="Activity history">
      <div className="history-tools">
        <label>
          <span>Activity type</span>
          <select value={view.type ?? ""} onChange={(event) => latest((event.target.value || undefined) as ActivityType | undefined)}>
            <option value="">All types</option>
            {activityTypes.map((type) => <option key={type} value={type}>{labels[type]}</option>)}
          </select>
        </label>
        <button className="secondary-button" onClick={() => latest(view.type)}>
          <RefreshCw size={16} /> {number === 1 ? "Refresh" : "Latest"}
        </button>
        <nav aria-label="History pages">
          <button
            className="secondary-button"
            disabled={number === 1}
            onClick={() => setView({ ...view, cursors: view.cursors.slice(0, -1) })}
          >
            <ChevronLeft size={16} /> Newer
          </button>
          <button
            className="secondary-button"
            disabled={!next}
            onClick={() => next && setView({ ...view, cursors: [...view.cursors, next] })}
          >
            Older <ChevronRight size={16} />
          </button>
        </nav>
      </div>
      <p className="history-state" role="status">
        {!current ? "Loading activity…" : page
          ? "Page " + number + " · " + page.activities.length + (page.activities.length === 1 ? " event" : " events") + (next ? "" : " · End of history")
          : "Could not load page " + number}
      </p>
      {current?.error && (
        <div className="error-banner" role="alert">
          {current.error} <button className="table-link" onClick={() => setView({ ...view })}>Retry</button>
        </div>
      )}
      {page && <ActivityRows activities={page.activities} />}
    </section>
  );
}
