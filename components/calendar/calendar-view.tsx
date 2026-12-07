"use client";

import { useMemo, useState } from "react";
import { CalendarPlus, ChevronLeft, ChevronRight, ExternalLink, MapPin, Clock, X } from "lucide-react";
import { eventsOnDay, monthGrid, upcoming } from "@/lib/calendar/build";
import { CATEGORY_LABELS, type CalendarEvent, type EventCategory } from "@/lib/calendar/types";

const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
const WEEKDAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

/** Colour is decoration only: every chip also carries the category in words. */
const TONE: Record<EventCategory, string> = {
    orientation: "bg-violet-500/20 text-violet-200 border-violet-400/30",
    session: "bg-cyan-500/15 text-cyan-200 border-cyan-400/30",
    masterclass: "bg-blue-500/20 text-blue-200 border-blue-400/30",
    hackathon: "bg-pink-500/20 text-pink-200 border-pink-400/30",
    "big-event": "bg-amber-500/20 text-amber-200 border-amber-400/30",
    gsoc: "bg-green-500/20 text-green-200 border-green-400/30",
    ssoc: "bg-emerald-500/20 text-emerald-200 border-emerald-400/30",
    gssoc: "bg-teal-500/20 text-teal-200 border-teal-400/30",
    esoc: "bg-sky-500/20 text-sky-200 border-sky-400/30",
    outreachy: "bg-rose-500/20 text-rose-200 border-rose-400/30",
    lfx: "bg-indigo-500/20 text-indigo-200 border-indigo-400/30",
    sob: "bg-orange-500/20 text-orange-200 border-orange-400/30",
    hacktoberfest: "bg-fuchsia-500/20 text-fuchsia-200 border-fuchsia-400/30",
    roadmap: "bg-slate-500/20 text-slate-200 border-slate-400/30",
};

type Filter = "all" | "club" | "program" | EventCategory;

const FILTERS: { key: Filter; label: string }[] = [
    { key: "all", label: "Everything" },
    { key: "club", label: "Club events" },
    { key: "program", label: "Open-source programs" },
    { key: "gsoc", label: "GSoC" },
    { key: "ssoc", label: "SSoC" },
    { key: "gssoc", label: "GSSoC" },
    { key: "esoc", label: "ESoC" },
    { key: "outreachy", label: "Outreachy" },
    { key: "lfx", label: "LFX" },
    { key: "sob", label: "Summer of Bitcoin" },
    { key: "hacktoberfest", label: "Hacktoberfest" },
];

function matches(e: CalendarEvent, f: Filter): boolean {
    if (f === "all") return true;
    if (f === "club" || f === "program") return e.group === f;
    return e.category === f;
}

function longDate(ymd: string): string {
    return new Date(`${ymd}T00:00:00Z`).toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });
}

function when(e: CalendarEvent): string {
    const range = e.start === e.end ? longDate(e.start) : `${longDate(e.start)} – ${longDate(e.end)}`;
    return e.time ? `${range}, ${e.time.start}–${e.time.end} IST` : range;
}

function Chip({ e }: { e: CalendarEvent }) {
    return (
        <span className={`inline-flex items-center gap-1 text-[10px] leading-tight px-1.5 py-0.5 rounded border ${TONE[e.category]} ${e.confirmed ? "" : "border-dashed"}`}>
            <span className="truncate">{CATEGORY_LABELS[e.category]}</span>
            {!e.confirmed && <span className="font-semibold">· expected</span>}
        </span>
    );
}

export function CalendarView({ events, today }: { events: CalendarEvent[]; today: string }) {
    const [filter, setFilter] = useState<Filter>("all");
    const [year, setYear] = useState(Number(today.slice(0, 4)));
    const [month, setMonth] = useState(Number(today.slice(5, 7)) - 1);
    const [selected, setSelected] = useState<CalendarEvent | null>(null);

    const visible = useMemo(() => events.filter((e) => matches(e, filter)), [events, filter]);
    const weeks = useMemo(() => monthGrid(year, month), [year, month]);
    const next = useMemo(() => upcoming(visible, today, 10), [visible, today]);

    function shift(delta: number) {
        const d = new Date(Date.UTC(year, month + delta, 1));
        setYear(d.getUTCFullYear());
        setMonth(d.getUTCMonth());
    }

    return (
        <div className="space-y-8">
            <div className="flex flex-wrap items-center gap-2" role="group" aria-label="Filter the calendar">
                {FILTERS.map((f) => (
                    <button
                        key={f.key}
                        type="button"
                        aria-pressed={filter === f.key}
                        onClick={() => setFilter(f.key)}
                        className={`text-xs px-3 py-1.5 rounded-full border transition-colors ${
                            filter === f.key ? "bg-cyan-400/20 border-cyan-400/50 text-cyan-200" : "border-white/10 text-neutral-400 hover:text-white hover:border-white/30"
                        }`}
                    >
                        {f.label}
                    </button>
                ))}
            </div>

            <section aria-label="Month view" className="glass rounded-2xl p-4 sm:p-6">
                <div className="flex items-center justify-between mb-4">
                    <button type="button" onClick={() => shift(-1)} aria-label="Previous month" className="p-2 rounded-lg border border-white/10 hover:bg-white/5">
                        <ChevronLeft size={16} />
                    </button>
                    <h2 className="text-lg font-bold" aria-live="polite">{MONTHS[month]} {year}</h2>
                    <button type="button" onClick={() => shift(1)} aria-label="Next month" className="p-2 rounded-lg border border-white/10 hover:bg-white/5">
                        <ChevronRight size={16} />
                    </button>
                </div>

                <div className="grid grid-cols-7 gap-1 text-center text-[11px] uppercase tracking-wider text-neutral-500 mb-1">
                    {WEEKDAYS.map((d) => <div key={d}>{d}</div>)}
                </div>

                <div className="grid grid-cols-7 gap-1">
                    {weeks.flat().map((ymd, i) => {
                        if (!ymd) return <div key={`blank-${i}`} className="min-h-14 sm:min-h-24" />;
                        const day = eventsOnDay(visible, ymd);
                        const isToday = ymd === today;
                        return (
                            <div
                                key={ymd}
                                className={`min-h-14 sm:min-h-24 rounded-lg border p-1 flex flex-col gap-1 ${isToday ? "border-cyan-400/60 bg-cyan-400/5" : "border-white/5"}`}
                            >
                                <span className={`text-xs ${isToday ? "text-cyan-300 font-bold" : "text-neutral-400"}`} aria-label={`${longDate(ymd)}${isToday ? ", today" : ""}`}>
                                    {Number(ymd.slice(8))}
                                </span>
                                {day.slice(0, 2).map((e) => (
                                    <button
                                        key={e.id}
                                        type="button"
                                        onClick={() => setSelected(e)}
                                        title={e.title}
                                        className="text-left focus:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400 rounded"
                                    >
                                        <span className="sm:hidden block w-2 h-2 rounded-full bg-cyan-300/70" aria-hidden />
                                        <span className="sr-only sm:not-sr-only block"><Chip e={e} /></span>
                                    </button>
                                ))}
                                {day.length > 2 && <span className="text-[10px] text-neutral-500">+{day.length - 2} more</span>}
                            </div>
                        );
                    })}
                </div>
                <p className="text-xs text-neutral-500 mt-3">Dashed labels marked “expected” are projected from last year and not yet announced.</p>
            </section>

            {selected && (
                <section aria-label="Event details" className="glass rounded-2xl p-5 relative">
                    <button type="button" onClick={() => setSelected(null)} aria-label="Close details" className="absolute top-3 right-3 p-1 text-neutral-400 hover:text-white">
                        <X size={16} />
                    </button>
                    <Chip e={selected} />
                    <h3 className="text-xl font-bold mt-2">{selected.title}</h3>
                    <p className="text-sm text-neutral-300 mt-1 flex items-center gap-2"><Clock size={14} aria-hidden /> {when(selected)}</p>
                    {selected.location && <p className="text-sm text-neutral-300 flex items-center gap-2"><MapPin size={14} aria-hidden /> {selected.location}</p>}
                    <p className="text-sm text-neutral-400 mt-3">{selected.description}</p>
                    {!selected.confirmed && <p className="text-sm text-yellow-300 mt-2">Not confirmed: this date is projected from last year’s edition.</p>}
                    {selected.poc && <p className="text-xs text-neutral-500 mt-2">Lead: {selected.poc}</p>}
                    {selected.url && (
                        <a href={selected.url} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 text-sm text-cyan-300 hover:underline mt-3">
                            Official page <ExternalLink size={12} aria-hidden />
                        </a>
                    )}
                </section>
            )}

            <section aria-labelledby="coming-up">
                <h2 id="coming-up" className="text-lg font-bold mb-3">Coming up</h2>
                {next.length === 0 ? (
                    <p className="text-sm text-neutral-400">Nothing scheduled for this filter.</p>
                ) : (
                    <ul className="space-y-2">
                        {next.map((e) => (
                            <li key={e.id}>
                                <button type="button" onClick={() => { setSelected(e); setYear(Number(e.start.slice(0, 4))); setMonth(Number(e.start.slice(5, 7)) - 1); }} className="w-full text-left glass glass-hover rounded-xl p-3 flex flex-wrap items-center gap-3">
                                    <Chip e={e} />
                                    <span className="flex-1 min-w-48 text-sm text-white">{e.title}</span>
                                    <span className="text-xs text-neutral-400">{when(e)}</span>
                                </button>
                            </li>
                        ))}
                    </ul>
                )}
            </section>

            <a href="/calendar.ics" className="inline-flex items-center gap-2 text-sm px-4 py-2 rounded-lg border border-cyan-400/30 text-cyan-300 hover:bg-cyan-400/10">
                <CalendarPlus size={16} aria-hidden /> Add to Google, Apple or Outlook calendar (.ics)
            </a>
        </div>
    );
}
