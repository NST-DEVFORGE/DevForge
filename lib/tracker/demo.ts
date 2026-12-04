import type { TrackerRecord } from "./records";
import type { TrackerPR, TrackerStudent } from "./types";

/**
 * Realistic made-up students for trying the tracker locally without touching
 * the shared Firestore project. Only reachable when NODE_ENV is not
 * "production" AND TRACKER_DEMO=1, so it can never show in production.
 */
export const demoEnabled = (): boolean => process.env.NODE_ENV !== "production" && process.env.TRACKER_DEMO === "1";

const DATA_DATE = "2026-11-13";

function pr(repo: string, n: number, title: string, state: TrackerPR["state"], created: string, closed: string | null, extra: Partial<TrackerPR> = {}): TrackerPR {
    return { repo, number: n, title, state, createdAt: created, closedAt: closed, lastUpdate: closed ?? created, waitingDays: null, blocker: null, credible: false, teaching: false, approved: false, url: `https://github.com/${repo}/pull/${n}`, ...extra };
}

function mk(github: string, name: string, status: TrackerStudent["status"], prs: TrackerPR[], extra: Partial<TrackerStudent> = {}): TrackerStudent {
    const merged = prs.filter((p) => p.state === "merged").length;
    const open = prs.filter((p) => p.state === "open").length;
    const closed = prs.filter((p) => p.state === "closed").length;
    const lastOpened = prs.map((p) => p.createdAt ?? "").sort().pop() || null;
    return {
        github, name, snapshotDate: DATA_DATE, status, statusLabel: status, priority: status === "stuck" || status === "inactive" ? "Critical" : "Medium",
        grade: merged >= 4 ? "A" : merged >= 2 ? "B" : prs.length ? "C" : "D", gsocReadiness: merged >= 3 ? "On track" : "Needs external signal", gsocRank: null, gsocScore: null, gsocNote: null,
        totals: { total: prs.length, open, merged, closed, credibleMerges: prs.filter((p) => p.state === "merged" && p.credible).length, credibleOpen: prs.filter((p) => p.state === "open" && p.credible).length, mergeSuccessPct: merged + closed ? Math.round((merged / (merged + closed)) * 100) : null, titleHygienePct: 60, approvals: 0, reviewFeedbackHandled: 0, projects: new Set(prs.map((p) => p.repo)).size },
        repos: [...new Set(prs.map((p) => p.repo))], lastStudentActivity: lastOpened,
        daysSinceActivity: lastOpened ? Math.round((Date.parse(`${DATA_DATE}T00:00:00Z`) - Date.parse(`${lastOpened}T00:00:00Z`)) / 86_400_000) : null,
        daysSinceMaintainer: null, waitingDays: null, blocker: null, recommendation: null, suggestedMessage: null,
        progress: { prevTotal: Math.max(0, prs.length - 2), prevMerged: Math.max(0, merged - 1), prevGrade: null, gradeChange: "", summary: "" },
        prs, appreciation: [], syncedAt: null, syncError: null, ...extra,
    };
}

const C = { credible: true };
export function demoStudents(): TrackerStudent[] {
    return [
        mk("asha-rao", "Asha Rao", "merged", [
            pr("django/django", 22001, "Fixed #35100 -- Clarified QuerySet docs", "merged", "2026-09-08", "2026-09-12", C),
            pr("pandas-dev/pandas", 71001, "DOC: fix typo in read_csv", "merged", "2026-09-22", "2026-09-25", C),
            pr("zulip/zulip", 40001, "docs: update setup guide", "merged", "2026-10-06", "2026-10-09", C),
            pr("checkstyle/checkstyle", 22450, "Issue #22400: add test", "merged", "2026-10-20", "2026-10-27", C),
            pr("zulip/zulip", 40500, "docs: fix broken link", "merged", "2026-11-04", "2026-11-11", C),
            pr("django/django", 22250, "Fixed #37000 -- Tidied admin docs", "open", "2026-11-10", null, { ...C, waitingDays: 3 }),
        ], { appreciation: [{ repo: "zulip/zulip", prNumber: 40500, prTitle: "docs: fix broken link", reviewer: "timabbott", reviewerRole: "MEMBER", date: "2026-11-11", type: "Personal praise", comment: "Thanks, this is a clear improvement.", url: "https://github.com/zulip/zulip/pull/40500" }] }),
        mk("rohan-mehta", "Rohan Mehta", "merged", [
            pr("sugarlabs/musicblocks", 9100, "fix: palette search cursor", "merged", "2026-09-30", "2026-10-04", C),
            pr("sugarlabs/musicblocks", 9400, "test: cover search messages", "merged", "2026-10-18", "2026-10-22", C),
            pr("sugarlabs/musicblocks", 10100, "fix: guard invalid EDO values", "merged", "2026-11-03", "2026-11-09", C),
            pr("sugarlabs/musicblocks", 10300, "fix: restore trashed blocks", "open", "2026-11-10", null, C),
        ], { appreciation: [{ repo: "sugarlabs/musicblocks", prNumber: 10100, prTitle: "fix: guard invalid EDO values", reviewer: "zealot-zew", reviewerRole: "COLLABORATOR", date: "2026-11-09", type: "Review comment", comment: "Looks good, thanks for the thorough tests.", url: "https://github.com/sugarlabs/musicblocks/pull/10100" }] }),
        mk("meera-iyer", "Meera Iyer", "stuck", [
            pr("apache/airflow", 74100, "Databricks: detect table version changes", "open", "2026-09-28", null, { ...C, waitingDays: 46, blocker: "no maintainer response since opening (46d)" }),
            pr("apache/airflow", 74300, "docs: operator example", "open", "2026-10-06", null, { ...C, waitingDays: 38 }),
        ], { waitingDays: 46, blocker: "no maintainer response since opening (46d)", recommendation: "Post a polite nudge, or route to another maintainer." }),
        mk("karan-singh", "Karan Singh", "changes-requested", [
            pr("axios/axios", 11284, "docs: clarify npm test requirements", "merged", "2026-10-03", "2026-10-05", C),
            pr("axios/axios", 11287, "fix: serialize customProps in toJSON", "open", "2026-10-03", null, { ...C, waitingDays: 23, blocker: "changes requested 23d ago, not addressed" }),
        ], { waitingDays: 23, blocker: "changes requested 23d ago, not addressed" }),
        mk("divya-nair", "Divya Nair", "inactive", [
            pr("ssagar1999/our-dev-wall", 118, "firstcommit", "open", "2026-08-21", null, { teaching: true, waitingDays: 84 }),
        ], { waitingDays: 84, blocker: "no maintainer response since opening (84d)", daysSinceActivity: 84 }),
        mk("farhan-ali", "Farhan Ali", "waiting-on-maintainer", [
            pr("metabrainz/listenbrainz-server", 3970, "BrainzPlayer: add aria-labels", "merged", "2026-11-02", "2026-11-02", C),
            pr("metabrainz/listenbrainz-server", 3979, "LB-2023: setting to hide flair animations", "open", "2026-11-09", null, { ...C, waitingDays: 4 }),
            pr("metabrainz/listenbrainz-server", 3986, "LB-2002: dedupe merged recordings", "open", "2026-11-12", null, { ...C, waitingDays: 1 }),
        ]),
        mk("sneha-kulkarni", "Sneha Kulkarni", "follow-up", [
            pr("ant-design/ant-design", 59451, "docs: tip on running tests", "merged", "2026-10-01", "2026-10-02", C),
            pr("openmrs/openmrs-core", 6667, "TRUNK-6727: exclude retired locations", "open", "2026-10-08", null, { ...C, waitingDays: 36 }),
        ], { waitingDays: 36 }),
        mk("vikram-patel", "Vikram Patel", "no-pr-data", []),
        mk("ananya-das", "Ananya Das", "closed-without-merge", [
            pr("stdlib-js/stdlib", 15417, "chore: fix lint errors", "closed", "2026-09-22", "2026-09-25", C),
        ]),
        mk("tanvi-shah", "Tanvi Shah", "merged", [
            pr("ssagar1999/our-dev-wall", 38, "Add profile", "merged", "2026-08-20", "2026-08-21", { teaching: true }),
            pr("NST-DEVFORGE/workbook", 25, "Sign the workbook", "merged", "2026-09-21", "2026-09-22", { teaching: true }),
        ]),
    ];
}

export function demoRecords(): TrackerRecord[] {
    const base = { authorUsn: "demo", authorName: "Demo Mentor", createdAt: "2026-11-10T09:00:00.000Z", updatedAt: "2026-11-10T09:00:00.000Z" };
    return [
        { ...base, id: "d1", github: "asha-rao", kind: "task", title: "Fix #37000: admin docs typo sweep", repo: "django/django", issueNumber: 37000, issueUrl: "https://github.com/django/django/issues/37000", description: "Read the admin docs and fix wording issues.", difficulty: "easy", status: "in-review", assignedAt: "2026-11-05", dueDate: "2026-11-14", blockers: "", nextAction: "Respond to review comments", dedupeKey: "d1" },
        { ...base, id: "d2", github: "asha-rao", kind: "task", title: "Zulip setup guide cleanup", repo: "zulip/zulip", issueNumber: 40001, issueUrl: "", description: "", difficulty: "medium", status: "done", assignedAt: "2026-11-01", dueDate: "2026-11-10", blockers: "", nextAction: "", completedAt: "2026-11-11T08:00:00.000Z", dedupeKey: "d2" },
        { ...base, id: "d3", github: "asha-rao", kind: "note", noteType: "overcame-challenge", text: "Struggled with the Django contribution workflow at first; paired with a mentor and now submits clean PRs.", visibility: "mentors", relatedTask: "", dedupeKey: "d3" },
        { ...base, id: "d4", github: "asha-rao", kind: "appreciation", title: "Consistent, kind reviews", reason: "Helped two juniors fix their first PRs.", badge: "helpful-reviewer", sourceUrl: "", date: "2026-11-08", dedupeKey: "d4" },
        { ...base, id: "d5", github: "asha-rao", kind: "review", weekStart: "2026-11-09", completed: "Merged the zulip docs fix.", inProgress: "Admin docs sweep.", learned: "How Django tickets map to PRs.", difficult: "Writing a good ticket reference.", helpNeeded: "", nextWeek: "Pick a small bug in pandas.", blockers: "", confidence: 4, hours: 8, mentorFeedback: "", dedupeKey: "d5" },
        { ...base, id: "d6", github: "meera-iyer", kind: "task", title: "Databricks table version detection", repo: "apache/airflow", issueNumber: 74195, issueUrl: "", description: "", difficulty: "hard", status: "blocked", assignedAt: "2026-09-28", dueDate: "2026-10-30", blockers: "No maintainer has reviewed it in 6 weeks.", nextAction: "Ask in the airflow Slack for a reviewer", dedupeKey: "d6" },
        { ...base, id: "d7", github: "meera-iyer", kind: "context", contextType: "approved-leave", startDate: "2026-10-12", endDate: "2026-10-25", text: "Exams.", dedupeKey: "d7" },
        { ...base, id: "d8", github: "rohan-mehta", kind: "appreciation", title: "Mentor’s choice: tests first", reason: "Writes a failing test before every fix.", badge: "mentors-choice", sourceUrl: "", date: "2026-11-09", dedupeKey: "d8" },
    ] as TrackerRecord[];
}

type Store = { students: Map<string, TrackerStudent>; records: Map<string, TrackerRecord> };
const g = globalThis as unknown as { __trackerDemo?: Store };

/** Kept on globalThis so dev hot-reloads do not reset what you just typed in. */
export function demoStore(): Store {
    if (!g.__trackerDemo) {
        g.__trackerDemo = { students: new Map(demoStudents().map((s) => [s.github, s])), records: new Map(demoRecords().map((r) => [r.id, r])) };
    }
    return g.__trackerDemo;
}
