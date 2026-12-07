/**
 * One thing on the DevForge calendar: a club session or an open-source program
 * milestone. Dates are plain "yyyy-mm-dd" strings, never Date objects, so the
 * server, the browser and the .ics file all agree on which day it is.
 */

export type EventCategory =
    | "orientation"
    | "session"
    | "masterclass"
    | "hackathon"
    | "big-event"
    | "gsoc"
    | "ssoc"
    | "gssoc"
    | "esoc"
    | "outreachy"
    | "lfx"
    | "sob"
    | "hacktoberfest"
    | "roadmap";

export type EventGroup = "club" | "program";

export interface CalendarEvent {
    id: string;
    title: string;
    category: EventCategory;
    group: EventGroup;
    /** First day, yyyy-mm-dd. */
    start: string;
    /** Last day, inclusive. Equals `start` for a one-day event. */
    end: string;
    /** 24-hour clock in IST. Absent for all-day events (program windows). */
    time?: { start: string; end: string };
    location?: string;
    description: string;
    /**
     * `false` for dates projected from last year's edition. They are shown and
     * exported as "Expected" until the program publishes its own.
     */
    confirmed: boolean;
    /** Where to check the real dates. */
    url?: string;
    poc?: string;
}

export const CATEGORY_LABELS: Record<EventCategory, string> = {
    orientation: "Orientation",
    session: "Weekly session",
    masterclass: "Masterclass",
    hackathon: "Hackathon",
    "big-event": "Big event",
    gsoc: "GSoC",
    ssoc: "SSoC",
    gssoc: "GSSoC",
    esoc: "ESoC",
    outreachy: "Outreachy",
    lfx: "LFX Mentorship",
    sob: "Summer of Bitcoin",
    hacktoberfest: "Hacktoberfest",
    roadmap: "Roadmap",
};
