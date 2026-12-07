import { scheduledEvents, type ScheduledEvent } from "@/lib/events-schedule";
import { buildPlanEvents } from "./plan";
import { PROGRAM_EVENTS } from "./programs";
import type { CalendarEvent, EventCategory } from "./types";

/** "2026-07-20" + 3 → "2026-07-23". UTC arithmetic, so no timezone or DST can shift it. */
export function addDays(ymd: string, days: number): string {
    const d = new Date(`${ymd}T00:00:00Z`);
    d.setUTCDate(d.getUTCDate() + days);
    return d.toISOString().slice(0, 10);
}

/** Today in India, as yyyy-mm-dd, whatever timezone the server runs in. */
export function todayInIndia(now: Date = new Date()): string {
    return new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata", year: "numeric", month: "2-digit", day: "2-digit" }).format(now);
}

/** "6:00 PM - 8:00 PM IST" → { start: "18:00", end: "20:00" }; null if it does not parse. */
export function parseTimeRange(text: string): { start: string; end: string } | null {
    const m = /(\d{1,2}):(\d{2})\s*(AM|PM)\s*-\s*(\d{1,2}):(\d{2})\s*(AM|PM)/i.exec(text);
    if (!m) return null;
    const to24 = (h: string, min: string, ap: string) => {
        let hour = Number(h) % 12;
        if (ap.toUpperCase() === "PM") hour += 12;
        return `${String(hour).padStart(2, "0")}:${min}`;
    };
    return { start: to24(m[1], m[2], m[3]), end: to24(m[4], m[5], m[6]) };
}

const CLUB_CATEGORY: Record<string, EventCategory> = {
    Orientation: "orientation",
    "Weekly Session": "session",
    Masterclass: "masterclass",
    Hackathon: "hackathon",
    "Big Event": "big-event",
};

/** The Date objects in events-schedule are built from local year/month/day, so read them back the same way. */
function localYmd(d: Date): string {
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

export function clubEvent(e: ScheduledEvent): CalendarEvent {
    const day = localYmd(e.date);
    return {
        id: `club-${e.id}`,
        title: e.title,
        category: CLUB_CATEGORY[e.category] ?? "session",
        group: "club",
        start: day,
        end: day,
        time: parseTimeRange(e.time) ?? undefined,
        location: e.location,
        description: e.description,
        confirmed: true,
        poc: e.poc,
    };
}

/** Everything on the calendar, earliest first. Ties keep club events ahead of programs. */
export function buildCalendarEvents(): CalendarEvent[] {
    const all = [...scheduledEvents.map(clubEvent), ...buildPlanEvents(), ...PROGRAM_EVENTS];
    return all.sort((a, b) => a.start.localeCompare(b.start) || (a.group === b.group ? 0 : a.group === "club" ? -1 : 1));
}

export function eventsOnDay(events: CalendarEvent[], ymd: string): CalendarEvent[] {
    return events.filter((e) => e.start <= ymd && ymd <= e.end);
}

/** Events still happening on or after `today`, soonest first. */
export function upcoming(events: CalendarEvent[], today: string, limit: number): CalendarEvent[] {
    return events.filter((e) => e.end >= today).slice(0, limit);
}

/** Weeks (Sunday first) for a month; days outside the month are null. `month` is 0-11. */
export function monthGrid(year: number, month: number): (string | null)[][] {
    const first = new Date(Date.UTC(year, month, 1));
    const daysInMonth = new Date(Date.UTC(year, month + 1, 0)).getUTCDate();
    const cells: (string | null)[] = Array(first.getUTCDay()).fill(null);
    for (let day = 1; day <= daysInMonth; day++) {
        cells.push(`${year}-${String(month + 1).padStart(2, "0")}-${String(day).padStart(2, "0")}`);
    }
    while (cells.length % 7 !== 0) cells.push(null);
    const weeks: (string | null)[][] = [];
    for (let i = 0; i < cells.length; i += 7) weeks.push(cells.slice(i, i + 7));
    return weeks;
}
