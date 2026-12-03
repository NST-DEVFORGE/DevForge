import type { Grade, StatusKey, TrackerStudent } from "./types";

/** Statuses a mentor should look at first. Colour is never the only signal; see the UI. */
export const ATTENTION_STATUSES: StatusKey[] = ["stuck", "inactive", "changes-requested", "follow-up"];

export function needsAttention(s: TrackerStudent): boolean {
    return ATTENTION_STATUSES.includes(s.status) || s.priority === "Critical";
}

/** Students who have not opened a PR in this window count as inactive this week. */
export const ACTIVE_WINDOW_DAYS = 7;

export function isActiveRecently(s: TrackerStudent): boolean {
    return s.daysSinceActivity !== null && s.daysSinceActivity <= ACTIVE_WINDOW_DAYS;
}

export interface CohortSummary {
    students: number;
    withPR: number;
    withMerge: number;
    withCredibleMerge: number;
    activeThisWeek: number;
    inactiveThisWeek: number;
    totalPRs: number;
    openPRs: number;
    mergedPRs: number;
    closedPRs: number;
    projects: number;
    appreciation: number;
    needAttention: number;
    byStatus: Record<StatusKey, number>;
    byGrade: Record<Grade, number>;
}

export function summarize(students: TrackerStudent[]): CohortSummary {
    const byStatus = {
        merged: 0, stuck: 0, inactive: 0, "changes-requested": 0, "follow-up": 0,
        "waiting-on-maintainer": 0, "closed-without-merge": 0, "no-pr-data": 0,
    } satisfies Record<StatusKey, number>;
    const byGrade: Record<Grade, number> = { A: 0, B: 0, C: 0, D: 0 };
    const repos = new Set<string>();

    const out: CohortSummary = {
        students: students.length, withPR: 0, withMerge: 0, withCredibleMerge: 0, activeThisWeek: 0,
        inactiveThisWeek: 0, totalPRs: 0, openPRs: 0, mergedPRs: 0, closedPRs: 0, projects: 0,
        appreciation: 0, needAttention: 0, byStatus, byGrade,
    };

    for (const s of students) {
        byStatus[s.status]++;
        if (s.grade) byGrade[s.grade]++;
        if (s.totals.total > 0) out.withPR++;
        if (s.totals.merged > 0) out.withMerge++;
        if (s.totals.credibleMerges > 0) out.withCredibleMerge++;
        if (isActiveRecently(s)) out.activeThisWeek++;
        else out.inactiveThisWeek++;
        out.totalPRs += s.totals.total;
        out.openPRs += s.totals.open;
        out.mergedPRs += s.totals.merged;
        out.closedPRs += s.totals.closed;
        out.appreciation += s.appreciation.length;
        if (needsAttention(s)) out.needAttention++;
        s.repos.forEach((r) => repos.add(r.toLowerCase()));
    }
    out.projects = repos.size;
    return out;
}
