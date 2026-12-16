import { renderToStaticMarkup } from "react-dom/server";
import { expect, it } from "vitest";
import { DashboardView } from "../src/client/App.js";
import { openDatabase } from "../src/server/database.js";
import { getMetrics, getPipeline, getRecommendation, listOpportunities } from "../src/server/repository.js";
import type { DashboardPayload, OpportunityStatus } from "../src/shared/types.js";

function renderFiltered(filters: { query?: string; status?: OpportunityStatus }) {
  const db = openDatabase(":memory:");
  try {
    const opportunities = listOpportunities(db, filters);
    const data: DashboardPayload = {
      user: { id: "example", name: "Example", email: "example@example.test", role: "Reviewer" },
      opportunities,
      metrics: getMetrics(opportunities, db),
      pipeline: getPipeline(opportunities),
      recommendation: getRecommendation(opportunities),
      activities: [],
      experiments: []
    };
    return renderToStaticMarkup(
      <DashboardView data={data} onSelect={() => {}} onMove={() => {}} onCreateOpen={() => {}} />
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
