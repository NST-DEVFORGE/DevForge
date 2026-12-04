import { describe, expect, it } from "vitest";
import {
    activityPoints, addDays, asOfDate, buildEvents, consistencyScore, countKinds, firstEventDate, inRange, isIsoDate, previousRange, progressDirection, sparkline,
    resolveRange, spanDays, weekStart, weekStreaks, weeklyBuckets, type ActivityEvent,
} from "./metrics";
import { pr, student } from "./test-fixtures";

const ev = (date: string, kind: ActivityEvent["kind"] = "pr_opened", url = `u-${date}-${kind}`): ActivityEvent => ({ date, kind, title: "t", detail: "d", url });

describe("dates and ranges", () => {
    it("validates ISO dates strictly", () => {
        expect(isIsoDate("2026-11-13")).toBe(true);
        expect(isIsoDate("2026-02-30")).toBe(false);
        expect(isIsoDate("13/11/2026")).toBe(false);
        expect(isIsoDate("")).toBe(false);
    });

    it("finds the Monday of a week and adds days across month ends", () => {
        expect(weekStart("2026-11-13")).toBe("2026-11-09"); // Friday
        expect(weekStart("2026-11-09")).toBe("2026-11-09");
        expect(weekStart("2026-11-15")).toBe("2026-11-09"); // Sunday
        expect(addDays("2026-11-30", 1)).toBe("2026-12-01");
    });

    it("resolves presets ending on asOf and is inclusive", () => {
        const r = resolveRange("1w", "2026-11-13");
        expect(r).toEqual({ start: "2026-11-07", end: "2026-11-13" });
        expect(spanDays(r!)).toBe(7);
        expect(spanDays(resolveRange("2m", "2026-11-13")!)).toBe(60);
    });

    it("rejects bad custom ranges", () => {
        expect(resolveRange("custom", "2026-11-13")).toBeNull();
        expect(resolveRange("custom", "2026-11-13", { start: "2026-11-10", end: "2026-11-01" })).toBeNull();
        expect(resolveRange("custom", "2026-11-13", { start: "nope", end: "2026-11-01" })).toBeNull();
        expect(resolveRange("custom", "2026-11-13", { start: "2026-11-01", end: "2026-11-10" })).toEqual({ start: "2026-11-01", end: "2026-11-10" });
    });

    it("builds the previous window of equal length directly before", () => {
        expect(previousRange({ start: "2026-11-07", end: "2026-11-13" })).toEqual({ start: "2026-10-31", end: "2026-11-06" });
    });

    it("uses the later of snapshot and sync date as the data date", () => {
        expect(asOfDate({ snapshotDate: "2026-11-13", syncedAt: null })).toBe("2026-11-13");
        expect(asOfDate({ snapshotDate: "2026-11-13", syncedAt: "2026-12-01T05:00:00Z" })).toBe("2026-12-01");
        expect(asOfDate({ snapshotDate: "2026-11-13", syncedAt: "2026-11-01T05:00:00Z" })).toBe("2026-11-13");
        expect(asOfDate({ snapshotDate: "2026-11-13", syncedAt: "garbage" })).toBe("2026-11-13");
    });
});

describe("buildEvents", () => {
    it("emits opened, merged and closed events and appreciation", () => {
        const events = buildEvents(student({
            prs: [
                pr({ url: "m", state: "merged", createdAt: "2026-10-01", closedAt: "2026-10-05" }),
                pr({ url: "c", state: "closed", createdAt: "2026-10-02", closedAt: "2026-10-03" }),
                pr({ url: "o", state: "open", createdAt: "2026-10-04" }),
            ],
            appreciation: [{ repo: "o/r", prNumber: 1, prTitle: "T", reviewer: "x", reviewerRole: "", date: "2026-10-06", type: "", comment: "Nice", url: "a" }],
        }));
        expect(countKinds(events)).toMatchObject({ pr_opened: 3, pr_merged: 1, pr_closed: 1, appreciation: 1, task_completed: 0 });
        expect(events[0].date).toBe("2026-10-06"); // newest first
    });

    it("counts a duplicated record once and skips undated or malformed ones", () => {
        const events = buildEvents(student({
            prs: [pr({ url: "same" }), pr({ url: "same" }), pr({ url: "nodate", createdAt: null }), pr({ url: "bad", createdAt: "yesterday" }), pr({ url: "mergedNoDate", state: "merged", createdAt: "2026-10-01", closedAt: null })],
        }));
        expect(events.filter((e) => e.kind === "pr_opened")).toHaveLength(2);
        expect(events.filter((e) => e.kind === "pr_merged")).toHaveLength(0);
    });

    it("accepts full ISO timestamps by taking the day", () => {
        expect(buildEvents(student({ prs: [pr({ url: "t", createdAt: "2026-10-01T10:00:00Z" })] }))[0].date).toBe("2026-10-01");
    });
});

describe("counting and buckets", () => {
    const events = [ev("2026-11-02"), ev("2026-11-04", "pr_merged"), ev("2026-11-11"), ev("2026-10-01")];

    it("filters inclusively and weights merges higher", () => {
        const inside = inRange(events, { start: "2026-11-02", end: "2026-11-11" });
        expect(inside).toHaveLength(3);
        expect(activityPoints(inside)).toBe(4);
        expect(activityPoints([])).toBe(0);
    });

    it("buckets by Monday weeks and clips partial weeks to the range", () => {
        const buckets = weeklyBuckets(events, { start: "2026-11-02", end: "2026-11-13" });
        expect(buckets.map((b) => b.week)).toEqual(["2026-11-02", "2026-11-09"]);
        expect(buckets[0]).toMatchObject({ pr_opened: 1, pr_merged: 1 });
        expect(buckets[1]).toMatchObject({ pr_opened: 1, from: "2026-11-09", to: "2026-11-13" });
        expect(weeklyBuckets(events, { start: "2026-11-04", end: "2026-11-04" })[0]).toMatchObject({ from: "2026-11-04", to: "2026-11-04" });
    });
});

describe("progressDirection", () => {
    const range = { start: "2026-11-01", end: "2026-11-30" };
    const old = ev("2026-09-01"); // gives the student a long history

    it("is insufficient when the first activity is under two weeks old", () => {
        const d = progressDirection([ev("2026-11-25")], range);
        expect(d.direction).toBe("insufficient");
        expect(progressDirection([], range).direction).toBe("insufficient");
    });

    it("is improving when activity rises by 20% or more", () => {
        const d = progressDirection([old, ev("2026-10-05"), ev("2026-11-03"), ev("2026-11-10"), ev("2026-11-20")], range);
        expect(d).toMatchObject({ direction: "improving", current: 3, previous: 1 });
        expect(d.explanation).toMatch(/Improving/);
    });

    it("is declining when activity falls by 20% or more, and says it may be a break", () => {
        const d = progressDirection([old, ev("2026-10-05"), ev("2026-10-10"), ev("2026-10-15"), ev("2026-11-20")], range);
        expect(d).toMatchObject({ direction: "declining", changePct: -67 });
        expect(d.explanation).toMatch(/break or private work/);
    });

    it("is stable inside the 20% band, and when both periods are empty", () => {
        const flat = progressDirection([old, ev("2026-10-05"), ev("2026-11-05")], range);
        expect(flat.direction).toBe("stable");
        expect(progressDirection([old], { start: "2026-11-01", end: "2026-11-30" })).toMatchObject({ direction: "stable", changePct: null });
    });

    it("treats first activity after an empty period as improving", () => {
        expect(progressDirection([old, ev("2026-11-05")], range)).toMatchObject({ direction: "improving", previous: 0, changePct: null });
    });

    it("does not let a merge count the same as an open", () => {
        const d = progressDirection([old, ev("2026-11-05", "pr_merged")], range);
        expect(d.current).toBe(2);
    });
});

describe("consistencyScore", () => {
    const range = { start: "2026-10-19", end: "2026-11-15" }; // four full Mon-Sun weeks

    it("returns null when the student has done nothing", () => {
        expect(consistencyScore([], range)).toBeNull();
        expect(consistencyScore([ev("2026-11-01", "appreciation")], range)).toBeNull();
    });

    it("scores a student active every week highly, with an explanation that adds up", () => {
        const r = consistencyScore([ev("2026-10-20"), ev("2026-10-27"), ev("2026-11-03"), ev("2026-11-14")], range)!;
        expect(r.score).toBe(99);
        expect(r.parts.reduce((s, p) => s + p.points, 0)).toBe(r.score);
        expect(r.explanation).toContain("4 of 4 weeks");
    });

    it("scores a one-off burst much lower", () => {
        const r = consistencyScore([ev("2026-10-20")], range)!;
        expect(r.score).toBeLessThan(40);
        expect(r.parts[0].detail).toBe("Active in 1 of 4 weeks");
    });

    it("only counts what the student did, not appreciation or closures", () => {
        const r = consistencyScore([ev("2026-10-20"), ev("2026-10-27", "appreciation"), ev("2026-11-03", "pr_closed")], range)!;
        expect(r.parts[0].detail).toBe("Active in 1 of 4 weeks");
    });

    it("leaves fully excused weeks out instead of counting them against the student", () => {
        const events = [ev("2026-10-20"), ev("2026-11-10")];
        const without = consistencyScore(events, range)!;
        const leave = Array.from({ length: 14 }, (_, i) => addDays("2026-10-26", i)); // two whole Mon-Sun weeks
        const withLeave = consistencyScore(events, range, leave)!;
        expect(withLeave.score).toBeGreaterThan(without.score);
        expect(withLeave.parts[0].detail).toBe("Active in 2 of 2 weeks");
        expect(withLeave.explanation).toContain("2 excused weeks");
    });

    it("returns null if every week is excused", () => {
        const all = Array.from({ length: 28 }, (_, i) => addDays("2026-10-19", i));
        expect(consistencyScore([ev("2026-10-20")], range, all)).toBeNull();
    });

    it("is never above 100", () => {
        const many = Array.from({ length: 28 }, (_, i) => ev(addDays("2026-10-19", i)));
        expect(consistencyScore(many, range)!.score).toBeLessThanOrEqual(100);
    });
});

describe("weekStreaks", () => {
    it("is zero without activity", () => {
        expect(weekStreaks([], "2026-11-13")).toEqual({ currentWeeks: 0, longestWeeks: 0 });
    });

    it("counts consecutive active weeks and tracks the longest", () => {
        const events = [ev("2026-09-01"), ev("2026-09-08"), ev("2026-09-15"), ev("2026-10-20"), ev("2026-10-27"), ev("2026-11-03"), ev("2026-11-10")];
        expect(weekStreaks(events, "2026-11-13")).toEqual({ currentWeeks: 4, longestWeeks: 4 });
    });

    it("does not break the streak for a current week that has not had activity yet", () => {
        const events = [ev("2026-10-27"), ev("2026-11-03")];
        expect(weekStreaks(events, "2026-11-11").currentWeeks).toBe(2);
    });

    it("breaks after a missed week, but an excused week bridges the gap", () => {
        const events = [ev("2026-10-13"), ev("2026-10-27"), ev("2026-11-03")];
        expect(weekStreaks(events, "2026-11-05").currentWeeks).toBe(2);
        const leave = Array.from({ length: 7 }, (_, i) => addDays("2026-10-19", i));
        expect(weekStreaks(events, "2026-11-05", leave).currentWeeks).toBe(3);
    });
});

describe("all-time range and sparkline", () => {
    it("runs from the first event to the data date, falling back to two months with none", () => {
        expect(resolveRange("all", "2026-11-13", undefined, "2026-08-20")).toEqual({ start: "2026-08-20", end: "2026-11-13" });
        expect(resolveRange("all", "2026-11-13", undefined, null)).toEqual({ start: "2026-09-15", end: "2026-11-13" });
        expect(resolveRange("all", "2026-11-13", undefined, "2027-01-01")).toEqual({ start: "2026-09-15", end: "2026-11-13" });
    });

    it("gives twelve weekly counts, oldest first, counting only what the student did", () => {
        const spark = sparkline([ev("2026-11-10"), ev("2026-11-11", "pr_merged"), ev("2026-11-12", "appreciation"), ev("2026-10-27"), ev("2026-02-01")], "2026-11-13");
        expect(spark).toHaveLength(12);
        expect(spark[11]).toBe(2); // week of 9 Nov: one opened + one merged; appreciation is not the student's action
        expect(spark[9]).toBe(1); // week of 26 Oct
        expect(spark.reduce((a, b) => a + b, 0)).toBe(3); // the February event is outside the window
        expect(sparkline([], "2026-11-13")).toEqual(Array(12).fill(0));
    });

    it("finds the earliest event regardless of order", () => {
        expect(firstEventDate([ev("2026-10-05"), ev("2026-08-01"), ev("2026-09-01")])).toBe("2026-08-01");
        expect(firstEventDate([])).toBeNull();
    });
});
