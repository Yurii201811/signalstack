# SignalStack Case Study

SignalStack is a shared product backlog for ranking customer requests and
tracking which ideas a team has validated.

## Product Problem

Small product teams often collect ideas, customer asks, experiments, and scoring notes across several tools. SignalStack turns those inputs into one ranked pipeline so a team can decide what to validate next.

## What The Project Demonstrates

- Full-stack app architecture with a React/Vite client and Express API.
- Session authentication with httpOnly cookies and a seeded demo user.
- SQLite persistence with relational tables for users, sessions, opportunities, experiments, and activity.
- Server-side validation and scoring logic instead of trusting the browser.
- A workflow UI that supports searching, filtering, creating opportunities, moving opportunities, and reading live metrics.
- Integration tests that exercise auth, protected routes, creation, persistence, scoring, and workflow movement.
- Deployment-ready production build where Express can serve the compiled client.

## Demo Account

- Email: `demo@signalstack.dev`
- Password: `builder-demo`

## Why validation uses activity history

Renaming an opportunity changes its last-edited time. Using that time for a
30-day validation metric made old work look newly validated. The dashboard
now queries distinct opportunity IDs from recorded validation events, then
checks which of the filtered opportunities are still validated. The latest
eight activities on screen are a separate display limit.

The [metric tests](../tests/metrics.test.ts) cover reopening, repeat
validation, missing history, edits and the exact UTC window boundaries.
The [rendering tests](../tests/dashboard.test.tsx) cover filtered and empty
results. When a search changes, the client cancels the previous request so
a late response cannot replace the latest result.

