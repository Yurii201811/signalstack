# SignalStack

[![CI](https://github.com/Yurii201811/signalstack/actions/workflows/ci.yml/badge.svg)](https://github.com/Yurii201811/signalstack/actions/workflows/ci.yml)

Which customer request should the team test next? Rank opportunities by
impact, confidence, effort and reach. Open the activity history to see
who moved an idea to **Validated** and when.

[Run locally](#run-locally) · [Try the sample](#verify-the-dashboard-with-the-sample) · [How validation is counted](docs/case-study.md)

![Dashboard with twelve customer requests across five stages, two validations and a recommendation to test usage-based billing](outputs/signalstack-desktop.png)

The demo starts with fictional data in a single shared workspace. Changes
persist in local SQLite. Keep it local and use sample information. The
demo account is shared by everyone who can open the app.

## What You Can Do

- Sign in to a seeded demo workspace.
- Search and filter opportunities by stage.
- Create a new opportunity with impact, confidence, effort, reach, owner, date, and tags.
- Move opportunities through the workflow.
- Edit or remove an opportunity and export the current search and stage as CSV.
- See live metrics, experiments and a recommended next action.
- Filter the full activity history by event type and page through older decisions.
- Run API integration tests against an isolated in-memory database.

## Tech Stack

- React 18 and Vite for the frontend.
- Express for the backend API.
- SQLite via Node's built-in `node:sqlite` module for local persistence.
- httpOnly cookie sessions for authentication.
- Zod for request validation.
- Vitest and Supertest for API verification.

## Run Locally

Use Node.js 24, the version used in CI.

```bash
npm ci
npm run dev
```

Open [localhost:5173](http://localhost:5173) and choose **Open demo workspace**. The sample login is filled in.

The API runs on `http://localhost:4000`, and Vite proxies `/api` requests during development.

## Verify the dashboard with the sample

1. Open the demo workspace and choose **Validated**. A fresh database has two
   matching opportunities. Neither appears as a recommendation.
2. Search for `Slack integration`. The cards and CSV export now refer to one
   opportunity. Activity and experiments still cover the whole workspace.
3. Select **View all** under **Recent Activity**. The fresh sample has five
   events. Set **Activity type** to **Validated**. Both Slack integration and
   Custom roles and permissions appear, even with the Slack search in place.
4. Choose **Note** for an empty result. Select **Back to dashboard** to
   return to the same Slack search. Try a search with no matches. The
   average displays a dash because there are no scores to average.

![Workspace activity with five events, named contributors and exact UTC times](outputs/signalstack-activity.png)

<details>
<summary>See the filtered validation history on a phone</summary>

<img src="outputs/signalstack-mobile.png" width="320" alt="Activity filtered to the two validation events in the sample workspace">

</details>

The dashboard previews the latest eight events. Once you have more than
eight, use **Older** and **Newer** in Activity to move between pages.
**Latest** returns to the newest events and keeps the selected type.

## How to read the dashboard

The two 30-day counts use a rolling UTC window. **Added** uses the creation
time. **Validated 30d** counts matching items that are still validated and have
a recorded validation event in that window. Editing an older item does not
restart its clock. Reopening removes it from the count, and validating it again
counts it once. Existing workspaces may have older sample items with no
validation event. Those are included in the current stage total only.

**Expected impact** sums estimates for in-progress and validated items. The
recommendation picks the highest-scoring unvalidated match and uses higher
estimated impact to break a tie. See the [calculation](src/server/scoring.ts)
and [dashboard queries](src/server/repository.ts).

## Run the compiled app locally

```bash
npm run build
npm start
```

Open `http://localhost:4000`.

One Express process serves both the API and the compiled frontend.

## Verification

```bash
npm audit
npm run lint
npm test
npm run build
```

The tests use isolated databases. They cover scoring, the 30-day window,
filtered history, pagination and the dashboard’s empty states.

## Project Structure

```text
src/
  client/        React app, API client, styles
  server/        Express app, auth, SQLite setup, repositories
  shared/        Shared TypeScript types
tests/           API, metrics and rendering tests
docs/            How the dashboard and history queries work
design/          Generated visual concept used as design evidence
```
