"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { Bar, BarChart, CartesianGrid, Cell, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { Search, X, Heart, Lightbulb } from "lucide-react";
import { Avatar } from "@/components/ui/avatar";
import { StatusBadge } from "@/components/tracker/status-badge";
import { formatDate } from "@/lib/tracker/format";
import { averageConsistency, filterRows, NO_FILTERS, sortRows, type Filters, type SortKey, type TrackerRow } from "@/lib/tracker/rows";
import type { CohortSummary } from "@/lib/tracker/summary";
import { INSIGHT_TITLES, groupInsights, type Insight } from "@/lib/tracker/insights";
import { DIRECTION_LABELS, type Direction } from "@/lib/tracker/metrics";
import { ArrowDownRight, ArrowRight, ArrowUpRight, CircleHelp } from "lucide-react";
import { ENGAGEMENT_HINTS, ENGAGEMENT_LABELS, ENGAGEMENT_ORDER, summarizeEngagement, type Engagement } from "@/lib/tracker/engagement";
import { STATUS_LABELS, type Grade, type StatusKey } from "@/lib/tracker/types";

export interface FeedItem {
    github: string;
    name: string;
    reviewer: string;
    comment: string;
    date: string | null;
    repo: string;
    url: string;
}

interface Props {
    rows: TrackerRow[];
    summary: CohortSummary;
    feed: FeedItem[];
    insights: Insight[];
    snapshotDate: string;
    /** Where student pages live. */
    basePath?: string;
}

const PAGE_SIZE = 25;
const STATUS_COLOURS: Record<StatusKey, string> = {
    merged: "#4ade80", stuck: "#f87171", inactive: "#ef4444", "changes-requested": "#facc15",
    "follow-up": "#fde047", "waiting-on-maintainer": "#38bdf8", "closed-without-merge": "#a3a3a3", "no-pr-data": "#737373",
};

interface CardDef {
    label: string;
    value: string | number;
    hint: string;
    /** Present only when the card has a matching table filter; the rest are plain tiles. */
    apply?: Partial<Filters>;
}

export function TrackerDashboard({ rows, summary, feed, insights, snapshotDate, basePath = "/admin/tracker" }: Props) {
    const [filters, setFilters] = useState<Filters>(NO_FILTERS);
    const [sortKey, setSortKey] = useState<SortKey>("waiting");
    const [dir, setDir] = useState<"asc" | "desc">("desc");
    const [page, setPage] = useState(0);

    const set = (patch: Partial<Filters>) => {
        setFilters((f) => ({ ...f, ...patch }));
        setPage(0);
    };

    const avg = averageConsistency(rows);
    const cards: CardDef[] = [
        { label: "Students", value: summary.students, hint: "Everyone in the first-year cohort", apply: NO_FILTERS },
        { label: "Opened a PR", value: summary.withPR, hint: "At least one public pull request" },
        { label: "Merged a PR", value: summary.withMerge, hint: `${summary.withCredibleMerge} merged into a credible repo`, apply: { status: "merged" } },
        { label: "Active this week", value: summary.activeThisWeek, hint: `Opened a PR in the 7 days before ${formatDate(snapshotDate)}` },
        { label: "Quiet this week", value: summary.inactiveThisWeek, hint: "May be working privately; not a judgement", apply: { status: "inactive" } },
        { label: "Total PRs", value: summary.totalPRs, hint: `${summary.mergedPRs} merged · ${summary.openPRs} open · ${summary.closedPRs} closed` },
        { label: "Projects", value: summary.projects, hint: "Distinct repositories worked in" },
        { label: "Appreciation", value: summary.appreciation, hint: "Maintainer comments with praise" },
        { label: "Avg consistency", value: avg === null ? "—" : `${avg}/100`, hint: "Mean 0-100 score over the last month; hover a student's score on their page for the breakdown" },
        { label: "Need mentor attention", value: summary.needAttention, hint: "Stuck, inactive, changes requested or follow-up", apply: { attentionOnly: true } },
    ];

    const visible = useMemo(() => sortRows(filterRows(rows, filters), sortKey, dir), [rows, filters, sortKey, dir]);

    const pages = Math.max(1, Math.ceil(visible.length / PAGE_SIZE));
    const shown = visible.slice(page * PAGE_SIZE, (page + 1) * PAGE_SIZE);
    const dirty = filters.query !== "" || filters.status !== "all" || filters.grade !== "all" || filters.attentionOnly || filters.direction !== "all" || filters.engagement !== "all";

    const chart = (Object.keys(STATUS_LABELS) as StatusKey[]).map((k) => ({ key: k, label: STATUS_LABELS[k], count: summary.byStatus[k] }));
    const attentionList = rows.filter((r) => r.attention).sort((a, b) => (b.waitingDays ?? 0) - (a.waitingDays ?? 0)).slice(0, 8);

    function sortBy(key: SortKey) {
        if (key === sortKey) setDir((d) => (d === "asc" ? "desc" : "asc"));
        else {
            setSortKey(key);
            setDir(key === "name" ? "asc" : "desc");
        }
    }
    const ariaSort = (key: SortKey) => (key === sortKey ? (dir === "asc" ? "ascending" : "descending") : "none");

    return (
        <div className="space-y-10">
            <EngagementPanel rows={rows} active={filters.engagement} onPick={(e) => set({ ...NO_FILTERS, engagement: e })} />

            <section aria-label="Summary" className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-5 gap-3">
                {cards.map((card) => {
                    const body = (
                        <>
                            <div className="text-2xl font-black font-mono tabular-nums text-white">{card.value}</div>
                            <div className="text-xs uppercase tracking-wider text-neutral-400 mt-1">{card.label}</div>
                            <div className="text-[11px] text-neutral-500 mt-1 line-clamp-2">{card.hint}</div>
                        </>
                    );
                    const { apply } = card;
                    return apply ? (
                        <button
                            key={card.label}
                            type="button"
                            onClick={() => set({ ...NO_FILTERS, ...apply })}
                            title={`${card.hint}. Click to filter the table.`}
                            className="text-left glass glass-hover rounded-2xl p-4 focus:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400"
                        >
                            {body}
                        </button>
                    ) : (
                        <div key={card.label} title={card.hint} className="glass rounded-2xl p-4">{body}</div>
                    );
                })}
            </section>

            <div className="grid lg:grid-cols-2 gap-6">
                <section aria-labelledby="status-chart" className="glass rounded-2xl p-5">
                    <h2 id="status-chart" className="text-sm font-bold text-white mb-1">Where students are</h2>
                    <p className="text-xs text-neutral-500 mb-4">Click a bar to filter the table.</p>
                    <div className="h-64">
                        <ResponsiveContainer width="100%" height="100%">
                            <BarChart data={chart} layout="vertical" margin={{ left: 40, right: 16 }}>
                                <CartesianGrid horizontal={false} stroke="rgba(255,255,255,0.06)" />
                                <XAxis type="number" allowDecimals={false} stroke="#737373" fontSize={11} />
                                <YAxis type="category" dataKey="label" stroke="#a3a3a3" fontSize={11} width={130} />
                                <Tooltip cursor={{ fill: "rgba(255,255,255,0.04)" }} contentStyle={{ background: "#0a0a0a", border: "1px solid #262626", borderRadius: 8 }} />
                                <Bar dataKey="count" name="Students" radius={[0, 4, 4, 0]} onClick={(d) => set({ ...NO_FILTERS, status: (d as unknown as { key: StatusKey }).key })} style={{ cursor: "pointer" }}>
                                    {chart.map((d) => <Cell key={d.key} fill={STATUS_COLOURS[d.key]} />)}
                                </Bar>
                            </BarChart>
                        </ResponsiveContainer>
                    </div>
                    <ul className="sr-only">
                        {chart.map((d) => <li key={d.key}>{d.label}: {d.count} students</li>)}
                    </ul>
                </section>

                <section aria-labelledby="support" className="glass rounded-2xl p-5">
                    <h2 id="support" className="text-sm font-bold text-white mb-1">Students who may need support</h2>
                    <p className="text-xs text-neutral-500 mb-4">Longest wait first. A wait can be on the maintainer, so check before nudging the student.</p>
                    {attentionList.length === 0 ? (
                        <p className="text-sm text-neutral-400">Nobody is flagged right now.</p>
                    ) : (
                        <ul className="divide-y divide-white/5">
                            {attentionList.map((r) => (
                                <li key={r.github} className="py-2 flex items-center justify-between gap-3">
                                    <Link href={`${basePath}/${r.github}`} className="text-sm text-white hover:text-cyan-300 truncate">{r.name}</Link>
                                    <span className="flex items-center gap-2 shrink-0">
                                        <span className="text-xs text-neutral-400">{r.waitingDays !== null ? `${r.waitingDays}d waiting` : "no PR waiting"}</span>
                                        <StatusBadge status={r.status} />
                                    </span>
                                </li>
                            ))}
                        </ul>
                    )}
                </section>
            </div>

            <InsightsPanel insights={insights} basePath={basePath} />

            <section aria-labelledby="students" className="space-y-4">
                <h2 id="students" className="text-lg font-bold text-white">Students</h2>
                <div className="flex flex-wrap gap-3 items-center">
                    <label className="relative flex-1 min-w-56">
                        <span className="sr-only">Search by name, GitHub handle, repository or PR title</span>
                        <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-neutral-500" aria-hidden />
                        <input
                            type="search"
                            value={filters.query}
                            onChange={(e) => set({ query: e.target.value })}
                            placeholder="Search name, handle, repo or PR title"
                            className="w-full bg-white/5 border border-white/10 rounded-lg pl-9 pr-3 py-2 text-sm text-white placeholder:text-neutral-500 focus:outline-none focus:border-cyan-400/60"
                        />
                    </label>
                    <label className="text-xs text-neutral-400">
                        <span className="sr-only">Status</span>
                        <select value={filters.status} onChange={(e) => set({ status: e.target.value as Filters["status"] })} className="bg-neutral-900 border border-white/10 rounded-lg px-3 py-2 text-sm text-white">
                            <option value="all">All statuses</option>
                            {(Object.keys(STATUS_LABELS) as StatusKey[]).map((k) => <option key={k} value={k}>{STATUS_LABELS[k]}</option>)}
                        </select>
                    </label>
                    <label className="text-xs text-neutral-400">
                        <span className="sr-only">What they are doing</span>
                        <select value={filters.engagement} onChange={(e) => set({ engagement: e.target.value as Filters["engagement"] })} className="bg-neutral-900 border border-white/10 rounded-lg px-3 py-2 text-sm text-white">
                            <option value="all">Everyone</option>
                            {ENGAGEMENT_ORDER.map((k) => <option key={k} value={k}>{ENGAGEMENT_LABELS[k]}</option>)}
                        </select>
                    </label>
                    <label className="text-xs text-neutral-400">
                        <span className="sr-only">PR grade</span>
                        <select value={filters.grade} onChange={(e) => set({ grade: e.target.value as Grade | "all" })} className="bg-neutral-900 border border-white/10 rounded-lg px-3 py-2 text-sm text-white">
                            <option value="all">All grades</option>
                            {(["A", "B", "C", "D"] as Grade[]).map((g) => <option key={g} value={g}>Grade {g}</option>)}
                        </select>
                    </label>
                    <label className="text-xs text-neutral-400">
                        <span className="sr-only">Progress direction</span>
                        <select value={filters.direction} onChange={(e) => set({ direction: e.target.value as Filters["direction"] })} className="bg-neutral-900 border border-white/10 rounded-lg px-3 py-2 text-sm text-white">
                            <option value="all">Any direction</option>
                            {(Object.keys(DIRECTION_LABELS) as Direction[]).map((d) => <option key={d} value={d}>{DIRECTION_LABELS[d]}</option>)}
                        </select>
                    </label>
                    <label className="flex items-center gap-2 text-sm text-neutral-300">
                        <input type="checkbox" checked={filters.attentionOnly} onChange={(e) => set({ attentionOnly: e.target.checked })} />
                        Needs attention
                    </label>
                    {dirty && (
                        <button type="button" onClick={() => { setFilters(NO_FILTERS); setPage(0); }} className="inline-flex items-center gap-1 text-sm text-cyan-300 hover:underline">
                            <X size={14} aria-hidden /> Clear filters
                        </button>
                    )}
                </div>

                <p className="text-xs text-neutral-500" role="status" aria-live="polite">
                    Showing {visible.length} of {rows.length} students
                </p>

                <div className="overflow-x-auto glass rounded-2xl">
                    <table className="w-full text-sm">
                        <caption className="sr-only">First-year students and their open-source progress</caption>
                        <thead>
                            <tr className="text-left text-xs uppercase tracking-wider text-neutral-500 border-b border-white/10">
                                <th scope="col" aria-sort={ariaSort("name")} className="p-3"><button type="button" onClick={() => sortBy("name")}>Student</button></th>
                                <th scope="col" className="p-3">Doing now, and why</th>
                                <th scope="col" className="p-3">PR status</th>
                                <th scope="col" className="p-3"><span title="Student activity per week, last 12 weeks, oldest on the left">Last 12 weeks</span></th>
                                <th scope="col" aria-sort={ariaSort("total")} className="p-3 text-right"><button type="button" onClick={() => sortBy("total")}>PRs</button></th>
                                <th scope="col" aria-sort={ariaSort("merged")} className="p-3 text-right"><button type="button" onClick={() => sortBy("merged")}>Merged</button></th>
                                <th scope="col" aria-sort={ariaSort("waiting")} className="p-3 text-right"><button type="button" onClick={() => sortBy("waiting")}>Waiting</button></th>
                                <th scope="col" aria-sort={ariaSort("consistency")} className="p-3 text-right"><button type="button" onClick={() => sortBy("consistency")} title="0-100 over the last month, from public PR activity">Consistency</button></th>
                                <th scope="col" className="p-3">Trend</th>
                                <th scope="col" className="p-3"><span className="sr-only">Details</span></th>
                            </tr>
                        </thead>
                        <tbody>
                            {shown.length === 0 && (
                                <tr><td colSpan={10} className="p-8 text-center text-neutral-400">No students match these filters.</td></tr>
                            )}
                            {shown.map((r) => (
                                <tr key={r.github} className="border-b border-white/5 hover:bg-white/[0.03]">
                                    <td className="p-3">
                                        <div className="flex items-center gap-3 min-w-48">
                                            <Avatar github={r.github} alt="" size={32} />
                                            <div>
                                                <div className="text-white font-medium">{r.name}</div>
                                                <div className="text-xs text-neutral-500">@{r.github}</div>
                                            </div>
                                        </div>
                                    </td>
                                    <td className="p-3 max-w-64">
                                        <EngagementBadge kind={r.engagement} />
                                        {r.engagement !== "active" && <p className="text-xs text-neutral-400 mt-1">{r.engagementReason}</p>}
                                    </td>
                                    <td className="p-3"><StatusBadge status={r.status} /></td>
                                    <td className="p-3"><Sparkline values={r.spark} label={`${r.name}: activity per week over the last 12 weeks, ${r.spark.join(", ")}`} /></td>
                                    <td className="p-3 text-right font-mono tabular-nums">{r.total}</td>
                                    <td className="p-3 text-right font-mono tabular-nums">{r.merged}</td>
                                    <td className="p-3 text-right font-mono tabular-nums">{r.waitingDays !== null ? `${r.waitingDays}d` : "—"}</td>
                                    <td className="p-3 text-right"><ScoreBar score={r.consistency} /></td>
                                    <td className="p-3"><Trend direction={r.direction} /></td>
                                    <td className="p-3 text-right">
                                        <Link href={`${basePath}/${r.github}`} className="text-cyan-300 hover:underline whitespace-nowrap" aria-label={`View details for ${r.name}`}>View</Link>
                                    </td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                </div>

                {pages > 1 && (
                    <nav aria-label="Pagination" className="flex items-center justify-between text-sm text-neutral-400">
                        <button type="button" disabled={page === 0} onClick={() => setPage((p) => p - 1)} className="px-3 py-1.5 rounded-lg border border-white/10 disabled:opacity-40">Previous</button>
                        <span>Page {page + 1} of {pages}</span>
                        <button type="button" disabled={page >= pages - 1} onClick={() => setPage((p) => p + 1)} className="px-3 py-1.5 rounded-lg border border-white/10 disabled:opacity-40">Next</button>
                    </nav>
                )}
            </section>

            <section aria-labelledby="praise" className="glass rounded-2xl p-5">
                <h2 id="praise" className="text-sm font-bold text-white mb-1 flex items-center gap-2"><Heart size={14} className="text-pink-400" aria-hidden /> Recent appreciation from maintainers</h2>
                <p className="text-xs text-neutral-500 mb-4">Kind words found in review comments, newest first.</p>
                {feed.length === 0 ? (
                    <p className="text-sm text-neutral-400">No appreciation comments yet.</p>
                ) : (
                    <ul className="space-y-3">
                        {feed.map((f, i) => (
                            <li key={`${f.url}-${i}`} className="text-sm">
                                <Link href={`${basePath}/${f.github}`} className="text-white font-medium hover:text-cyan-300">{f.name}</Link>
                                <span className="text-neutral-500"> · {f.repo} · {formatDate(f.date)}</span>
                                <p className="text-neutral-300">“{f.comment}” <span className="text-neutral-500">— {f.reviewer}</span></p>
                            </li>
                        ))}
                    </ul>
                )}
            </section>
        </div>
    );
}


const INSIGHTS_PER_GROUP = 4;

function InsightsPanel({ insights, basePath }: { insights: Insight[]; basePath: string }) {
    const groups = groupInsights(insights);
    return (
        <section aria-labelledby="insights" className="glass rounded-2xl p-5">
            <h2 id="insights" className="text-sm font-bold text-white mb-1 flex items-center gap-2"><Lightbulb size={14} className="text-yellow-300" aria-hidden /> Mentor insights</h2>
            <p className="text-xs text-neutral-500 mb-4">Suggestions from public PR activity. Each says why it appeared; check before acting, since the student may be working somewhere we cannot see.</p>
            {groups.length === 0 ? (
                <p className="text-sm text-neutral-400">Nothing stands out right now.</p>
            ) : (
                <div className="grid md:grid-cols-2 gap-x-8 gap-y-6">
                    {groups.map(({ kind, items }) => (
                        <div key={kind}>
                            <h3 className="text-xs uppercase tracking-wider text-neutral-400 mb-2">{INSIGHT_TITLES[kind]} <span className="text-neutral-600">({items.length})</span></h3>
                            <ul className="space-y-3">
                                {items.slice(0, INSIGHTS_PER_GROUP).map((i) => (
                                    <li key={`${kind}-${i.github}`} className="text-sm">
                                        <Link href={`${basePath}/${i.github}`} className="text-white font-medium hover:text-cyan-300">{i.name}</Link>
                                        <p className="text-neutral-300">{i.reason}</p>
                                        <p className="text-xs text-neutral-500">Action: {i.action}</p>
                                    </li>
                                ))}
                            </ul>
                            {items.length > INSIGHTS_PER_GROUP && <p className="text-xs text-neutral-500 mt-2">and {items.length - INSIGHTS_PER_GROUP} more</p>}
                        </div>
                    ))}
                </div>
            )}
        </section>
    );
}


/** Twelve tiny bars, one per week. Drawn as SVG so 142 rows cost nothing; the label carries the numbers for screen readers. */
function Sparkline({ values, label }: { values: number[]; label: string }) {
    const max = Math.max(1, ...values);
    const w = 6;
    const gap = 2;
    const h = 24;
    return (
        <svg role="img" aria-label={label} width={values.length * (w + gap)} height={h} className="block">
            {values.map((v, i) => {
                const bar = v === 0 ? 2 : Math.max(4, Math.round((v / max) * h));
                return <rect key={i} x={i * (w + gap)} y={h - bar} width={w} height={bar} rx={1.5} fill={v === 0 ? "rgba(255,255,255,0.12)" : "#38bdf8"} />;
            })}
        </svg>
    );
}

/** A number and a small bar, so a column of scores can be compared by eye. */
function ScoreBar({ score }: { score: number | null }) {
    if (score === null) return <span className="text-neutral-500">—</span>;
    const colour = score >= 70 ? "#4ade80" : score >= 40 ? "#facc15" : "#fb923c";
    return (
        <span className="inline-flex items-center gap-2 justify-end">
            <span className="font-mono tabular-nums w-7 text-right">{score}</span>
            <span className="inline-block w-14 h-1.5 rounded-full bg-white/10 overflow-hidden" aria-hidden>
                <span className="block h-full rounded-full" style={{ width: `${score}%`, background: colour }} />
            </span>
        </span>
    );
}

const TREND: Record<Direction, { icon: React.ReactNode; tone: string }> = {
    improving: { icon: <ArrowUpRight size={14} aria-hidden />, tone: "text-green-300" },
    stable: { icon: <ArrowRight size={14} aria-hidden />, tone: "text-sky-300" },
    declining: { icon: <ArrowDownRight size={14} aria-hidden />, tone: "text-yellow-300" },
    insufficient: { icon: <CircleHelp size={14} aria-hidden />, tone: "text-neutral-400" },
};

function Trend({ direction }: { direction: Direction }) {
    const { icon, tone } = TREND[direction];
    return <span className={`inline-flex items-center gap-1 text-xs whitespace-nowrap ${tone}`}>{icon}{DIRECTION_LABELS[direction]}</span>;
}


const ENGAGEMENT_TONE: Record<Engagement, { bar: string; chip: string }> = {
    active: { bar: "#4ade80", chip: "bg-green-500/15 text-green-300 border-green-500/30" },
    break: { bar: "#38bdf8", chip: "bg-sky-500/15 text-sky-300 border-sky-500/30" },
    "other-work": { bar: "#a78bfa", chip: "bg-violet-500/15 text-violet-300 border-violet-500/30" },
    quiet: { bar: "#fb923c", chip: "bg-orange-500/15 text-orange-300 border-orange-500/30" },
    "not-started": { bar: "#737373", chip: "bg-neutral-500/15 text-neutral-300 border-neutral-500/30" },
};

function EngagementBadge({ kind }: { kind: Engagement }) {
    return <span className={`inline-block text-xs font-medium px-2 py-1 rounded-full border whitespace-nowrap ${ENGAGEMENT_TONE[kind].chip}`}>{ENGAGEMENT_LABELS[kind]}</span>;
}

/** The one-look answer: how many are active, on a break, doing other work, or quiet, and why. */
function EngagementPanel({ rows, active, onPick }: { rows: TrackerRow[]; active: Engagement | "all"; onPick: (e: Engagement) => void }) {
    const { counts, reasons } = useMemo(() => summarizeEngagement(rows), [rows]);
    const total = Math.max(1, rows.length);
    return (
        <section aria-labelledby="engagement" className="glass rounded-2xl p-5 space-y-4">
            <div>
                <h2 id="engagement" className="text-lg font-bold text-white">Who is doing what</h2>
                <p className="text-xs text-neutral-500">GitHub shows only PRs. The reason behind a quiet stretch is whatever a mentor recorded as leave or other work on the student&apos;s page. Click a box to filter the table.</p>
            </div>
            <div className="flex h-3 rounded-full overflow-hidden bg-white/5" role="img" aria-label={ENGAGEMENT_ORDER.map((k) => `${ENGAGEMENT_LABELS[k]} ${counts[k]}`).join(", ")}>
                {ENGAGEMENT_ORDER.map((k) => counts[k] > 0 && <span key={k} style={{ width: `${(counts[k] / total) * 100}%`, background: ENGAGEMENT_TONE[k].bar }} />)}
            </div>
            <div className="grid grid-cols-2 md:grid-cols-5 gap-3">
                {ENGAGEMENT_ORDER.map((k) => (
                    <button
                        key={k}
                        type="button"
                        onClick={() => onPick(k)}
                        aria-pressed={active === k}
                        title={ENGAGEMENT_HINTS[k]}
                        className={`text-left rounded-xl border p-3 focus:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400 ${active === k ? "border-cyan-400/70 bg-white/10" : "border-white/10 bg-white/[0.03] hover:bg-white/[0.07]"}`}
                    >
                        <div className="flex items-center gap-2">
                            <span className="inline-block w-2.5 h-2.5 rounded-full" style={{ background: ENGAGEMENT_TONE[k].bar }} aria-hidden />
                            <span className="text-2xl font-black font-mono tabular-nums text-white">{counts[k]}</span>
                        </div>
                        <div className="text-sm text-white mt-1">{ENGAGEMENT_LABELS[k]}</div>
                        <div className="text-[11px] text-neutral-500 mt-1 line-clamp-2">{ENGAGEMENT_HINTS[k]}</div>
                    </button>
                ))}
            </div>
            {reasons.length > 0 && (
                <div>
                    <h3 className="text-xs uppercase tracking-wider text-neutral-400 mb-2">Why students are not active</h3>
                    <ul className="flex flex-wrap gap-2 text-xs">
                        {reasons.map((r) => (
                            <li key={`${r.kind}-${r.group}`} className={`rounded-full border px-2.5 py-1 ${ENGAGEMENT_TONE[r.kind].chip}`}>
                                {r.group} <span className="font-mono font-bold">{r.count}</span>
                            </li>
                        ))}
                    </ul>
                </div>
            )}
        </section>
    );
}
