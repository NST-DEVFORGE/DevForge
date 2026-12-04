import type { TrackerStudent } from "./types";

/**
 * One place that turns a student's cached record into time-based numbers, so the
 * dashboard, the detail page and the insights all agree. Everything here is pure:
 * dates are yyyy-mm-dd strings in UTC and "today" is always passed in as `asOf`.
 *
 * What it can see: public PRs (opened / merged / closed) and maintainer
 * appreciation. It cannot see commits, reviews given, private work or time
 * spent, so none of those are invented. Phase 2 adds mentor-entered records.
 */

export type RangeKey = "all" | "1w" | "2w" | "3w" | "1m" | "2m" | "custom";

export const RANGE_LABELS: Record<RangeKey, string> = {
    all: "All time",
    "1w": "Last week",
    "2w": "Last 2 weeks",
    "3w": "Last 3 weeks",
    "1m": "Last month",
    "2m": "Last 2 months",
    custom: "Custom range",
};

const RANGE_DAYS: Record<Exclude<RangeKey, "custom" | "all">, number> = { "1w": 7, "2w": 14, "3w": 21, "1m": 30, "2m": 60 };

export interface DateRange {
    /** Inclusive. */
    start: string;
    /** Inclusive. */
    end: string;
}

/* ---------- date helpers ---------- */

const DAY_MS = 86_400_000;

export const isIsoDate = (s: string): boolean => {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(s)) return false;
    const t = Date.parse(`${s}T00:00:00Z`);
    return !Number.isNaN(t) && new Date(t).toISOString().slice(0, 10) === s;
};

export const dayNum = (iso: string): number => Math.floor(Date.parse(`${iso.slice(0, 10)}T00:00:00Z`) / DAY_MS);
export const fromDayNum = (n: number): string => new Date(n * DAY_MS).toISOString().slice(0, 10);
export const addDays = (iso: string, n: number): string => fromDayNum(dayNum(iso) + n);
export const daysBetween = (from: string, to: string): number => dayNum(to) - dayNum(from);
export const spanDays = (r: DateRange): number => daysBetween(r.start, r.end) + 1;

/** Monday of the week containing `day` (1970-01-01 was a Thursday). */
const weekStartNum = (n: number): number => n - ((n + 3) % 7);
export const weekStart = (iso: string): string => fromDayNum(weekStartNum(dayNum(iso)));

/**
 * `null` when the key is "custom" and the dates are missing, malformed or back
 * to front. "all" runs from the student's first activity (`firstEvent`) to
 * `asOf`, or the last two months when they have none.
 */
export function resolveRange(key: RangeKey, asOf: string, custom?: { start: string; end: string }, firstEvent?: string | null): DateRange | null {
    if (key === "all") {
        const start = firstEvent && firstEvent <= asOf ? firstEvent : addDays(asOf, -59);
        return { start, end: asOf };
    }
    if (key === "custom") {
        if (!custom || !isIsoDate(custom.start) || !isIsoDate(custom.end) || custom.start > custom.end) return null;
        return { start: custom.start, end: custom.end };
    }
    return { start: addDays(asOf, -(RANGE_DAYS[key] - 1)), end: asOf };
}

/** The equally long window immediately before `r`, for "compared with last time". */
export function previousRange(r: DateRange): DateRange {
    const len = spanDays(r);
    return { start: addDays(r.start, -len), end: addDays(r.start, -1) };
}

/* ---------- activity events ---------- */

export type ActivityKind = "pr_opened" | "pr_merged" | "pr_closed" | "appreciation" | "task_completed" | "weekly_review" | "mentor_note";

export const KIND_LABELS: Record<ActivityKind, string> = {
    pr_opened: "Pull request opened",
    pr_merged: "Pull request merged",
    pr_closed: "Pull request closed without merge",
    appreciation: "Appreciation received",
    task_completed: "Task completed",
    weekly_review: "Weekly review",
    mentor_note: "Mentor feedback",
};

export interface ActivityEvent {
    date: string;
    kind: ActivityKind;
    title: string;
    detail: string;
    url: string;
}

/**
 * Actions the student took. Merges count because they mean the PR was kept alive
 * through review. Closures and appreciation are other people's decisions, so
 * they never raise or lower consistency.
 */
const STUDENT_KINDS: ActivityKind[] = ["pr_opened", "pr_merged", "task_completed", "weekly_review"];

/** Points behind the progress direction. Merging is worth more than opening. */
const POINTS: Record<ActivityKind, number> = { pr_opened: 1, pr_merged: 2, pr_closed: 0, appreciation: 1, task_completed: 2, weekly_review: 1, mentor_note: 0 };

/**
 * The student's dated events. A record counts once however many times it is
 * listed (same kind + link), and anything without a valid date is left out
 * rather than guessed at.
 */
export function buildEvents(s: TrackerStudent, extra: ActivityEvent[] = []): ActivityEvent[] {
    const seen = new Set<string>();
    const out: ActivityEvent[] = [];
    const add = (e: ActivityEvent) => {
        if (!isIsoDate(e.date)) return;
        const key = `${e.kind}|${e.url || e.title}`;
        if (seen.has(key)) return;
        seen.add(key);
        out.push(e);
    };

    for (const p of s.prs) {
        const ref = `${p.repo}#${p.number}`;
        const dated = (d: string | null) => (d ? d.slice(0, 10) : "");
        add({ date: dated(p.createdAt), kind: "pr_opened", title: p.title, detail: ref, url: p.url });
        if (p.state === "merged") add({ date: dated(p.closedAt), kind: "pr_merged", title: p.title, detail: ref, url: p.url });
        if (p.state === "closed") add({ date: dated(p.closedAt), kind: "pr_closed", title: p.title, detail: ref, url: p.url });
    }
    for (const a of s.appreciation) {
        add({
            date: a.date ? a.date.slice(0, 10) : "",
            kind: "appreciation",
            title: a.comment.length > 140 ? `${a.comment.slice(0, 137)}…` : a.comment,
            detail: `${a.reviewer} · ${a.repo}`,
            url: a.url,
        });
    }
    for (const e of extra) add(e);
    return out.sort((a, b) => b.date.localeCompare(a.date));
}

export const inRange = (events: ActivityEvent[], r: DateRange): ActivityEvent[] => events.filter((e) => e.date >= r.start && e.date <= r.end);

export type KindCounts = Record<ActivityKind, number>;

export function countKinds(events: ActivityEvent[]): KindCounts {
    const c: KindCounts = { pr_opened: 0, pr_merged: 0, pr_closed: 0, appreciation: 0, task_completed: 0, weekly_review: 0, mentor_note: 0 };
    for (const e of events) c[e.kind]++;
    return c;
}

export const activityPoints = (events: ActivityEvent[]): number => events.reduce((sum, e) => sum + POINTS[e.kind], 0);

/**
 * "As of" for a student: the day their numbers were last true. After a GitHub
 * sync that is the sync day; before one, it is the sheet's snapshot date.
 * Using today instead would make every student look like they stopped working
 * on the day the data stopped being refreshed.
 */
export function asOfDate(s: Pick<TrackerStudent, "snapshotDate" | "syncedAt">): string {
    const synced = s.syncedAt ? s.syncedAt.slice(0, 10) : "";
    return isIsoDate(synced) && synced > s.snapshotDate ? synced : s.snapshotDate;
}

const earliest = (events: ActivityEvent[]): string | null => events.reduce<string | null>((min, e) => (min === null || e.date < min ? e.date : min), null);
const latestOnOrBefore = (events: ActivityEvent[], day: string): string | null =>
    events.reduce<string | null>((max, e) => (e.date <= day && (max === null || e.date > max) ? e.date : max), null);

/* ---------- weekly buckets ---------- */

export interface WeekBucket extends KindCounts {
    /** Monday of the week, yyyy-mm-dd. */
    week: string;
    /** First and last day of the week that fall inside the range. */
    from: string;
    to: string;
}

export function weeklyBuckets(events: ActivityEvent[], r: DateRange): WeekBucket[] {
    const buckets: WeekBucket[] = [];
    for (let w = weekStartNum(dayNum(r.start)); w <= dayNum(r.end); w += 7) {
        const week = fromDayNum(w);
        const from = week < r.start ? r.start : week;
        const weekEnd = fromDayNum(w + 6);
        const to = weekEnd > r.end ? r.end : weekEnd;
        buckets.push({ week, from, to, ...countKinds(events.filter((e) => e.date >= from && e.date <= to)) });
    }
    return buckets;
}

/** Date of the oldest event, or `null` with none. */
export const firstEventDate = earliest;

/**
 * Student activity per week for the last `weeks` weeks ending at `asOf`, oldest
 * first. Feeds the table's sparkline: a shape you can read at a glance.
 */
export function sparkline(events: ActivityEvent[], asOf: string, weeks = 12): number[] {
    const start = addDays(weekStart(asOf), -7 * (weeks - 1));
    return weeklyBuckets(events, { start, end: asOf }).map((b) => b.pr_opened + b.pr_merged + b.task_completed + b.weekly_review);
}

/* ---------- progress direction ---------- */

export type Direction = "improving" | "stable" | "declining" | "insufficient";

export const DIRECTION_LABELS: Record<Direction, string> = {
    improving: "Improving",
    stable: "Stable",
    declining: "Declining",
    insufficient: "Not enough data",
};

export interface DirectionResult {
    direction: Direction;
    current: number;
    previous: number;
    /** Percent change in activity points, or `null` when the earlier period had none. */
    changePct: number | null;
    explanation: string;
}

/** A move of at least this much, either way, counts as a change rather than noise. */
const CHANGE_THRESHOLD_PCT = 20;
/** Fewer days of history than this is not enough to call a trend. */
const MIN_HISTORY_DAYS = 14;

/**
 * Compares activity points in `range` with the previous equally long window.
 * Several kinds of activity feed the points, not PR count alone, and a student
 * whose first activity is under two weeks old is never called "declining".
 */
export function progressDirection(events: ActivityEvent[], range: DateRange): DirectionResult {
    const prior = previousRange(range);
    const current = activityPoints(inRange(events, range));
    const previous = activityPoints(inRange(events, prior));

    const first = earliest(events);
    if (!first || daysBetween(first, range.end) < MIN_HISTORY_DAYS) {
        return {
            direction: "insufficient", current, previous, changePct: null,
            explanation: "At least two weeks of activity are needed before a trend means anything.",
        };
    }
    if (previous === 0 && current === 0) {
        return { direction: "stable", current, previous, changePct: null, explanation: "No recorded activity in this period or the one before it." };
    }
    if (previous === 0) {
        return { direction: "improving", current, previous, changePct: null, explanation: `Improving: ${current} activity points this period, none in the period before.` };
    }
    const changePct = Math.round(((current - previous) / previous) * 100);
    if (changePct >= CHANGE_THRESHOLD_PCT) {
        return { direction: "improving", current, previous, changePct, explanation: `Improving: activity rose ${changePct}% (${previous} → ${current} points) compared with the previous period.` };
    }
    if (changePct <= -CHANGE_THRESHOLD_PCT) {
        return { direction: "declining", current, previous, changePct, explanation: `Declining: activity fell ${Math.abs(changePct)}% (${previous} → ${current} points) compared with the previous period. This may be a break or private work.` };
    }
    return { direction: "stable", current, previous, changePct, explanation: `Stable: activity is within ${CHANGE_THRESHOLD_PCT}% of the previous period (${previous} → ${current} points).` };
}

/* ---------- consistency ---------- */

export interface ScorePart {
    label: string;
    points: number;
    max: number;
    detail: string;
}

export interface ConsistencyResult {
    score: number;
    parts: ScorePart[];
    explanation: string;
}

const WEIGHT_REGULARITY = 60;
const WEIGHT_RECENCY = 25;
const WEIGHT_STREAK = 15;

/**
 * 0-100, built from three visible parts: how many weeks in the range had any
 * student activity, how recently they last acted, and how many of the latest
 * weeks in a row were active. Weeks wholly covered by `excused` days (approved
 * leave and the like) are removed from the maths instead of counted against
 * the student. `null` when there is no activity on record at all.
 */
export function consistencyScore(events: ActivityEvent[], range: DateRange, excused: string[] = []): ConsistencyResult | null {
    const mine = events.filter((e) => STUDENT_KINDS.includes(e.kind));
    if (mine.length === 0) return null;

    const excusedSet = new Set(excused);
    const weeks = weeklyBuckets(mine, range).map((b) => {
        const days = daysBetween(b.from, b.to) + 1;
        let excusedDays = 0;
        for (let i = 0; i < days; i++) if (excusedSet.has(addDays(b.from, i))) excusedDays++;
        return { active: b.pr_opened + b.pr_merged + b.task_completed + b.weekly_review > 0, excused: excusedDays === days };
    });
    const counted = weeks.filter((w) => !w.excused);
    if (counted.length === 0) return null;

    const activeWeeks = counted.filter((w) => w.active).length;
    const regularity = Math.round((activeWeeks / counted.length) * WEIGHT_REGULARITY);

    const last = latestOnOrBefore(mine, range.end);
    const sinceLast = last ? Math.max(0, daysBetween(last, range.end)) : spanDays(range);
    const recency = Math.round(Math.max(0, 1 - sinceLast / spanDays(range)) * WEIGHT_RECENCY);

    let run = 0;
    for (let i = weeks.length - 1; i >= 0; i--) {
        if (weeks[i].excused) continue;
        if (!weeks[i].active) break;
        run++;
    }
    const streak = Math.round((run / counted.length) * WEIGHT_STREAK);

    const parts: ScorePart[] = [
        { label: "Weekly regularity", points: regularity, max: WEIGHT_REGULARITY, detail: `Active in ${activeWeeks} of ${counted.length} weeks` },
        { label: "Recency", points: recency, max: WEIGHT_RECENCY, detail: last ? `Last activity ${sinceLast} day${sinceLast === 1 ? "" : "s"} before the end of the range` : "No activity before the end of the range" },
        { label: "Recent streak", points: streak, max: WEIGHT_STREAK, detail: `${run} active week${run === 1 ? "" : "s"} in a row at the end` },
    ];
    const score = Math.min(100, regularity + recency + streak);
    const skipped = weeks.length - counted.length;
    return {
        score,
        parts,
        explanation: `Active in ${activeWeeks} of ${counted.length} weeks${skipped ? ` (${skipped} excused week${skipped === 1 ? "" : "s"} left out)` : ""}, last acted ${sinceLast} day${sinceLast === 1 ? "" : "s"} before the end, ${run} active week${run === 1 ? "" : "s"} in a row. Based on the PR activity and mentor records on file.`,
    };
}

/* ---------- streaks ---------- */

export interface Streaks {
    /** Consecutive active weeks ending now. A quiet week in progress does not break it. */
    currentWeeks: number;
    longestWeeks: number;
}

export function weekStreaks(events: ActivityEvent[], asOf: string, excused: string[] = []): Streaks {
    const mine = events.filter((e) => STUDENT_KINDS.includes(e.kind) && e.date <= asOf);
    if (mine.length === 0) return { currentWeeks: 0, longestWeeks: 0 };

    const active = new Set(mine.map((e) => weekStartNum(dayNum(e.date))));
    const excusedWeeks = new Set<number>();
    const perWeek = new Map<number, number>();
    for (const d of excused) if (isIsoDate(d)) perWeek.set(weekStartNum(dayNum(d)), (perWeek.get(weekStartNum(dayNum(d))) ?? 0) + 1);
    for (const [w, n] of perWeek) if (n >= 7) excusedWeeks.add(w);

    const firstWeek = weekStartNum(dayNum(earliest(mine) as string));
    const thisWeek = weekStartNum(dayNum(asOf));

    let longest = 0;
    let run = 0;
    for (let w = firstWeek; w <= thisWeek; w += 7) {
        if (active.has(w)) run++;
        else if (!excusedWeeks.has(w)) run = 0;
        longest = Math.max(longest, run);
    }

    let current = 0;
    for (let w = thisWeek; w >= firstWeek; w -= 7) {
        if (active.has(w)) current++;
        else if (excusedWeeks.has(w) || (w === thisWeek && current === 0)) continue;
        else break;
    }
    return { currentWeeks: current, longestWeeks: Math.max(longest, current) };
}
