import { renderToStaticMarkup } from "react-dom/server";
import { expect, it } from "vitest";
import { DashboardView, OpportunityModal, timeAgo } from "../src/client/App.js";
import { ActivityRows } from "../src/client/ActivityHistory.js";
import { openDatabase } from "../src/server/database.js";
import { getMetrics, getPipeline, getRecommendation, listOpportunities } from "../src/server/repository.js";
import type { DashboardPayload, Opportunity, OpportunityStatus } from "../src/shared/types.js";

const user = { id: "example", name: "Example", email: "example@example.test", role: "Reviewer" };

function renderFiltered(filters: { query?: string; status?: OpportunityStatus }) {
  const db = openDatabase(":memory:");
  try {
    const opportunities = listOpportunities(db, filters);
    const data: DashboardPayload = {
      user,
      opportunities,
      metrics: getMetrics(opportunities, db),
      pipeline: getPipeline(opportunities),
      recommendation: getRecommendation(opportunities),
      activities: [],
      experiments: []
    };
    return renderToStaticMarkup(
      <DashboardView data={data} onSelect={() => {}} onMove={() => {}} onCreateOpen={() => {}} onHistory={() => {}} />
    );
  } finally {
    db.close();
  }
}

it("summarizes filtered rows without inventing a previous period or recommending validated work", () => {
  const html = renderFiltered({ status: "validated", query: "Slack integration" });
  expect(html).toContain("1 added in 30 days");
  expect(html).toContain("1 currently validated");
  expect(html).toContain("1 contributing item");
  expect(html).toContain("All matching opportunities are validated");
  expect(html).not.toContain("View Opportunity");
  expect(html).not.toContain("vs last 30 days");
});

it("does not display a score, impact estimate in thousands or recommendation for an empty result", () => {
  const html = renderFiltered({ query: "fictional-no-match" });
  expect(html).toContain("No matching scores");
  expect(html).toContain("<strong>—</strong>");
  expect(html).toContain("<strong>$0</strong>");
  expect(html).toContain("No matching opportunities");
  expect(html).not.toContain("View Opportunity");
  expect(html).not.toContain("NaN");
});

it("distinguishes a fresh decision from one made an hour or a day earlier", () => {
  const now = Date.parse("2026-01-02T12:00:00.000Z");
  const ago = (seconds: number) => timeAgo(new Date(now - seconds * 1000).toISOString(), now);
  expect([59, 60, 3599, 3600, 86399, 86400].map(ago)).toEqual([
    "Just now", "1m ago", "59m ago", "1h ago", "23h ago", "1d ago"
  ]);
});

it("renders workspace events with exact UTC times, including a removed opportunity", () => {
  const html = renderToStaticMarkup(
    <ActivityRows activities={[{
      id: "removed", opportunityId: null, type: "note", actor: "Alex & Sam",
      message: "Retired <sample>", createdAt: "2026-03-29T01:30:01.123Z"
    }]} />
  );
  expect(html).toContain("29 Mar 2026, 01:30:01 UTC");
  expect(html).toContain("2026-03-29T01:30:01.123Z");
  expect(html).toContain("Alex &amp; Sam");
  expect(html).toContain("Retired &lt;sample&gt;");
  expect(renderToStaticMarkup(<ActivityRows activities={[]} />)).toContain("No events match");
});

it("offers one route to full history and only creates in the captured stage", () => {
  const html = renderFiltered({});
  expect(html).toContain('aria-label="View all activity"');
  expect(html.match(/Add opportunity/g)).toHaveLength(1);
});

it("uses the sample due date only when creating an opportunity", () => {
  const db = openDatabase(":memory:");
  try {
    const [opportunity] = listOpportunities(db);
    const renderModal = (initial?: Opportunity) =>
      renderToStaticMarkup(
        <OpportunityModal initial={initial} user={user} onClose={() => {}} onSubmit={async () => {}} />
      );

    expect(renderModal()).toContain('type="date" value="2026-07-15"');
    expect(renderModal({ ...opportunity, dueDate: "2027-02-03" })).toContain('type="date" value="2027-02-03"');
    expect(renderModal({ ...opportunity, dueDate: null })).toContain('type="date" value=""');
  } finally {
    db.close();
  }
});
