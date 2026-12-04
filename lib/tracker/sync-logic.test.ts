import { describe, expect, it } from "vitest";
import { applyFailure, applyFetched, isCredibleRepo, isOwnRepo, pickStale, type FetchedPR } from "./sync-logic";
import type { TrackerStudent } from "./types";

const NOW = new Date("2026-11-20T10:00:00Z");

function student(over: Partial<TrackerStudent> = {}): TrackerStudent {
    return {
        github: "asha-r", name: "Asha", snapshotDate: "2026-11-13", status: "stuck", statusLabel: "Stuck", priority: "Critical",
        grade: "C", gsocReadiness: "Nearly there", gsocRank: null, gsocScore: null, gsocNote: null,
        totals: { total: 1, open: 1, merged: 0, closed: 0, credibleMerges: 0, credibleOpen: 0, mergeSuccessPct: null, titleHygienePct: 40, approvals: 2, reviewFeedbackHandled: 1, projects: 1 },
        repos: ["org/a"], lastStudentActivity: "2026-11-06", daysSinceActivity: 7, daysSinceMaintainer: null, waitingDays: 52,
        blocker: "no response", recommendation: "nudge", suggestedMessage: "hi",
        progress: { prevTotal: 0, prevMerged: 0, prevGrade: null, gradeChange: "", summary: "" },
        prs: [{ repo: "org/a", number: 1, title: "t", state: "open", createdAt: "2026-11-06", closedAt: null, lastUpdate: "2026-11-07", waitingDays: 52, blocker: "no response", credible: false, teaching: false, approved: true, url: "https://github.com/org/a/pull/1" }],
        appreciation: [], syncedAt: null, syncError: null, ...over,
    };
}

const pr = (over: Partial<FetchedPR> = {}): FetchedPR => ({
    repo: "org/a", number: 1, title: "t", state: "open", createdAt: "2026-11-06", closedAt: null,
    url: "https://github.com/org/a/pull/1", stars: 10, forks: 1, ...over,
});

describe("repo rules", () => {
    it("needs both stars and forks, and never counts teaching repos", () => {
        expect(isCredibleRepo("a/b", 200, 300)).toBe(true);
        expect(isCredibleRepo("a/b", 5000, 299)).toBe(false);
        expect(isCredibleRepo("NST-DEVFORGE/workbook", 9999, 9999)).toBe(false);
    });
    it("recognises a student's own repository, case-insensitively", () => {
        expect(isOwnRepo("Asha-R/site", "asha-r")).toBe(true);
        expect(isOwnRepo("org/site", "asha-r")).toBe(false);
    });
});

describe("applyFetched", () => {
    it("recomputes counts from what GitHub returned", () => {
        const out = applyFetched(student(), [pr({ state: "merged", closedAt: "2026-11-18" }), pr({ number: 2, url: "https://github.com/org/a/pull/2", state: "closed" })], NOW);
        expect(out.totals).toMatchObject({ total: 2, merged: 1, closed: 1, open: 0, mergeSuccessPct: 50 });
    });

    it("keeps mentor-owned fields and PR details it cannot see on GitHub", () => {
        const out = applyFetched(student(), [pr()], NOW);
        expect(out.status).toBe("stuck");
        expect(out.recommendation).toBe("nudge");
        expect(out.prs[0]).toMatchObject({ approved: true, waitingDays: 52 });
        expect(out.totals.approvals).toBe(2);
    });

    it("clears waiting info once a PR is no longer open", () => {
        const out = applyFetched(student(), [pr({ state: "merged" })], NOW);
        expect(out.prs[0]).toMatchObject({ waitingDays: null, blocker: null });
    });

    it("clears the student's blocker when no open PR is left", () => {
        const out = applyFetched(student({ waitingDays: 52, blocker: "no response" }), [pr({ state: "merged" })], NOW);
        expect(out).toMatchObject({ waitingDays: null, blocker: null });
    });

    it("keeps the blocker while the blocked PR is still open", () => {
        const out = applyFetched(student({ waitingDays: 52, blocker: "no response" }), [pr()], NOW);
        expect(out).toMatchObject({ waitingDays: 52, blocker: "no response" });
    });

    it("replaces a status GitHub contradicts", () => {
        expect(applyFetched(student({ status: "merged" }), [pr()], NOW).status).toBe("waiting-on-maintainer");
        expect(applyFetched(student({ status: "no-pr-data" }), [pr({ state: "merged" })], NOW).status).toBe("merged");
    });

    it("ignores PRs into the student's own repo and duplicates", () => {
        const out = applyFetched(student(), [pr(), pr(), pr({ repo: "asha-r/site", url: "https://github.com/asha-r/site/pull/1" })], NOW);
        expect(out.prs).toHaveLength(1);
    });

    it("stamps the sync and recomputes days since activity, never moving activity backwards", () => {
        const out = applyFetched(student({ lastStudentActivity: "2026-11-15" }), [pr({ createdAt: "2026-11-06" })], NOW);
        expect(out.syncedAt).toBe(NOW.toISOString());
        expect(out.lastStudentActivity).toBe("2026-11-15");
        expect(out.daysSinceActivity).toBe(5);
    });

    it("gives null merge success when nothing has resolved", () => {
        expect(applyFetched(student(), [pr()], NOW).totals.mergeSuccessPct).toBeNull();
    });
});

describe("applyFailure", () => {
    it("changes no numbers and does not mark the cache fresh", () => {
        const before = student();
        const out = applyFailure(before, "rate limited");
        expect(out.totals).toEqual(before.totals);
        expect(out.syncedAt).toBeNull();
        expect(out.syncError).toBe("rate limited");
    });
});

describe("pickStale", () => {
    const hour = 3_600_000;
    const at = (h: number) => new Date(NOW.getTime() - h * hour).toISOString();
    const list = [
        student({ github: "fresh", syncedAt: at(1) }),
        student({ github: "old", syncedAt: at(10) }),
        student({ github: "never", syncedAt: null }),
        student({ github: "older", syncedAt: at(20) }),
    ];

    it("skips fresh caches so a refresh does not touch GitHub for them", () => {
        expect(pickStale(list, NOW, 3 * hour).map((s) => s.github)).not.toContain("fresh");
    });
    it("orders never-synced first, then oldest", () => {
        expect(pickStale(list, NOW, 3 * hour).map((s) => s.github)).toEqual(["never", "older", "old"]);
    });
    it("caps the batch", () => {
        expect(pickStale(list, NOW, 3 * hour, 2)).toHaveLength(2);
    });
});
