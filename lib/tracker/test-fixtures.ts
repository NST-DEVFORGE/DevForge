import type { TrackerPR, TrackerStudent } from "./types";

/** Shared builders for tracker tests. */
export function pr(over: Partial<TrackerPR> & { url: string }): TrackerPR {
    return { repo: "o/r", number: 1, title: "T", state: "open", createdAt: "2026-11-01", closedAt: null, lastUpdate: null, waitingDays: null, blocker: null, credible: false, teaching: false, approved: false, ...over };
}

export function student(over: Partial<TrackerStudent> = {}): TrackerStudent {
    return {
        github: "a", name: "A B", snapshotDate: "2026-11-13", status: "merged", statusLabel: "Merged", priority: "Completed", grade: "B",
        gsocReadiness: "", gsocRank: null, gsocScore: null, gsocNote: null,
        totals: { total: 0, open: 0, merged: 0, closed: 0, credibleMerges: 0, credibleOpen: 0, mergeSuccessPct: null, titleHygienePct: null, approvals: 0, reviewFeedbackHandled: 0, projects: 0 },
        repos: [], lastStudentActivity: null, daysSinceActivity: null, daysSinceMaintainer: null, waitingDays: null, blocker: null,
        recommendation: null, suggestedMessage: null, progress: { prevTotal: 0, prevMerged: 0, prevGrade: null, gradeChange: "", summary: "" },
        prs: [], appreciation: [], syncedAt: null, syncError: null, ...over,
    };
}

import type { TrackerRecord } from "./records";

let seq = 0;
/** A record with sensible defaults; pass the fields that matter to the test. */
export function record<K extends TrackerRecord["kind"]>(kind: K, over: Record<string, unknown> = {}): Extract<TrackerRecord, { kind: K }> {
    const defaults: Record<string, Record<string, unknown>> = {
        task: { title: "Fix bug", repo: "o/r", issueNumber: 12, issueUrl: "", description: "", difficulty: "medium", status: "in-progress", assignedAt: "2026-11-02", dueDate: null, blockers: "", nextAction: "" },
        note: { noteType: "learned", text: "Learned rebasing", visibility: "mentors", relatedTask: "" },
        appreciation: { title: "Great docs", reason: "Clear and kind", badge: "documentation-champion", sourceUrl: "", date: "2026-11-05" },
        review: { weekStart: "2026-11-09", completed: "", inProgress: "", learned: "", difficult: "", helpNeeded: "", nextWeek: "", blockers: "", confidence: 4, hours: null, mentorFeedback: "" },
        context: { contextType: "approved-leave", startDate: "2026-11-01", endDate: "2026-11-07", text: "" },
    };
    seq++;
    return { id: `r${seq}`, github: "a", kind, authorUsn: "u1", authorName: "Mentor", createdAt: "2026-11-06T10:00:00.000Z", updatedAt: "2026-11-06T10:00:00.000Z", dedupeKey: `k${seq}`, ...defaults[kind], ...over } as Extract<TrackerRecord, { kind: K }>;
}
