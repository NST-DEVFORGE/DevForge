import { describe, expect, it } from "vitest";
import { engagementFor, summarizeEngagement } from "./engagement";
import { record, student } from "./test-fixtures";

const quiet = (over = {}) => student({ daysSinceActivity: 60, totals: { ...student().totals, total: 3 }, ...over });

describe("engagementFor", () => {
    it("calls a student with a recent PR active, even with leave on file", () => {
        const r = [record("context", { startDate: "2026-11-01", endDate: "2026-11-30" })];
        expect(engagementFor(student({ daysSinceActivity: 5 }), r).kind).toBe("active");
        expect(engagementFor(student({ daysSinceActivity: 30 }), []).kind).toBe("active");
    });

    it("treats leave covering the data date as a break, with the mentor's reason", () => {
        const r = [record("context", { contextType: "personal-circumstances", startDate: "2026-11-01", endDate: "2026-11-30", text: "Exams" })];
        const e = engagementFor(quiet(), r);
        expect(e.kind).toBe("break");
        expect(e.reason).toContain("Exams");
    });

    it("treats research and outside projects as other work", () => {
        const r = [record("context", { contextType: "external-project", startDate: "2026-11-10", endDate: "2026-12-10" })];
        expect(engagementFor(quiet(), r).kind).toBe("other-work");
    });

    it("ignores context that has ended or has not started", () => {
        const ended = [record("context", { startDate: "2026-10-01", endDate: "2026-10-20" })];
        const future = [record("context", { startDate: "2026-11-20", endDate: "2026-11-25" })];
        expect(engagementFor(quiet(), ended).kind).toBe("quiet");
        expect(engagementFor(quiet(), future).kind).toBe("quiet");
    });

    it("separates never-started from quiet, and says no reason is recorded", () => {
        expect(engagementFor(student({ daysSinceActivity: null }), []).kind).toBe("not-started");
        const q = engagementFor(quiet({ blocker: "Setup problem" }), []);
        expect(q.kind).toBe("quiet");
        expect(q.reason).toContain("no reason is recorded");
        expect(q.reason).toContain("Setup problem");
    });
});

describe("summarizeEngagement", () => {
    it("counts every kind and groups reasons for the inactive", () => {
        const s = summarizeEngagement([
            { engagement: "active", engagementGroup: "x" }, { engagement: "quiet", engagementGroup: "No reason recorded" },
            { engagement: "quiet", engagementGroup: "No reason recorded" }, { engagement: "break", engagementGroup: "Approved leave" },
        ]);
        expect(s.counts).toEqual({ active: 1, break: 1, "other-work": 0, quiet: 2, "not-started": 0 });
        expect(s.reasons[0]).toEqual({ kind: "quiet", group: "No reason recorded", count: 2 });
        expect(s.reasons).toHaveLength(2);
    });
});
