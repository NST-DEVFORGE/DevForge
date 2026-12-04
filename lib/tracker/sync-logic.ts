import { STATUS_LABELS, type PRState, type StatusKey, type TrackerPR, type TrackerStudent } from "./types";

/**
 * The pure half of the GitHub sync: given what GitHub said, produce the record
 * to store. No network and no clock of its own, so every rule here is testable
 * and a page view can never trigger any of it.
 */

/** A pull request as the sync sees it, already reduced from the search payload. */
export interface FetchedPR {
    repo: string;
    number: number;
    title: string;
    state: PRState;
    /** yyyy-mm-dd */
    createdAt: string;
    closedAt: string | null;
    url: string;
    stars: number;
    forks: number;
}

/** How long a student's cached numbers are trusted before the sync may refetch them. */
export const SYNC_TTL_MS = 3 * 60 * 60 * 1000;
/** Students per run. One search each against GitHub's 30-a-minute search budget. */
export const SYNC_BATCH = 20;

/** Repos the mentors run for teaching; a merge there never counts as credible. */
const TEACHING_REPOS = new Set(["ssagar1999/our-dev-wall", "newton-priyanshu/dev-sena", "nst-devforge/workbook"]);
/** The workbook's rule for a credible repo (stars and forks; open-issues/archived are not in the search payload). */
const CREDIBLE_STARS = 200;
const CREDIBLE_FORKS = 300;

export function isTeachingRepo(repo: string): boolean {
    return TEACHING_REPOS.has(repo.toLowerCase());
}

export function isCredibleRepo(repo: string, stars: number, forks: number): boolean {
    return !isTeachingRepo(repo) && stars >= CREDIBLE_STARS && forks >= CREDIBLE_FORKS;
}

/** PRs into a student's own repositories are practice, not contribution; the workbook leaves them out too. */
export function isOwnRepo(repo: string, github: string): boolean {
    return repo.split("/")[0]?.toLowerCase() === github.toLowerCase();
}

function daysBetween(fromIso: string, to: Date): number {
    const from = Date.parse(`${fromIso}T00:00:00Z`);
    const toDay = Date.UTC(to.getUTCFullYear(), to.getUTCMonth(), to.getUTCDate());
    return Math.max(0, Math.round((toDay - from) / 86_400_000));
}

const isoDay = (date: Date) => date.toISOString().slice(0, 10);

/** Students whose cache is missing or older than the TTL, oldest first, capped at `limit`. */
export function pickStale(students: TrackerStudent[], now: Date, ttlMs = SYNC_TTL_MS, limit = SYNC_BATCH): TrackerStudent[] {
    const cutoff = now.getTime() - ttlMs;
    return students
        .filter((s) => s.syncedAt === null || Date.parse(s.syncedAt) < cutoff)
        .sort((a, b) => Date.parse(a.syncedAt ?? "1970-01-01") - Date.parse(b.syncedAt ?? "1970-01-01"))
        .slice(0, limit);
}

/**
 * The student's record after a successful fetch.
 *
 * Counts, PR list and activity dates come from GitHub. Everything a mentor or
 * the sheet decided — status, priority, blocker, recommendation, appreciation —
 * is kept untouched: a sync reports what happened, it does not re-judge anyone.
 */
export function applyFetched(student: TrackerStudent, fetched: FetchedPR[], now: Date): TrackerStudent {
    const known = new Map(student.prs.map((p) => [p.url, p]));
    const seen = new Set<string>();

    const prs: TrackerPR[] = [];
    for (const f of fetched) {
        if (isOwnRepo(f.repo, student.github) || seen.has(f.url)) continue;
        seen.add(f.url);
        const before = known.get(f.url);
        prs.push({
            repo: f.repo,
            number: f.number,
            title: f.title,
            state: f.state,
            createdAt: f.createdAt,
            closedAt: f.closedAt,
            lastUpdate: before?.lastUpdate ?? null,
            waitingDays: f.state === "open" ? (before?.waitingDays ?? null) : null,
            blocker: f.state === "open" ? (before?.blocker ?? null) : null,
            credible: isCredibleRepo(f.repo, f.stars, f.forks),
            teaching: isTeachingRepo(f.repo),
            approved: before?.approved ?? false,
            url: f.url,
        });
    }
    prs.sort((a, b) => (b.createdAt ?? "").localeCompare(a.createdAt ?? ""));

    const merged = prs.filter((p) => p.state === "merged");
    const open = prs.filter((p) => p.state === "open");
    const closed = prs.filter((p) => p.state === "closed");
    const resolved = merged.length + closed.length;

    const newest = prs.reduce<string | null>((latest, p) => (p.createdAt && (!latest || p.createdAt > latest) ? p.createdAt : latest), null);
    const lastStudentActivity =
        newest && student.lastStudentActivity ? (newest > student.lastStudentActivity ? newest : student.lastStudentActivity) : (newest ?? student.lastStudentActivity);

    // The student-level blocker describes an open PR: drop it once there is none left to describe.
    const flagged = (p: TrackerPR) => p.state === "open" && (p.waitingDays !== null || p.blocker !== null);
    const blockerGone = open.length === 0 || (student.prs.some(flagged) && !prs.some(flagged));

    // Statuses are the mentors' call, except where GitHub flatly contradicts them.
    const contradicted = (student.status === "merged" && merged.length === 0) || (student.status === "no-pr-data" && prs.length > 0);
    const status: StatusKey = !contradicted ? student.status : merged.length ? "merged" : open.length ? "waiting-on-maintainer" : closed.length ? "closed-without-merge" : "no-pr-data";

    return {
        ...student,
        status,
        statusLabel: contradicted ? STATUS_LABELS[status] : student.statusLabel,
        waitingDays: blockerGone ? null : student.waitingDays,
        blocker: blockerGone ? null : student.blocker,
        totals: {
            ...student.totals,
            total: prs.length,
            open: open.length,
            merged: merged.length,
            closed: closed.length,
            credibleMerges: merged.filter((p) => p.credible).length,
            credibleOpen: open.filter((p) => p.credible).length,
            mergeSuccessPct: resolved === 0 ? null : Math.round((merged.length / resolved) * 1000) / 10,
            projects: new Set(prs.map((p) => p.repo)).size,
        },
        repos: [...new Set(prs.map((p) => p.repo))].sort(),
        prs,
        lastStudentActivity,
        daysSinceActivity: lastStudentActivity ? daysBetween(lastStudentActivity, now) : null,
        snapshotDate: isoDay(now),
        syncedAt: now.toISOString(),
        syncError: null,
    };
}

/** A failed fetch changes nothing about the numbers: it only records why they are stale. */
export function applyFailure(student: TrackerStudent, message: string): TrackerStudent {
    return { ...student, syncError: message.slice(0, 300) };
}
