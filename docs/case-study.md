# From a validation event to a dashboard count

An opportunity can change stages more than once. A product lead asking
*which items are still validated?* needs a different answer from a teammate
asking *who moved this item last Tuesday?* SignalStack keeps the current
stage on each opportunity and records the transitions separately.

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


## Trace a decision

On a fresh database, filter the dashboard to **Validated** and search
for `Slack integration`. One opportunity matches. Open **View all** and
choose **Validated**. There are two events, with separate actors and UTC
timestamps. The activity view covers the whole workspace, so it includes
the decision about custom roles as well.

If an opportunity is reopened and validated again, its earlier event
remains in the history. The dashboard counts the item once. The activity
list is a record of workflow events, not a full revision history of every
field.

## How older pages stay in order

The [Express route](../src/server/app.ts) accepts `GET /api/activities`
in a signed-in session. An optional `type=validated` filters the entire
history before pagination. A page contains up to eight `activities`.
For the next page, pass the returned `nextBefore` ID as `before` with
the same filter. A null cursor marks the end.

The [SQLite query](../src/server/repository.ts) sorts events by UTC
timestamp and breaks ties by insertion order. It looks up the cursor
by ID and reads strictly older rows. Adding a new event while someone
reads page one therefore does not repeat the last event on page two.
**Latest** starts a new read from the top. This is a live view of a
shared database. It does not freeze a snapshot across page requests.

The [API tests](../tests/api.test.ts) insert events with identical
timestamps, add a newer event between reads and check filtered pages.
The [React view](../src/client/ActivityHistory.tsx) discards late responses
when someone changes type or starts a new request.

[Run the sample](../README.md#run-locally)
