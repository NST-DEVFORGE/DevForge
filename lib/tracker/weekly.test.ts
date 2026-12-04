import { describe, expect, it } from "vitest";
import { buildEvents } from "./metrics";
import { recordEvents } from "./records";
import { pr, record, student } from "./test-fixtures";
import { weeklySummary } from "./weekly";

const WEEK = "2026-11-09";

function summary(records: Parameters<typeof recordEvents>[0], prs = [pr({ url: "p", createdAt: "2026-11-10" })], asOf?: string) {
    const s = student({ prs });
    return weeklySummary(s, records, buildEvents(s, recordEvents(records)), WEEK, [], asOf);
}

describe("weeklySummary", () => {
    it("covers Monday to Sunday", () => {
        expect(summary([]).week).toEqual({ start: "2026-11-09", end: "2026-11-15" });
    });

    it("lists new PRs, merges and finished tasks for the week only", () => {
        const s = summary(
            [record("task", { title: "Finished", status: "done", completedAt: "2026-11-11T00:00:00.000Z" }), record("task", { title: "Old", status: "done", completedAt: "2026-10-01T00:00:00.000Z" })],
            [pr({ url: "m", title: "Merged one", state: "merged", createdAt: "2026-11-02", closedAt: "2026-11-12" }), pr({ url: "o", title: "New one", createdAt: "2026-11-10" })],
        );
        expect(s.completed).toEqual(expect.arrayContaining(["Merged: Merged one", "Task done: Finished"]));
        expect(s.completed.join()).not.toContain("Old");
        expect(s.newContributions).toEqual(["New one"]);
    });

    it("reports a task due this week and not finished as a missed goal", () => {
        const s = summary([record("task", { title: "Late", status: "in-progress", dueDate: "2026-11-12" }), record("task", { title: "OnTime", status: "done", dueDate: "2026-11-12", completedAt: "2026-11-11T00:00:00.000Z" })]);
        expect(s.missedGoals).toEqual(["Late was due 2026-11-12"]);
    });

    it("does not call a task missed before its due date has passed", () => {
        const late = record("task", { title: "Soon", status: "in-progress", dueDate: "2026-11-14" });
        expect(summary([late], undefined, "2026-11-13").missedGoals).toEqual([]);
        expect(summary([late], undefined, "2026-11-15").missedGoals).toEqual(["Soon was due 2026-11-14"]);
        expect(summary([record("task", { title: "Today", status: "planned", dueDate: "2026-11-13" })], undefined, "2026-11-13").missedGoals).toEqual([]);
    });

    it("shows task statuses as words, not codes", () => {
        expect(summary([record("task", { title: "R", status: "in-review" })]).ongoing.join()).toContain("(in review)");
    });

    it("collects blockers from blocked tasks and the week's review", () => {
        const s = summary([record("task", { title: "T", status: "blocked", blockers: "Waiting on CI" }), record("review", { weekStart: WEEK, blockers: "No laptop" })]);
        expect(s.blockers).toEqual(["T: Waiting on CI", "Weekly review: No laptop"]);
        expect(s.nextSteps.join(" ")).toContain("blockers");
    });

    it("asks for a review when none was recorded, and surfaces help requests", () => {
        expect(summary([]).nextSteps.join(" ")).toContain("No weekly review");
        expect(summary([record("review", { weekStart: WEEK, helpNeeded: "Git rebase" })]).nextSteps[0]).toContain("Git rebase");
    });

    it("lists open work as ongoing", () => {
        const s = summary([record("task", { title: "Active", status: "in-progress" })]);
        expect(s.ongoing).toEqual(expect.arrayContaining(["Active (working on it)", "Open PR: T"]));
    });
});
