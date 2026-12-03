/**
 * The first-year mentor tracker's record shape.
 *
 * One document per student in `devforge_first_year_tracker`, keyed by the
 * lowercased GitHub handle. It holds mentor-facing material (who is stuck, what
 * a maintainer said, a suggested nudge), so it lives in Firestore behind the
 * `tracker:view` capability and is never written to a file under data/.
 */

export type StatusKey =
    | "merged"
    | "stuck"
    | "inactive"
    | "changes-requested"
    | "follow-up"
    | "waiting-on-maintainer"
    | "closed-without-merge"
    | "no-pr-data";

export type Priority = "Critical" | "High" | "Medium" | "Low" | "Completed";

export type Grade = "A" | "B" | "C" | "D";

export type PRState = "merged" | "open" | "closed";

export interface TrackerPR {
    repo: string;
    number: number;
    title: string;
    state: PRState;
    /** ISO dates (yyyy-mm-dd). `null` when the sheet left the cell empty. */
    createdAt: string | null;
    closedAt: string | null;
    lastUpdate: string | null;
    waitingDays: number | null;
    blocker: string | null;
    /** Repo passes the credible-repo rule in the sheet's Notes & Method tab. */
    credible: boolean;
    /** Teaching repos (our-dev-wall, workbook, ...) never count as credible. */
    teaching: boolean;
    approved: boolean;
    url: string;
}

export interface TrackerAppreciation {
    repo: string;
    prNumber: number | null;
    prTitle: string;
    reviewer: string;
    reviewerRole: string;
    date: string | null;
    type: string;
    comment: string;
    url: string;
}

export interface TrackerTotals {
    total: number;
    open: number;
    merged: number;
    closed: number;
    credibleMerges: number;
    credibleOpen: number;
    /** Merged ÷ resolved, 0-100. `null` when nothing has been resolved yet. */
    mergeSuccessPct: number | null;
    titleHygienePct: number | null;
    approvals: number;
    reviewFeedbackHandled: number;
    projects: number;
}

export interface TrackerProgress {
    prevTotal: number;
    prevMerged: number;
    prevGrade: Grade | null;
    gradeChange: string;
    summary: string;
}

export interface TrackerStudent {
    github: string;
    name: string;
    /** yyyy-mm-dd of the export every number here is as-of. */
    snapshotDate: string;
    status: StatusKey;
    statusLabel: string;
    priority: Priority;
    grade: Grade | null;
    gsocReadiness: string;
    gsocRank: number | null;
    gsocScore: number | null;
    gsocNote: string | null;
    totals: TrackerTotals;
    repos: string[];
    lastStudentActivity: string | null;
    daysSinceActivity: number | null;
    daysSinceMaintainer: number | null;
    waitingDays: number | null;
    blocker: string | null;
    recommendation: string | null;
    suggestedMessage: string | null;
    progress: TrackerProgress;
    prs: TrackerPR[];
    appreciation: TrackerAppreciation[];
    /**
     * When the PR numbers were last refreshed from GitHub. `null` means they are
     * still exactly what the imported sheet said. Pages read only this cache;
     * GitHub is called by the sync, never by a page view.
     */
    syncedAt: string | null;
    /** Last failed sync, kept so a stale row explains itself. Cleared on success. */
    syncError: string | null;
}

export const STATUS_LABELS: Record<StatusKey, string> = {
    merged: "Merged",
    stuck: "Stuck",
    inactive: "Inactive",
    "changes-requested": "Changes requested",
    "follow-up": "Follow-up needed",
    "waiting-on-maintainer": "Waiting on maintainer",
    "closed-without-merge": "Closed without merge",
    "no-pr-data": "No PR data",
};
