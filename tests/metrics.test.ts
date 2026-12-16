import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { openDatabase, type SignalStackDb } from "../src/server/database.js";
import { getMetrics, getRecommendation, listOpportunities, updateOpportunity } from "../src/server/repository.js";

const reviewer = { id: "user_demo", name: "Example reviewer", email: "example@example.test", role: "Reviewer" };
const day = 86_400_000;

describe("Portfolio metrics", () => {
  let db: SignalStackDb;

  beforeEach(() => {
    db = openDatabase(":memory:");
  });

  afterEach(() => db.close());

  it("does not mistake ordinary edits for a recent validation", () => {
    const [item] = listOpportunities(db, { status: "validated" });
    db.prepare("UPDATE activities SET created_at = ? WHERE type = 'validated'")
      .run(new Date(Date.now() - 45 * day).toISOString());
    updateOpportunity(db, item.id, { title: "Revised example title" }, reviewer);
    expect(getMetrics(listOpportunities(db), db).validated30d).toBe(0);
    expect(getMetrics(listOpportunities(db, { query: "Revised example title" }), db).validated30d).toBe(0);
  });

  it("keeps an older workspace item with no validation history out of the 30-day count", () => {
    const [item] = listOpportunities(db, { status: "captured" });
    // Simulate a legacy seed that only recorded the stage, without a validation activity.
    db.prepare("UPDATE opportunities SET status = 'validated' WHERE id = ?").run(item.id);
    updateOpportunity(db, item.id, { title: "Legacy example with no event" }, reviewer);
    const matching = listOpportunities(db, { status: "validated", query: "Legacy example with no event" });
    expect(getMetrics(matching, db)).toMatchObject({ totalOpportunities: 1, validated30d: 0 });
  });

  it("counts each matching item once and stops counting it after reopening", () => {
    const [item] = listOpportunities(db, { status: "captured" });
    const title = "Synthetic validation timeline";
    const filtered = () => getMetrics(listOpportunities(db, { query: title }), db);
    updateOpportunity(db, item.id, { title, status: "validated" }, reviewer);
    expect(filtered().validated30d).toBe(1);
    updateOpportunity(db, item.id, { status: "in_progress" }, reviewer);
    expect(filtered().validated30d).toBe(0);
    updateOpportunity(db, item.id, { status: "validated" }, reviewer);
    // Recent activity only shows eight rows. Older events still count.
    for (let n = 0; n < 10; n++) updateOpportunity(db, item.id, { owner: "Reviewer " + n }, reviewer);
    expect(filtered()).toMatchObject({ validated30d: 1, totalOpportunities: 1, inProgress: 0 });
    expect(getMetrics(listOpportunities(db, { status: "backlog" }), db).validated30d).toBe(0);
  });

  it("uses a closed 30-day UTC window and excludes future dates", () => {
    const now = Date.parse("2030-02-01T12:34:56.000Z");
    const [item] = listOpportunities(db, { status: "captured" });
    updateOpportunity(db, item.id, { status: "validated" }, reviewer);
    for (const [offset, expected] of [[-30 * day, 1], [-30 * day - 1, 0], [0, 1], [1, 0]]) {
      const timestamp = new Date(now + offset).toISOString();
      db.prepare("UPDATE activities SET created_at = ? WHERE opportunity_id = ? AND type = 'validated'").run(timestamp, item.id);
      db.prepare("UPDATE opportunities SET created_at = ? WHERE id = ?").run(timestamp, item.id);
      const selected = listOpportunities(db).filter((candidate) => candidate.id === item.id);
      expect(getMetrics(selected, db, now)).toMatchObject({ added30d: expected, validated30d: expected });
    }
  });

  it("distinguishes no matches from a completed selection", () => {
    const completed = listOpportunities(db, { status: "validated" });
    expect(getRecommendation(completed).opportunity).toBeNull();
    expect(getRecommendation(completed).nextAction).toMatch(/validated/i);
    expect(getRecommendation([]).nextAction).toMatch(/no matching/i);
    expect(getMetrics([], db)).toMatchObject({ totalOpportunities: 0, added30d: 0, validated30d: 0 });
  });
});
