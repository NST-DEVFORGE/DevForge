import { addDays } from "./build";
import { CATEGORY_LABELS, type CalendarEvent } from "./types";

/**
 * Builds an iCalendar (.ics) file Google, Apple and Outlook calendars accept.
 * Club sessions carry an IST time; program windows are all-day. Dates that are
 * only projected are titled "(Expected)" and marked TENTATIVE, so nobody plans
 * around a date the program has not announced.
 */

const escapeText = (s: string) => s.replace(/\\/g, "\\\\").replace(/;/g, "\;").replace(/,/g, "\\,").replace(/\r?\n/g, "\\n");

/** Folds a content line to 75 octets with CRLF + space, never splitting a multi-byte character. */
export function fold(line: string): string {
    if (Buffer.byteLength(line) <= 75) return line;
    const parts: string[] = [];
    let current = "";
    let limit = 75;
    for (const ch of line) {
        if (Buffer.byteLength(current + ch) > limit) {
            parts.push(current);
            current = "";
            limit = 74; // continuation lines start with a space
        }
        current += ch;
    }
    parts.push(current);
    return parts.join("\r\n ");
}

const compact = (ymd: string) => ymd.replace(/-/g, "");
const stamp = (d: Date) => d.toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, "");

const VTIMEZONE = [
    "BEGIN:VTIMEZONE",
    "TZID:Asia/Kolkata",
    "BEGIN:STANDARD",
    "DTSTART:19700101T000000",
    "TZOFFSETFROM:+0530",
    "TZOFFSETTO:+0530",
    "TZNAME:IST",
    "END:STANDARD",
    "END:VTIMEZONE",
];

function vevent(e: CalendarEvent, now: Date): string[] {
    const lines = ["BEGIN:VEVENT", `UID:${e.id}@devforge.club`, `DTSTAMP:${stamp(now)}`];

    if (e.time) {
        const day = compact(e.start);
        lines.push(`DTSTART;TZID=Asia/Kolkata:${day}T${e.time.start.replace(":", "")}00`);
        lines.push(`DTEND;TZID=Asia/Kolkata:${day}T${e.time.end.replace(":", "")}00`);
    } else {
        // All-day events end on the day AFTER their last day.
        lines.push(`DTSTART;VALUE=DATE:${compact(e.start)}`);
        lines.push(`DTEND;VALUE=DATE:${compact(addDays(e.end, 1))}`);
    }

    const title = e.confirmed ? e.title : `(Expected) ${e.title}`;
    const body = [e.description, `Category: ${CATEGORY_LABELS[e.category]}`, e.poc ? `Lead: ${e.poc}` : "", e.url ? `More: ${e.url}` : ""]
        .filter(Boolean)
        .join("\n");

    lines.push(`SUMMARY:${escapeText(title)}`, `DESCRIPTION:${escapeText(body)}`);
    if (e.location) lines.push(`LOCATION:${escapeText(e.location)}`);
    if (e.url) lines.push(`URL:${e.url}`);
    lines.push(`CATEGORIES:${escapeText(CATEGORY_LABELS[e.category])}`);
    lines.push(`STATUS:${e.confirmed ? "CONFIRMED" : "TENTATIVE"}`, "END:VEVENT");
    return lines;
}

export function toIcs(events: CalendarEvent[], now: Date = new Date()): string {
    const lines = [
        "BEGIN:VCALENDAR",
        "VERSION:2.0",
        "PRODID:-//DevForge//Calendar//EN",
        "CALSCALE:GREGORIAN",
        "METHOD:PUBLISH",
        "X-WR-CALNAME:DevForge Calendar",
        "X-WR-TIMEZONE:Asia/Kolkata",
        ...VTIMEZONE,
        ...events.flatMap((e) => vevent(e, now)),
        "END:VCALENDAR",
    ];
    return lines.map(fold).join("\r\n") + "\r\n";
}
