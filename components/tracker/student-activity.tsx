"use client";

import { useMemo, useState } from "react";
import { Bar, CartesianGrid, Cell, ComposedChart, Legend, Line, Pie, PieChart, PolarAngleAxis, RadialBar, RadialBarChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { ArrowDownRight, ArrowRight, ArrowUpRight, CircleHelp, ExternalLink, Flame } from "lucide-react";
import { formatDate } from "@/lib/tracker/format";
import {
    consistencyScore, countKinds, DIRECTION_LABELS, firstEventDate, inRange, KIND_LABELS, previousRange, progressDirection, RANGE_LABELS, resolveRange,
    weekStreaks, weeklyBuckets, type ActivityEvent, type ActivityKind, type Direction, type RangeKey,
} from "@/lib/tracker/metrics";

interface Props {
    events: ActivityEvent[];
    /** The day the numbers were last true; every range ends here, not on today's date. */
    asOf: string;
    /** Days a mentor excused (leave, research...); weeks fully covered leave the consistency maths. */
    excused?: string[];
    /** PR counts by kind of repository, for the "where the work went" donut. */
    repoMix?: { name: string; value: number }[];
    /** Period shown first. "All time" so every student opens on a graph of their whole history. */
    initialRange?: RangeKey;
}

const COLOURS: Record<ActivityKind, string> = { pr_opened: "#38bdf8", pr_merged: "#4ade80", pr_closed: "#a3a3a3", appreciation: "#f472b6", task_completed: "#a78bfa", weekly_review: "#fbbf24", mentor_note: "#fb923c" };
const SERIES: { kind: ActivityKind; label: string }[] = [
    { kind: "pr_opened", label: "Opened" },
    { kind: "pr_merged", label: "Merged" },
    { kind: "pr_closed", label: "Closed" },
    { kind: "appreciation", label: "Appreciation" },
    { kind: "task_completed", label: "Tasks done" },
    { kind: "weekly_review", label: "Reviews" },
];
const REPO_COLOURS = ["#4ade80", "#38bdf8", "#a3a3a3", "#facc15"];
const TOOLTIP = { background: "#0a0a0a", border: "1px solid #262626", borderRadius: 8 } as const;
const EMPTY = "Not enough activity data yet.";

const DIRECTION_STYLE: Record<Direction, { tone: string; icon: React.ReactNode }> = {
    improving: { tone: "text-green-300 border-green-500/30 bg-green-500/10", icon: <ArrowUpRight size={22} aria-hidden /> },
    stable: { tone: "text-sky-300 border-sky-500/30 bg-sky-500/10", icon: <ArrowRight size={22} aria-hidden /> },
    declining: { tone: "text-yellow-300 border-yellow-500/30 bg-yellow-500/10", icon: <ArrowDownRight size={22} aria-hidden /> },
    insufficient: { tone: "text-neutral-300 border-neutral-500/30 bg-neutral-500/10", icon: <CircleHelp size={22} aria-hidden /> },
};

const shortDay = (iso: string) => formatDate(iso).replace(/ \d{4}$/, "");

/** Words and colour for a 0-100 score. The words carry the meaning; colour is a bonus. */
function scoreBand(score: number): { label: string; colour: string } {
    if (score >= 70) return { label: "Steady", colour: "#4ade80" };
    if (score >= 40) return { label: "Some gaps", colour: "#facc15" };
    return { label: "Quiet lately", colour: "#fb923c" };
}

function Tile({ label, value, hint, colour }: { label: string; value: string | number; hint?: string; colour?: string }) {
    return (
        <div className="glass rounded-xl p-3" title={hint}>
            <div className="text-xl font-black font-mono tabular-nums" style={colour ? { color: colour } : undefined}>{value}</div>
            <div className="text-[11px] uppercase tracking-wider text-neutral-400">{label}</div>
        </div>
    );
}

export function StudentActivity({ events, asOf, excused = [], repoMix = [], initialRange = "all" }: Props) {
    const [key, setKey] = useState<RangeKey>(initialRange);
    const [custom, setCustom] = useState({ start: "", end: asOf });
    const [shown, setShown] = useState<Record<ActivityKind, boolean>>({ pr_opened: true, pr_merged: true, pr_closed: false, appreciation: false, task_completed: false, weekly_review: false, mentor_note: false });

    const first = firstEventDate(events);
    const range = resolveRange(key, asOf, custom, first);
    const view = useMemo(() => {
        if (!range) return null;
        const inside = inRange(events, range);
        const buckets = weeklyBuckets(events, range);
        let running = events.filter((e) => e.kind === "pr_merged" && e.date < range.start).length;
        return {
            inside,
            counts: countKinds(inside),
            chart: buckets.map((b) => ({ ...b, label: shortDay(b.from), total: (running += b.pr_merged) })),
            previous: countKinds(inRange(events, previousRange(range))),
            direction: progressDirection(events, range),
            consistency: consistencyScore(events, range, excused),
        };
    }, [events, range, excused]);

    const streaks = useMemo(() => weekStreaks(events, asOf, excused), [events, asOf, excused]);
    const hasData = !!view && view.inside.length > 0;
    const style = view ? DIRECTION_STYLE[view.direction.direction] : null;
    const band = view?.consistency ? scoreBand(view.consistency.score) : null;
    const outcome = view
        ? [
            { name: "Merged", value: view.counts.pr_merged, fill: COLOURS.pr_merged },
            { name: "Closed without merge", value: view.counts.pr_closed, fill: COLOURS.pr_closed },
            { name: "Still open", value: Math.max(0, view.counts.pr_opened - view.counts.pr_merged - view.counts.pr_closed), fill: COLOURS.pr_opened },
        ].filter((d) => d.value > 0)
        : [];
    const mix = repoMix.filter((m) => m.value > 0);

    return (
        <div className="space-y-6">
            <section aria-labelledby="range-heading" className="space-y-3">
                <h2 id="range-heading" className="font-bold">Activity over time</h2>
                <div className="flex flex-wrap items-end gap-3">
                    <label className="text-xs text-neutral-400 block">
                        Period
                        <select value={key} onChange={(e) => setKey(e.target.value as RangeKey)} className="mt-1 block bg-neutral-900 border border-white/10 rounded-lg px-3 py-2 text-sm text-white">
                            {(Object.keys(RANGE_LABELS) as RangeKey[]).map((k) => <option key={k} value={k}>{RANGE_LABELS[k]}</option>)}
                        </select>
                    </label>
                    {key === "custom" && (
                        <>
                            <label className="text-xs text-neutral-400 block">
                                From
                                <input type="date" value={custom.start} max={custom.end || asOf} onChange={(e) => setCustom((c) => ({ ...c, start: e.target.value }))} className="mt-1 block bg-neutral-900 border border-white/10 rounded-lg px-3 py-2 text-sm text-white" />
                            </label>
                            <label className="text-xs text-neutral-400 block">
                                To
                                <input type="date" value={custom.end} min={custom.start || undefined} onChange={(e) => setCustom((c) => ({ ...c, end: e.target.value }))} className="mt-1 block bg-neutral-900 border border-white/10 rounded-lg px-3 py-2 text-sm text-white" />
                            </label>
                        </>
                    )}
                    <p className="text-xs text-neutral-500 pb-2" role="status" aria-live="polite">
                        {range ? `${formatDate(range.start)} to ${formatDate(range.end)}` : "Pick a start date on or before the end date."}
                        {" · "}data as of {formatDate(asOf)}
                    </p>
                </div>
            </section>

            {!view ? (
                <p className="text-sm text-neutral-400 glass rounded-xl p-4">Choose a valid date range to see activity.</p>
            ) : (
                <>
                    <div className="grid md:grid-cols-3 gap-4">
                        <section aria-labelledby="cons-heading" className="glass rounded-2xl p-5">
                            <h3 id="cons-heading" className="text-sm font-bold">Consistency score</h3>
                            {view.consistency && band ? (
                                <>
                                    <div className="relative h-36">
                                        <ResponsiveContainer width="100%" height="100%">
                                            <RadialBarChart innerRadius="72%" outerRadius="100%" data={[{ value: view.consistency.score, fill: band.colour }]} startAngle={90} endAngle={-270}>
                                                <PolarAngleAxis type="number" domain={[0, 100]} tick={false} />
                                                <RadialBar dataKey="value" background={{ fill: "rgba(255,255,255,0.08)" }} cornerRadius={8} />
                                            </RadialBarChart>
                                        </ResponsiveContainer>
                                        <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none">
                                            <span className="text-3xl font-black font-mono tabular-nums">{view.consistency.score}<span className="text-sm text-neutral-500">/100</span></span>
                                            <span className="text-xs font-medium" style={{ color: band.colour }}>{band.label}</span>
                                        </div>
                                    </div>
                                    <details className="text-xs text-neutral-400 mt-2">
                                        <summary className="cursor-pointer text-neutral-300">How is this calculated?</summary>
                                        <p className="mt-2 text-neutral-300">{view.consistency.explanation}</p>
                                        <ul className="mt-2 space-y-1">
                                            {view.consistency.parts.map((p) => (
                                                <li key={p.label}><span className="text-neutral-200">{p.label}</span> {p.points}/{p.max}: {p.detail}</li>
                                            ))}
                                        </ul>
                                    </details>
                                </>
                            ) : (
                                <p className="text-sm text-neutral-400 mt-3">No activity on record to score yet.</p>
                            )}
                        </section>

                        <section aria-labelledby="dir-heading" className="glass rounded-2xl p-5 space-y-3">
                            <h3 id="dir-heading" className="text-sm font-bold">Progress direction</h3>
                            <div className={`inline-flex items-center gap-2 rounded-xl border px-3 py-2 ${style?.tone}`}>
                                {style?.icon}
                                <span className="text-lg font-bold">{DIRECTION_LABELS[view.direction.direction]}</span>
                            </div>
                            <p className="text-sm text-neutral-300">{view.direction.explanation}</p>
                            <p className="text-[11px] text-neutral-500">Points: PR opened 1, merged 2, task done 2, review 1, appreciation 1, compared with the previous equally long period. Several kinds of activity count, never one number alone.</p>
                        </section>

                        <section aria-labelledby="streak-heading" className="glass rounded-2xl p-5 space-y-3">
                            <h3 id="streak-heading" className="text-sm font-bold">Streak</h3>
                            <div className="flex items-center gap-3">
                                <Flame size={28} className={streaks.currentWeeks > 0 ? "text-orange-400" : "text-neutral-600"} aria-hidden />
                                <div>
                                    <div className="text-3xl font-black font-mono tabular-nums">{streaks.currentWeeks}<span className="text-sm text-neutral-500"> weeks</span></div>
                                    <div className="text-xs text-neutral-400">in a row with a PR opened or merged</div>
                                </div>
                            </div>
                            <p className="text-xs text-neutral-400">Longest run on record: <span className="text-neutral-200">{streaks.longestWeeks} week{streaks.longestWeeks === 1 ? "" : "s"}</span>. A week still in progress does not break the streak.</p>
                        </section>
                    </div>

                    <section aria-label="Totals for this period" className="grid grid-cols-3 lg:grid-cols-6 gap-3">
                        <Tile label="PRs opened" value={view.counts.pr_opened} colour={COLOURS.pr_opened} hint={`${view.previous.pr_opened} in the previous period`} />
                        <Tile label="PRs merged" value={view.counts.pr_merged} colour={COLOURS.pr_merged} hint={`${view.previous.pr_merged} in the previous period`} />
                        <Tile label="PRs closed" value={view.counts.pr_closed} colour={COLOURS.pr_closed} hint="Closed without being merged" />
                        <Tile label="Appreciation" value={view.counts.appreciation} colour={COLOURS.appreciation} hint="Maintainer comments and mentor appreciation" />
                        <Tile label="Tasks done" value={view.counts.task_completed} colour={COLOURS.task_completed} hint="Tasks a mentor marked done in this period" />
                        <Tile label="Weekly reviews" value={view.counts.weekly_review} colour={COLOURS.weekly_review} hint="Weekly reviews filed for weeks ending in this period" />
                    </section>
                    <p className="text-xs text-neutral-500 -mt-3">Commits, reviews given and issues are not collected yet, so they are not shown instead of being guessed.</p>

                    <section aria-labelledby="hero-heading" className="glass rounded-2xl p-5">
                        <div className="flex flex-wrap items-start justify-between gap-3 mb-3">
                            <div>
                                <h3 id="hero-heading" className="text-sm font-bold">Pull requests over time</h3>
                                <p className="text-xs text-neutral-400">Bars show each week; the line is merged PRs so far.</p>
                            </div>
                            <fieldset className="flex flex-wrap gap-3">
                                <legend className="sr-only">Show or hide metrics</legend>
                                {SERIES.map((s) => (
                                    <label key={s.kind} className="inline-flex items-center gap-1.5 text-xs text-neutral-300">
                                        <input type="checkbox" checked={shown[s.kind]} onChange={(e) => setShown((v) => ({ ...v, [s.kind]: e.target.checked }))} />
                                        <span className="inline-block w-2 h-2 rounded-full" style={{ background: COLOURS[s.kind] }} aria-hidden />
                                        {s.label}
                                    </label>
                                ))}
                            </fieldset>
                        </div>
                        {!hasData ? <p className="text-sm text-neutral-400">{EMPTY}</p> : (
                            <>
                                <div className="h-72">
                                    <ResponsiveContainer width="100%" height="100%">
                                        <ComposedChart data={view.chart} margin={{ left: -12, right: 8 }}>
                                            <CartesianGrid vertical={false} stroke="rgba(255,255,255,0.06)" />
                                            <XAxis dataKey="label" stroke="#737373" fontSize={11} interval="preserveStartEnd" minTickGap={28} />
                                            <YAxis allowDecimals={false} stroke="#737373" fontSize={11} width={36} />
                                            <Tooltip cursor={{ fill: "rgba(255,255,255,0.04)" }} contentStyle={TOOLTIP} />
                                            <Legend wrapperStyle={{ fontSize: 11 }} />
                                            {SERIES.filter((s) => shown[s.kind]).map((s) => (
                                                <Bar key={s.kind} dataKey={s.kind} name={s.label} fill={COLOURS[s.kind]} radius={[3, 3, 0, 0]} maxBarSize={22} />
                                            ))}
                                            <Line type="linear" dataKey="total" name="Merged so far" stroke="#e5e5e5" strokeWidth={2} dot={false} />
                                        </ComposedChart>
                                    </ResponsiveContainer>
                                </div>
                                <ul className="sr-only">{view.chart.map((b) => <li key={b.week}>Week of {b.label}: {b.pr_opened} opened, {b.pr_merged} merged, {b.total} merged so far</li>)}</ul>
                            </>
                        )}
                    </section>

                    <div className="grid md:grid-cols-2 gap-4">
                        <section aria-labelledby="outcome-heading" className="glass rounded-2xl p-5">
                            <h3 id="outcome-heading" className="text-sm font-bold mb-3">Pull request outcomes</h3>
                            {outcome.length === 0 ? <p className="text-sm text-neutral-400">{EMPTY}</p> : (
                                <>
                                    <div className="h-48">
                                        <ResponsiveContainer width="100%" height="100%">
                                            <PieChart>
                                                <Pie data={outcome} dataKey="value" nameKey="name" innerRadius={45} outerRadius={75} paddingAngle={2}>
                                                    {outcome.map((d) => <Cell key={d.name} fill={d.fill} />)}
                                                </Pie>
                                                <Tooltip contentStyle={TOOLTIP} />
                                                <Legend wrapperStyle={{ fontSize: 11 }} />
                                            </PieChart>
                                        </ResponsiveContainer>
                                    </div>
                                    <ul className="sr-only">{outcome.map((d) => <li key={d.name}>{d.name}: {d.value}</li>)}</ul>
                                </>
                            )}
                        </section>

                        <section aria-labelledby="mix-heading" className="glass rounded-2xl p-5">
                            <h3 id="mix-heading" className="text-sm font-bold mb-3">Where the work went</h3>
                            {mix.length === 0 ? <p className="text-sm text-neutral-400">{EMPTY}</p> : (
                                <>
                                    <div className="h-48">
                                        <ResponsiveContainer width="100%" height="100%">
                                            <PieChart>
                                                <Pie data={mix} dataKey="value" nameKey="name" innerRadius={45} outerRadius={75} paddingAngle={2}>
                                                    {mix.map((d, i) => <Cell key={d.name} fill={REPO_COLOURS[i % REPO_COLOURS.length]} />)}
                                                </Pie>
                                                <Tooltip contentStyle={TOOLTIP} />
                                                <Legend wrapperStyle={{ fontSize: 11 }} />
                                            </PieChart>
                                        </ResponsiveContainer>
                                    </div>
                                    <ul className="sr-only">{mix.map((d) => <li key={d.name}>{d.name}: {d.value} PRs</li>)}</ul>
                                </>
                            )}
                        </section>
                    </div>

                    <section aria-labelledby="timeline-heading">
                        <details open={view.inside.length > 0 && view.inside.length <= 8} className="space-y-3">
                            <summary id="timeline-heading" className="font-bold cursor-pointer">Timeline ({view.inside.length})</summary>
                            {view.inside.length === 0 ? (
                                <p className="text-sm text-neutral-400 mt-3">Nothing recorded in this period.</p>
                            ) : (
                                <ol className="space-y-2 mt-3">
                                    {view.inside.map((e) => (
                                        <li key={`${e.kind}|${e.url}|${e.date}`} className="glass rounded-xl p-3 text-sm flex flex-wrap items-start gap-3">
                                            <span className="text-xs text-neutral-500 w-24 shrink-0 pt-0.5">{formatDate(e.date)}</span>
                                            <span className="text-[11px] font-medium px-2 py-0.5 rounded-full border border-white/10 whitespace-nowrap" style={{ color: COLOURS[e.kind] }}>{KIND_LABELS[e.kind]}</span>
                                            <span className="flex-1 min-w-48 text-neutral-200">
                                                {e.url ? (
                                                    <a href={e.url} target="_blank" rel="noopener noreferrer" className="hover:text-cyan-300 inline-flex items-center gap-1">{e.title}<ExternalLink size={11} aria-hidden /></a>
                                                ) : e.title}
                                                <span className="block text-xs text-neutral-500">{e.detail}</span>
                                            </span>
                                        </li>
                                    ))}
                                </ol>
                            )}
                        </details>
                    </section>
                </>
            )}
        </div>
    );
}
