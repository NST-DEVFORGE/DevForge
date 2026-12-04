import { asOfDate, buildEvents, consistencyScore, progressDirection, resolveRange, sparkline, type Direction } from "./metrics";
import { currentWork, excusedDays, recordEvents, type TrackerRecord } from "./records";
import { engagementFor, type Engagement } from "./engagement";
import { needsAttention } from "./summary";
import type { Grade, StatusKey, TrackerStudent } from "./types";

/**
 * What the dashboard table needs per student. The full record, with every PR
 * and comment, stays on the server; the browser gets this slim row.
 */
export interface TrackerRow {
    github: string;
    name: string;
    status: StatusKey;
    grade: Grade | null;
    total: number;
    merged: number;
    open: number;
    credibleMerges: number;
    appreciation: number;
    waitingDays: number | null;
    daysSinceActivity: number | null;
    lastStudentActivity: string | null;
    attention: boolean;
    /** Last-month activity compared with the month before; see lib/tracker/metrics.ts. */
    direction: Direction;
    /** 0-100 over the last month, or `null` when there is no activity to score. */
    consistency: number | null;
    /** Activity per week for the last 12 weeks, oldest first: the shape drawn in the table. */
    spark: number[];
    /** What they are doing now and why; see lib/tracker/engagement.ts. */
    engagement: Engagement;
    engagementGroup: string;
    engagementReason: string;
    /** Title of the most urgent open task a mentor recorded, if any. */
    currentTask: string | null;
    /** Name, handle, repos and PR titles, lower-cased, for the search box. */
    haystack: string;
}

/** Text of a record worth finding by search: task and issue titles, note content. */
function recordText(r: TrackerRecord): string[] {
    switch (r.kind) {
        case "task": return [r.title, r.repo, r.description];
        case "note": return [r.text];
        case "appreciation": return [r.title, r.reason];
        case "review": return [r.completed, r.learned, r.blockers];
        case "context": return [r.text];
    }
}

export function toRow(s: TrackerStudent, records: TrackerRecord[] = []): TrackerRow {
    const events = buildEvents(s, recordEvents(records));
    const range = resolveRange("1m", asOfDate(s));
    const eng = engagementFor(s, records);
    return {
        github: s.github,
        name: s.name,
        status: s.status,
        grade: s.grade,
        total: s.totals.total,
        merged: s.totals.merged,
        open: s.totals.open,
        credibleMerges: s.totals.credibleMerges,
        appreciation: s.appreciation.length,
        waitingDays: s.waitingDays,
        daysSinceActivity: s.daysSinceActivity,
        lastStudentActivity: s.lastStudentActivity,
        attention: needsAttention(s),
        direction: range ? progressDirection(events, range).direction : "insufficient",
        consistency: range ? consistencyScore(events, range, excusedDays(records))?.score ?? null : null,
        spark: sparkline(events, asOfDate(s)),
        engagement: eng.kind,
        engagementGroup: eng.group,
        engagementReason: eng.reason,
        currentTask: currentWork(records, asOfDate(s)).task?.title ?? null,
        haystack: [s.name, s.github, ...s.repos, ...s.prs.map((p) => p.title), ...records.flatMap(recordText), eng.reason].join("\n").toLowerCase(),
    };
}

export interface Filters {
    query: string;
    status: StatusKey | "all";
    grade: Grade | "all";
    attentionOnly: boolean;
    direction: Direction | "all";
    engagement: Engagement | "all";
}

export const NO_FILTERS: Filters = { query: "", status: "all", grade: "all", attentionOnly: false, direction: "all", engagement: "all" };

export type SortKey = "name" | "merged" | "total" | "waiting" | "activity" | "grade" | "consistency";

/** Mean consistency over students who have one; `null` when nobody does. */
export function averageConsistency(rows: TrackerRow[]): number | null {
    const scored = rows.filter((r) => r.consistency !== null) as (TrackerRow & { consistency: number })[];
    return scored.length === 0 ? null : Math.round(scored.reduce((sum, r) => sum + r.consistency, 0) / scored.length);
}

export function filterRows(rows: TrackerRow[], f: Filters): TrackerRow[] {
    const q = f.query.trim().toLowerCase();
    return rows.filter((r) => {
        if (f.status !== "all" && r.status !== f.status) return false;
        if (f.grade !== "all" && r.grade !== f.grade) return false;
        if (f.attentionOnly && !r.attention) return false;
        if (f.engagement !== "all" && r.engagement !== f.engagement) return false;
        if (f.direction !== "all" && r.direction !== f.direction) return false;
        return !q || r.haystack.includes(q);
    });
}

export function sortRows(rows: TrackerRow[], key: SortKey, dir: "asc" | "desc"): TrackerRow[] {
    const value = (r: TrackerRow): number | string => {
        switch (key) {
            case "name": return r.name.toLowerCase();
            case "merged": return r.merged;
            case "total": return r.total;
            case "waiting": return r.waitingDays ?? -1;
            case "activity": return r.daysSinceActivity ?? Number.MAX_SAFE_INTEGER;
            case "grade": return r.grade ?? "Z";
            case "consistency": return r.consistency ?? -1;
        }
    };
    const sign = dir === "asc" ? 1 : -1;
    return [...rows].sort((a, b) => {
        const x = value(a), y = value(b);
        const c = typeof x === "string" || typeof y === "string" ? String(x).localeCompare(String(y)) : x - y;
        return c !== 0 ? sign * c : a.name.localeCompare(b.name);
    });
}
