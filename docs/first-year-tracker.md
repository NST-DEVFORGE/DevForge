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

## Known limits

The workbook has PR data only. Commits, reviews given, weekly reviews, mentor notes, tasks and a per-student consistency score are not in it, so the tracker does not show them. Credible-repo checks on synced PRs use stars and forks only (the workbook also checks open issues and archived status).
