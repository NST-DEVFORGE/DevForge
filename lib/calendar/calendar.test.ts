import { buildPlanEvents } from "./plan";
import { describe, expect, it } from "vitest";
import { addDays, buildCalendarEvents, eventsOnDay, monthGrid, parseTimeRange, todayInIndia, upcoming } from "./build";
import { fold, toIcs } from "./ics";
import { PROGRAM_EVENTS } from "./programs";
import type { CalendarEvent } from "./types";

const ev = (over: Partial<CalendarEvent>): CalendarEvent => ({
    id: "x", title: "T", category: "session", group: "club", start: "2027-03-10", end: "2027-03-10", description: "d", confirmed: true, ...over,
});

describe("dates", () => {
    it("adds days across month and year ends", () => {
        expect(addDays("2026-12-31", 1)).toBe("2027-01-01");
        expect(addDays("2028-02-28", 1)).toBe("2028-02-29");
    });
    it("reads today in India even when UTC is still the previous day", () => {
        expect(todayInIndia(new Date("2026-12-06T20:00:00Z"))).toBe("2026-12-07");
    });
    it("parses session times", () => {
        expect(parseTimeRange("6:00 PM - 8:00 PM IST")).toEqual({ start: "18:00", end: "20:00" });
        expect(parseTimeRange("12:30 AM - 1:00 AM")).toEqual({ start: "00:30", end: "01:00" });
        expect(parseTimeRange("evening")).toBeNull();
    });
});

describe("monthGrid", () => {
    it("starts weeks on Sunday and pads with nulls", () => {
        const weeks = monthGrid(2027, 1); // Feb 2027 begins on a Monday
        expect(weeks[0][0]).toBeNull();
        expect(weeks[0][1]).toBe("2027-02-01");
        expect(weeks.flat().filter(Boolean)).toHaveLength(28);
        expect(weeks.every((w) => w.length === 7)).toBe(true);
    });
    it("handles leap-year February", () => {
        expect(monthGrid(2028, 1).flat().filter(Boolean)).toHaveLength(29);
    });
});

describe("events", () => {
    const all = buildCalendarEvents();

    it("includes club sessions and program windows, sorted by date", () => {
        expect(all.filter((e) => e.id.startsWith("club-"))).toHaveLength(50);
        expect(all.filter((e) => e.group === "program")).toHaveLength(PROGRAM_EVENTS.length);
        expect([...all].sort((a, b) => a.start.localeCompare(b.start))).toEqual(all);
    });

    it("has unique ids and valid ranges", () => {
        expect(new Set(all.map((e) => e.id)).size).toBe(all.length);
        for (const e of all) expect(e.end >= e.start).toBe(true);
    });

    it("marks projected 2027 program dates as expected and links every program to its official page", () => {
        expect(PROGRAM_EVENTS.every((e) => e.url?.startsWith("https://"))).toBe(true);
        const projected = PROGRAM_EVENTS.filter((e) => !e.confirmed);
        expect(projected.length).toBeGreaterThan(10);
        expect(projected.every((e) => e.start >= "2027-01-01")).toBe(true);
        expect(all.filter((e) => e.id.startsWith("club-")).every((e) => e.confirmed)).toBe(true);
    });

    it("finds multi-day events on every day of their range", () => {
        const range = [ev({ id: "a", start: "2027-03-16", end: "2027-03-31" })];
        expect(eventsOnDay(range, "2027-03-16")).toHaveLength(1);
        expect(eventsOnDay(range, "2027-03-31")).toHaveLength(1);
        expect(eventsOnDay(range, "2027-04-01")).toHaveLength(0);
    });

    it("keeps an event in 'upcoming' until its last day has passed", () => {
        const list = [ev({ id: "past", end: "2027-03-01", start: "2027-03-01" }), ev({ id: "running", start: "2027-03-01", end: "2027-03-20" })];
        expect(upcoming(list, "2027-03-10", 5).map((e) => e.id)).toEqual(["running"]);
        expect(upcoming(list, "2027-03-10", 0)).toEqual([]);
    });
});

describe("toIcs", () => {
    const now = new Date("2026-12-07T08:00:00Z");

    it("uses CRLF line endings and a well-formed envelope", () => {
        const out = toIcs([ev({})], now);
        expect(out.startsWith("BEGIN:VCALENDAR\r\n")).toBe(true);
        expect(out.endsWith("END:VCALENDAR\r\n")).toBe(true);
        expect(out.replace(/\r\n/g, "").includes("\n")).toBe(false);
    });

    it("writes timed events in IST and all-day events with an exclusive end date", () => {
        const timed = toIcs([ev({ time: { start: "18:00", end: "20:00" } })], now);
        expect(timed).toContain("DTSTART;TZID=Asia/Kolkata:20270310T180000");
        const allDay = toIcs([ev({ start: "2027-03-16", end: "2027-03-31" })], now);
        expect(allDay).toContain("DTSTART;VALUE=DATE:20270316");
        expect(allDay).toContain("DTEND;VALUE=DATE:20270401");
    });

    it("labels projected dates as expected and tentative", () => {
        const out = toIcs([ev({ confirmed: false, title: "GSoC: apply" })], now);
        expect(out).toContain("SUMMARY:(Expected) GSoC: apply");
        expect(out).toContain("STATUS:TENTATIVE");
        expect(toIcs([ev({})], now)).toContain("STATUS:CONFIRMED");
    });

    it("escapes commas, semicolons and newlines in text", () => {
        const out = toIcs([ev({ description: "a, b; c\nd" })], now);
        expect(out).toContain("a\\, b\; c\\nd");
    });

    it("folds long lines to 75 octets without breaking multi-byte characters", () => {
        const long = "x".repeat(200) + "é".repeat(50);
        const folded = fold(`DESCRIPTION:${long}`);
        for (const line of folded.split("\r\n")) expect(Buffer.byteLength(line)).toBeLessThanOrEqual(75);
        expect(folded.replace(/\r\n /g, "")).toBe(`DESCRIPTION:${long}`);
    });

    it("exports the real calendar with a unique UID per event", () => {
        const events = buildCalendarEvents();
        const out = toIcs(events, now);
        expect((out.match(/BEGIN:VEVENT/g) ?? []).length).toBe(events.length);
        const uids = out.match(/^UID:.+$/gm) ?? [];
        expect(new Set(uids).size).toBe(events.length);
    });
});

describe("charter plan", () => {
    const plan = buildPlanEvents();
    it("has the December meeting and all-nighter from the charter", () => {
        expect(plan.find((e) => e.id === "plan-2026-12-02-planning")?.start).toBe("2026-12-02");
        const night = plan.find((e) => e.id === "plan-2026-12-04-allnighter");
        expect([night?.start, night?.end]).toEqual(["2026-12-04", "2026-12-05"]);
    });
    it("puts peer learning on Tuesdays and reviews on Fridays at 6:00-7:30 PM", () => {
        const dow = (ymd: string) => new Date(`${ymd}T00:00:00Z`).getUTCDay();
        for (const e of plan.filter((x) => x.id.endsWith("-tue"))) expect(dow(e.start)).toBe(2);
        for (const e of plan.filter((x) => x.id.endsWith("-fri"))) expect(dow(e.start)).toBe(5);
        expect(plan.find((e) => e.id === "plan-w1-tue")?.time).toEqual({ start: "18:00", end: "19:30" });
    });
    it("only treats December dates as firm", () => {
        const sittings = plan.filter((e) => /-(tue|fri)$/.test(e.id));
        expect(sittings.every((e) => e.confirmed === (e.start <= "2026-12-31"))).toBe(true);
    });
    it("covers 16 learning weeks and 6 second-semester blocks", () => {
        expect(plan.filter((e) => e.id.endsWith("-tue"))).toHaveLength(16);
        expect(plan.filter((e) => e.category === "roadmap")).toHaveLength(6);
    });
});
