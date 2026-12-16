# SignalStack

SignalStack helps a small product team decide what to validate next. Capture the
customer problem, estimate impact and effort, then compare opportunities in a
ranked pipeline. A local SQLite database keeps the opportunity and activity
history between sessions.

The app starts with fictional data in a single shared workspace. Use the
sample to explore the workflow before entering your own information.

## Demo Login

- Email: `demo@signalstack.dev`
- Password: `builder-demo`

## What You Can Do

- Sign in to a seeded demo workspace.
- Search and filter opportunities by stage.
- Create a new opportunity with impact, confidence, effort, reach, owner, date, and tags.
- Move opportunities through the workflow.
- Edit or remove an opportunity and export the current search and stage as CSV.
- See live metrics, recent activity, experiments, and a recommended next action.
- Run API integration tests against an isolated in-memory database.

## Tech Stack

- React 18 and Vite for the frontend.
- Express for the backend API.
- SQLite via Node's built-in `node:sqlite` module for local persistence.
- httpOnly cookie sessions for authentication.
- Zod for request validation.
- Vitest and Supertest for API verification.

Use Node 24, matching CI. The app uses Node's built-in `node:sqlite` module.

## Run Locally

```bash
npm ci
npm run dev
```

Open `http://localhost:5173`.

The API runs on `http://localhost:4000`, and Vite proxies `/api` requests during development.

## Verify the dashboard with the sample

1. Open the demo workspace and choose **Validated**. A fresh database has two
   matching opportunities. Neither appears as a recommendation.
2. Search for `Slack integration`. The cards and CSV export now refer to one
   opportunity. Activity and experiments still cover the whole workspace.
3. Try a search with no matches. The average displays a dash because there are
   no scores to average. Clear the search and choose **All stages** to return.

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

## Production Build

```bash
npm run build
npm start
```

Open `http://localhost:4000`.

The production server serves both the API and the compiled frontend from one Express app.

## Verification

```bash
npm audit
npm run lint
npm test
npm run build
```

Browser-verified screenshots are saved in `outputs/`.

## Project Structure

```text
src/
  client/        React app, API client, styles
  server/        Express app, auth, SQLite setup, repositories
  shared/        Shared TypeScript types
tests/           API integration tests
docs/            Portfolio case-study notes
design/          Generated visual concept used as design evidence
```

## Portfolio Notes

See [docs/case-study.md](docs/case-study.md) for a concise case-study writeup you can adapt for a portfolio page.
