# First-year student tracker

Mentor/admin page at `/admin/tracker` (and `/admin/tracker/<github>` per student) showing first-year open-source progress. Requires the `tracker:view` capability, which mentors and admins (and the President/VP) hold.

## Where the data lives

Private, in Firestore collection `devforge_first_year_tracker`, one document per student keyed by lower-cased GitHub handle. It is never written to `data/`, because the repo is public and the records name students who are stuck or inactive.

## Load the mentorship workbook

```bash
npm run import:tracker -- /path/to/export.txt            # dry run: prints counts and warnings
npm run import:tracker -- /path/to/export.txt --commit   # writes to Firestore
```

Needs the Firebase variables in `.env.local` (`--commit` only). Keep the export outside the repo. Re-importing replaces the sheet fields and resets `syncedAt`.

## Caching and live updates

Page views read Firestore only. They never call GitHub.

GitHub is called by the sync (`lib/tracker/sync.ts`), from two places:

- **Cron**: `GET /api/cron/tracker-sync`, once a day at 00:30 UTC (06:00 IST, `vercel.json`). Needs `CRON_SECRET`; without it the route returns 401. Vercel's Hobby plan only allows daily crons and fails the whole deploy on anything more often, so keep it daily unless the project moves to Pro. Hobby may fire it any time within that hour. One run refreshes one batch (see below), so with more than 20 students the rest are picked up on later days or by the refresh button.
- **Refresh buttons**: `POST /api/admin/tracker/sync` (`tracker:view`, 12 calls per 15 minutes). With `{ "github": "<handle>" }` it refreshes one student (skipped if synced in the last 5 minutes); with no body it refreshes the next stale batch.

Each run refreshes up to 20 students whose cache is older than 3 hours (one search each, oldest first) and stops at the first rate-limit response. A failed fetch keeps the old numbers and records `syncError`; it never turns into zeros. A sync updates PR counts, the PR list and last-activity dates. Status, priority, blocker, recommendation and appreciation come from the sheet and are not re-judged.

## Progress over time, consistency and insights

All of it is derived from the cached PR list and appreciation comments by `lib/tracker/metrics.ts` (one source of truth, unit tested). Nothing extra is stored.

- **Period selector** on a student's page: last 1, 2 or 3 weeks, 1 or 2 months, or a custom range. Ranges end on the student's *data date* (the later of the sheet snapshot and the last GitHub sync), not today, so stale data never reads as "stopped working".
- **Progress direction** compares activity points (PR opened 1, merged 2, appreciation 1) with the previous equally long period. A change of 20% or more is improving/declining; under two weeks of history is "not enough data".
- **Consistency score** (0-100): weekly regularity 60, recency 25, recent streak 15, with the breakdown shown. Only the student's own actions count (PRs opened and merged). The function already accepts excused days (leave, research) and drops fully excused weeks from the maths; the UI for recording them arrives with mentor notes.
- **Mentor insights** (`lib/tracker/insights.ts`): PRs waiting 5+ days, changes requested, 30+ days quiet, declining activity, recent credible merges, strong progress. Every item states why and what to do, and is worded as a possibility.
- Dashboard columns and filters for direction and consistency, plus an average-consistency card.

## Mentor records

Tasks and current work, notes (14 types, mentors-only or student-visible), appreciation with badges, weekly reviews and leave/context entries live in Firestore collection `devforge_tracker_records`, separate from the synced PR cache so a sync never overwrites them. `GET/POST/PUT/DELETE /api/admin/tracker/records` (needs `tracker:view`, 60 writes a minute). Input is validated with zod (real dates, http(s)-only links, Monday week starts, 1-5 confidence); duplicates are refused with 409; mentors can edit only their own records, admins any. Records are queried by `github` alone and sorted in code, so no composite index is needed on the shared Firestore project. Approved leave and similar entries drop whole weeks out of the consistency score. Tasks marked done count as activity; a task is only "missed" after its due date has passed.

## Trying it without real data

```bash
TRACKER_DEMO=1 npm run dev     # then open http://localhost:3000/dev/tracker
```

Serves ten made-up students and a few records from memory (nothing touches Firestore, edits reset on restart). It needs no sign-in, which is why it only exists when `NODE_ENV` is not `production` AND `TRACKER_DEMO=1`; the `/dev/tracker` pages and `/api/dev/tracker/records` return 404 otherwise. The real `/admin/tracker` pages and API are unchanged and always require sign-in.

## Not built yet

Student and viewer role views (students cannot yet see their own page or the notes marked visible to them), the GitHub/GitLab/Bitbucket abstraction, and issue, commit and review sync. Issues, commits and reviews given are not in the data, so they are left out rather than shown as zero.

## Known limits

The workbook has PR data only. Commits, reviews given, weekly reviews, mentor notes, tasks and a per-student consistency score are not in it, so the tracker does not show them. Credible-repo checks on synced PRs use stars and forks only (the workbook also checks open issues and archived status).
