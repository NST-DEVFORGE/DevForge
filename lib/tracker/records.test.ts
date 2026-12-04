import { describe, expect, it } from "vitest";
import { buildEvents, consistencyScore } from "./metrics";
import { byKind, currentWork, dedupeKey, excusedDays, recordEvents, recordInput } from "./records";
import { completionFor } from "./records-store";
import { pr, record, student } from "./test-fixtures";

const task = { github: "a", kind: "task", title: "Fix parser", difficulty: "hard", status: "planned", assignedAt: "2026-11-02" };

describe("recordInput validation", () => {
    it("accepts a minimal task and fills defaults", () => {
        const r = recordInput.parse(task);
        expect(r).toMatchObject({ kind: "task", repo: "", issueNumber: null, dueDate: null, blockers: "" });
    });

    it("rejects missing titles, bad dates and unknown kinds", () => {
        expect(recordInput.safeParse({ ...task, title: "  " }).success).toBe(false);
        expect(recordInput.safeParse({ ...task, assignedAt: "2026-02-30" }).success).toBe(false);
        expect(recordInput.safeParse({ ...task, kind: "nonsense" }).success).toBe(false);
        expect(recordInput.safeParse({ ...task, status: "finished" }).success).toBe(false);
    });

    it("rejects a due date before the assigned date", () => {
        const r = recordInput.safeParse({ ...task, dueDate: "2026-11-01" });
        expect(r.success).toBe(false);
    });

    it("rejects negative, zero and fractional issue numbers", () => {
        for (const n of [-1, 0, 1.5]) expect(recordInput.safeParse({ ...task, issueNumber: n }).success).toBe(false);
    });

    it("only allows http(s) links, never javascript: URLs", () => {
        expect(recordInput.safeParse({ ...task, issueUrl: "https://github.com/o/r/issues/1" }).success).toBe(true);
        expect(recordInput.safeParse({ ...task, issueUrl: "javascript:alert(1)" }).success).toBe(false);
        expect(recordInput.safeParse({ ...task, issueUrl: "ftp://x" }).success).toBe(false);
    });

    it("trims and caps text", () => {
        expect((recordInput.parse({ ...task, title: "  hi  " }) as { title: string }).title).toBe("hi");
        expect(recordInput.safeParse({ ...task, title: "x".repeat(141) }).success).toBe(false);
    });

    it("requires a Monday for weekly reviews and a 1-5 confidence", () => {
        const review = { github: "a", kind: "review", weekStart: "2026-11-09", confidence: 3 };
        expect(recordInput.safeParse(review).success).toBe(true);
        expect(recordInput.safeParse({ ...review, weekStart: "2026-11-10" }).success).toBe(false);
        expect(recordInput.safeParse({ ...review, confidence: 0 }).success).toBe(false);
        expect(recordInput.safeParse({ ...review, confidence: 6 }).success).toBe(false);
        expect(recordInput.safeParse({ ...review, hours: -2 }).success).toBe(false);
        expect(recordInput.safeParse({ ...review, hours: 81 }).success).toBe(false);
    });

    it("rejects leave that ends before it starts or runs over a year", () => {
        const c = { github: "a", kind: "context", contextType: "approved-leave", startDate: "2026-11-05", endDate: "2026-11-01" };
        expect(recordInput.safeParse(c).success).toBe(false);
        expect(recordInput.safeParse({ ...c, endDate: "2028-01-01" }).success).toBe(false);
        expect(recordInput.safeParse({ ...c, endDate: "2026-11-07" }).success).toBe(true);
    });

    it("requires a reason and a real date for appreciation, defaulting the badge", () => {
        const a = { github: "a", kind: "appreciation", title: "Thanks", reason: "Helped a lot", date: "2026-11-05" };
        expect((recordInput.parse(a) as { badge: string }).badge).toBe("general");
        expect(recordInput.safeParse({ ...a, reason: "" }).success).toBe(false);
        expect(recordInput.safeParse({ ...a, badge: "gold-star" }).success).toBe(false);
    });
});

describe("dedupeKey", () => {
    it("matches the same task regardless of case and spacing, but not a different one", () => {
        const a = recordInput.parse({ ...task, title: "Fix  Parser" });
        const b = recordInput.parse({ ...task, title: "fix parser" });
        const c = recordInput.parse({ ...task, title: "Fix lexer" });
        expect(dedupeKey(a)).toBe(dedupeKey(b));
        expect(dedupeKey(a)).not.toBe(dedupeKey(c));
    });

    it("allows one weekly review per week", () => {
        const r = (w: string) => recordInput.parse({ github: "a", kind: "review", weekStart: w, confidence: 3 });
        expect(dedupeKey(r("2026-11-09"))).toBe(dedupeKey(r("2026-11-09")));
        expect(dedupeKey(r("2026-11-09"))).not.toBe(dedupeKey(r("2026-11-16")));
    });
});

describe("excusedDays", () => {
    it("lists every day of every leave entry once, even when entries overlap", () => {
        const days = excusedDays([record("context", { startDate: "2026-11-01", endDate: "2026-11-03" }), record("context", { startDate: "2026-11-03", endDate: "2026-11-04" })]);
        expect(days.sort()).toEqual(["2026-11-01", "2026-11-02", "2026-11-03", "2026-11-04"]);
        expect(excusedDays([])).toEqual([]);
        expect(excusedDays([record("note")])).toEqual([]);
    });

    it("lifts the consistency score through to the score calculation", () => {
        const events = buildEvents(student({ prs: [pr({ url: "1", createdAt: "2026-10-20" }), pr({ url: "2", createdAt: "2026-11-10" })] }));
        const range = { start: "2026-10-19", end: "2026-11-15" };
        const leave = record("context", { startDate: "2026-10-26", endDate: "2026-11-08" });
        expect(consistencyScore(events, range, excusedDays([leave]))!.score).toBeGreaterThan(consistencyScore(events, range)!.score);
    });
});

describe("recordEvents", () => {
    it("turns completed tasks, appreciation, reviews and mentor observations into events", () => {
        const events = recordEvents([
            record("task", { status: "done", completedAt: "2026-11-08T09:00:00.000Z", title: "Ship it" }),
            record("task", { status: "in-progress", title: "Not done" }),
            record("appreciation", { title: "Nice", date: "2026-11-05" }),
            record("review", { weekStart: "2026-11-02" }),
            record("note", { noteType: "mentor-observation", createdAt: "2026-11-06T10:00:00.000Z" }),
            record("note", { noteType: "learned" }),
            record("context"),
        ]);
        expect(events.map((e) => e.kind).sort()).toEqual(["appreciation", "mentor_note", "task_completed", "weekly_review"]);
        expect(events.find((e) => e.kind === "weekly_review")?.date).toBe("2026-11-08");
        expect(events.find((e) => e.kind === "task_completed")?.title).toBe("Ship it");
    });

    it("counts a record once when the same event is passed twice", () => {
        const r = record("task", { status: "done", completedAt: "2026-11-08T09:00:00.000Z" });
        const events = buildEvents(student(), [...recordEvents([r]), ...recordEvents([r])]);
        expect(events.filter((e) => e.kind === "task_completed")).toHaveLength(1);
    });

    it("makes completed tasks and reviews count toward consistency", () => {
        const events = buildEvents(student(), recordEvents([record("task", { status: "done", completedAt: "2026-11-10T00:00:00.000Z" })]));
        expect(consistencyScore(events, { start: "2026-11-02", end: "2026-11-15" })).not.toBeNull();
    });
});

describe("currentWork", () => {
    it("picks blocked first, then in progress, and counts overdue and blocked", () => {
        const w = currentWork([
            record("task", { title: "Planned", status: "planned", dueDate: "2026-11-01" }),
            record("task", { title: "Going", status: "in-progress" }),
            record("task", { title: "Stuck", status: "blocked" }),
            record("task", { title: "Done", status: "done", dueDate: "2026-10-01" }),
        ], "2026-11-13");
        expect(w.task?.title).toBe("Stuck");
        expect(w).toMatchObject({ open: 3, overdue: 1, blocked: 1 });
    });

    it("is empty without open tasks", () => {
        expect(currentWork([record("task", { status: "done" })], "2026-11-13")).toEqual({ task: null, open: 0, overdue: 0, blocked: 0 });
        expect(byKind([record("note")], "task")).toEqual([]);
    });
});

describe("completionFor", () => {
    const input = recordInput.parse({ ...task, status: "done" });
    it("stamps completion the first time a task is done", () => {
        expect(completionFor(input, null, "2026-11-10T00:00:00.000Z")).toBe("2026-11-10T00:00:00.000Z");
    });
    it("keeps the original stamp on later edits and clears it when reopened", () => {
        const prev = record("task", { status: "done", completedAt: "2026-11-08T00:00:00.000Z" });
        const reopened = recordInput.parse({ ...task, status: "in-progress" });
        expect(completionFor(input, prev, "2026-11-12T00:00:00.000Z")).toBe("2026-11-08T00:00:00.000Z");
        expect(completionFor(reopened, prev, "x")).toBeNull();
    });
    it("is not applicable to other kinds", () => {
        expect(completionFor(recordInput.parse({ github: "a", kind: "note", noteType: "learned", text: "x" }), null, "x")).toBeUndefined();
    });
});
