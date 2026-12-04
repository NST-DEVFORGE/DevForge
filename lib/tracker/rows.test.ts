import { describe, expect, it } from "vitest";
import { averageConsistency, filterRows, NO_FILTERS, sortRows, toRow, type TrackerRow } from "./rows";
import { needsAttention, summarize } from "./summary";
import type { TrackerStudent } from "./types";

function s(over: Partial<TrackerStudent> & { github: string }): TrackerStudent {
    return {
        name: over.github, snapshotDate: "2026-11-13", status: "merged", statusLabel: "Merged", priority: "Completed", grade: "B",
        gsocReadiness: "", gsocRank: null, gsocScore: null, gsocNote: null,
        totals: { total: 2, open: 0, merged: 2, closed: 0, credibleMerges: 0, credibleOpen: 0, mergeSuccessPct: 100, titleHygienePct: null, approvals: 0, reviewFeedbackHandled: 0, projects: 1 },
        repos: ["org/a"], lastStudentActivity: null, daysSinceActivity: 3, daysSinceMaintainer: null, waitingDays: null, blocker: null,
        recommendation: null, suggestedMessage: null, progress: { prevTotal: 0, prevMerged: 0, prevGrade: null, gradeChange: "", summary: "" },
        prs: [], appreciation: [], syncedAt: null, syncError: null, ...over,
    };
}

const people = [
    s({ github: "ok", name: "Ok Person" }),
    s({ github: "stuck1", name: "Stuck One", status: "stuck", priority: "Critical", waitingDays: 80, grade: "D", daysSinceActivity: 40 }),
    s({ github: "quiet", name: "Quiet", status: "no-pr-data", priority: "Medium", grade: null, daysSinceActivity: null, totals: { ...s({ github: "x" }).totals, total: 0, merged: 0 } }),
];

describe("needsAttention / summarize", () => {
    it("flags stuck students and critical priority only", () => {
        expect(needsAttention(people[1])).toBe(true);
        expect(needsAttention(people[0])).toBe(false);
        expect(needsAttention(people[2])).toBe(false);
    });

    it("totals the cohort and counts activity within seven days", () => {
        const sum = summarize(people);
        expect(sum).toMatchObject({ students: 3, withPR: 2, totalPRs: 4, mergedPRs: 4, activeThisWeek: 1, inactiveThisWeek: 2, needAttention: 1, projects: 1 });
        expect(sum.byStatus.stuck).toBe(1);
        expect(sum.byGrade).toEqual({ A: 0, B: 1, C: 0, D: 1 });
    });

    it("handles an empty cohort", () => {
        expect(summarize([])).toMatchObject({ students: 0, totalPRs: 0, needAttention: 0 });
    });
});

describe("filterRows / sortRows", () => {
    const rows: TrackerRow[] = people.map((p) => toRow(p));

    it("searches name, handle, repo and PR titles case-insensitively", () => {
        expect(filterRows(rows, { ...NO_FILTERS, query: "STUCK" }).map((r) => r.github)).toEqual(["stuck1"]);
        expect(filterRows(rows, { ...NO_FILTERS, query: "org/a" })).toHaveLength(3);
        expect(filterRows(rows, { ...NO_FILTERS, query: "zzz" })).toHaveLength(0);
    });

    it("combines status, grade and attention filters", () => {
        expect(filterRows(rows, { ...NO_FILTERS, status: "stuck", grade: "D" })).toHaveLength(1);
        expect(filterRows(rows, { ...NO_FILTERS, attentionOnly: true })).toHaveLength(1);
        expect(filterRows(rows, { ...NO_FILTERS, grade: "A" })).toHaveLength(0);
    });

    it("sorts by waiting days both ways, with unknown waits last when ascending", () => {
        expect(sortRows(rows, "waiting", "desc")[0].github).toBe("stuck1");
        expect(sortRows(rows, "waiting", "asc")[2].github).toBe("stuck1");
    });

    it("sorts names alphabetically and does not mutate its input", () => {
        const copy = [...rows];
        expect(sortRows(rows, "name", "asc").map((r) => r.name)).toEqual(["Ok Person", "Quiet", "Stuck One"]);
        expect(rows).toEqual(copy);
    });
});

describe("direction and consistency on rows", () => {
    it("carries a direction and consistency, and filters by direction", () => {
        const rows = people.map((p) => toRow(p));
        expect(rows.every((r) => ["improving", "stable", "declining", "insufficient"].includes(r.direction))).toBe(true);
        expect(filterRows(rows, { ...NO_FILTERS, direction: "insufficient" }).length).toBe(rows.filter((r) => r.direction === "insufficient").length);
        expect(filterRows(rows, { ...NO_FILTERS, direction: "declining" }).every((r) => r.direction === "declining")).toBe(true);
    });

    it("averages only the students that have a score", () => {
        const base = toRow(people[0]);
        expect(averageConsistency([])).toBeNull();
        expect(averageConsistency([{ ...base, consistency: null }])).toBeNull();
        expect(averageConsistency([{ ...base, consistency: 80 }, { ...base, consistency: 40 }, { ...base, consistency: null }])).toBe(60);
    });

    it("sorts by consistency with unscored students last when descending", () => {
        const base = toRow(people[0]);
        const sorted = sortRows([{ ...base, github: "a", consistency: null }, { ...base, github: "b", consistency: 90 }, { ...base, github: "c", consistency: 10 }], "consistency", "desc");
        expect(sorted.map((r) => r.github)).toEqual(["b", "c", "a"]);
    });
});
