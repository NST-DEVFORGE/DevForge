"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { Bar, BarChart, CartesianGrid, Cell, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { Search, X, Heart } from "lucide-react";
import { Avatar } from "@/components/ui/avatar";
import { StatusBadge } from "@/components/tracker/status-badge";
import { formatDate } from "@/lib/tracker/format";
import { filterRows, NO_FILTERS, sortRows, type Filters, type SortKey, type TrackerRow } from "@/lib/tracker/rows";
import type { CohortSummary } from "@/lib/tracker/summary";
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
    snapshotDate: string;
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

export function TrackerDashboard({ rows, summary, feed, snapshotDate }: Props) {
    const [filters, setFilters] = useState<Filters>(NO_FILTERS);
    const [sortKey, setSortKey] = useState<SortKey>("waiting");
    const [dir, setDir] = useState<"asc" | "desc">("desc");
    const [page, setPage] = useState(0);

    const set = (patch: Partial<Filters>) => {
        setFilters((f) => ({ ...f, ...patch }));
        setPage(0);
    };

    const cards: CardDef[] = [
        { label: "Students", value: summary.students, hint: "Everyone in the first-year cohort", apply: NO_FILTERS },
        { label: "Opened a PR", value: summary.withPR, hint: "At least one public pull request" },
        { label: "Merged a PR", value: summary.withMerge, hint: `${summary.withCredibleMerge} merged into a credible repo`, apply: { status: "merged" } },
        { label: "Active this week", value: summary.activeThisWeek, hint: `Opened a PR in the 7 days before ${formatDate(snapshotDate)}` },
        { label: "Quiet this week", value: summary.inactiveThisWeek, hint: "May be working privately; not a judgement", apply: { status: "inactive" } },
        { label: "Total PRs", value: summary.totalPRs, hint: `${summary.mergedPRs} merged · ${summary.openPRs} open · ${summary.closedPRs} closed` },
        { label: "Projects", value: summary.projects, hint: "Distinct repositories worked in" },
        { label: "Appreciation", value: summary.appreciation, hint: "Maintainer comments with praise" },
        { label: "Need mentor attention", value: summary.needAttention, hint: "Stuck, inactive, changes requested or follow-up", apply: { attentionOnly: true } },
    ];

    const visible = useMemo(() => sortRows(filterRows(rows, filters), sortKey, dir), [rows, filters, sortKey, dir]);

    const pages = Math.max(1, Math.ceil(visible.length / PAGE_SIZE));
    const shown = visible.slice(page * PAGE_SIZE, (page + 1) * PAGE_SIZE);
    const dirty = filters.query !== "" || filters.status !== "all" || filters.grade !== "all" || filters.attentionOnly;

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
                                    <Link href={`/admin/tracker/${r.github}`} className="text-sm text-white hover:text-cyan-300 truncate">{r.name}</Link>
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
                        <span className="sr-only">PR grade</span>
                        <select value={filters.grade} onChange={(e) => set({ grade: e.target.value as Grade | "all" })} className="bg-neutral-900 border border-white/10 rounded-lg px-3 py-2 text-sm text-white">
                            <option value="all">All grades</option>
                            {(["A", "B", "C", "D"] as Grade[]).map((g) => <option key={g} value={g}>Grade {g}</option>)}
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
                                <th scope="col" className="p-3">Status</th>
                                <th scope="col" aria-sort={ariaSort("grade")} className="p-3"><button type="button" onClick={() => sortBy("grade")}>Grade</button></th>
                                <th scope="col" aria-sort={ariaSort("total")} className="p-3 text-right"><button type="button" onClick={() => sortBy("total")}>PRs</button></th>
                                <th scope="col" aria-sort={ariaSort("merged")} className="p-3 text-right"><button type="button" onClick={() => sortBy("merged")}>Merged</button></th>
                                <th scope="col" aria-sort={ariaSort("waiting")} className="p-3 text-right"><button type="button" onClick={() => sortBy("waiting")}>Waiting</button></th>
                                <th scope="col" aria-sort={ariaSort("activity")} className="p-3 text-right"><button type="button" onClick={() => sortBy("activity")}>Last PR</button></th>
                                <th scope="col" className="p-3 text-right">Praise</th>
                                <th scope="col" className="p-3"><span className="sr-only">Details</span></th>
                            </tr>
                        </thead>
                        <tbody>
                            {shown.length === 0 && (
                                <tr><td colSpan={9} className="p-8 text-center text-neutral-400">No students match these filters.</td></tr>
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
                                    <td className="p-3"><StatusBadge status={r.status} /></td>
                                    <td className="p-3 font-mono">{r.grade ?? "—"}</td>
                                    <td className="p-3 text-right font-mono tabular-nums">{r.total}</td>
                                    <td className="p-3 text-right font-mono tabular-nums">{r.merged}</td>
                                    <td className="p-3 text-right font-mono tabular-nums">{r.waitingDays !== null ? `${r.waitingDays}d` : "—"}</td>
                                    <td className="p-3 text-right text-neutral-300 whitespace-nowrap">{formatDate(r.lastStudentActivity)}</td>
                                    <td className="p-3 text-right font-mono tabular-nums">{r.appreciation}</td>
                                    <td className="p-3 text-right">
                                        <Link href={`/admin/tracker/${r.github}`} className="text-cyan-300 hover:underline whitespace-nowrap" aria-label={`View details for ${r.name}`}>View</Link>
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
                                <Link href={`/admin/tracker/${f.github}`} className="text-white font-medium hover:text-cyan-300">{f.name}</Link>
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
