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
    /** Name, handle, repos and PR titles, lower-cased, for the search box. */
    haystack: string;
}

export function toRow(s: TrackerStudent): TrackerRow {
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
        haystack: [s.name, s.github, ...s.repos, ...s.prs.map((p) => p.title)].join("\n").toLowerCase(),
    };
}

export interface Filters {
    query: string;
    status: StatusKey | "all";
    grade: Grade | "all";
    attentionOnly: boolean;
}

export const NO_FILTERS: Filters = { query: "", status: "all", grade: "all", attentionOnly: false };

export type SortKey = "name" | "merged" | "total" | "waiting" | "activity" | "grade";

export function filterRows(rows: TrackerRow[], f: Filters): TrackerRow[] {
    const q = f.query.trim().toLowerCase();
    return rows.filter((r) => {
        if (f.status !== "all" && r.status !== f.status) return false;
        if (f.grade !== "all" && r.grade !== f.grade) return false;
        if (f.attentionOnly && !r.attention) return false;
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
        }
    };
    const sign = dir === "asc" ? 1 : -1;
    return [...rows].sort((a, b) => {
        const x = value(a), y = value(b);
        const c = typeof x === "string" || typeof y === "string" ? String(x).localeCompare(String(y)) : x - y;
        return c !== 0 ? sign * c : a.name.localeCompare(b.name);
    });
}
