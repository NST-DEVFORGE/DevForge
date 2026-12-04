import { notFound } from "next/navigation";
import Link from "next/link";
import { ChevronRight, ExternalLink } from "lucide-react";
import { Avatar } from "@/components/ui/avatar";
import { PRStateBadge } from "@/components/ui/badge";
import { StatusBadge } from "./status-badge";
import { SyncButton } from "./sync-button";
import { loadStudent } from "@/lib/tracker/store";
import { ageLabel, formatDate } from "@/lib/tracker/format";
import { asOfDate, buildEvents, weekStart } from "@/lib/tracker/metrics";
import { currentWork, excusedDays, recordEvents } from "@/lib/tracker/records";
import { loadRecords } from "@/lib/tracker/records-store";
import { weeklySummary } from "@/lib/tracker/weekly";
import { SectionTabs } from "./section-tabs";
import { RecordsPanel } from "./records-panel";
import { StudentActivity } from "./student-activity";

function Stat({ label, value, hint }: { label: string; value: string | number; hint?: string }) {
    return (
        <div className="glass rounded-xl p-4" title={hint}>
            <div className="text-xl font-black font-mono tabular-nums">{value}</div>
            <div className="text-xs uppercase tracking-wider text-neutral-400">{label}</div>
        </div>
    );
}

interface Props {
    github: string;
    basePath: string;
    rootHref: string;
    rootLabel: string;
    sync: boolean;
    /** API the forms talk to; the demo preview points this at its in-memory copy. */
    recordsEndpoint: string;
}

/** A student's whole page once access has been checked. Auth is the caller's job. */
export async function StudentView({ github, basePath, rootHref, rootLabel, sync, recordsEndpoint }: Props) {
    const s = await loadStudent(github);
    if (!s) notFound();
    const now = new Date();
    const records = await loadRecords(s.github);
    const asOf = asOfDate(s);
    const events = buildEvents(s, recordEvents(records));
    const excused = excusedDays(records);
    const work = currentWork(records, asOf);
    const monday = weekStart(asOf);
    const t = s.totals;
    const pct = (n: number | null) => (n === null ? "—" : `${n}%`);
    const credible = s.prs.filter((p) => p.credible).length;
    const teaching = s.prs.filter((p) => p.teaching).length;
    const repoMix = [
        { name: "Credible repos", value: credible },
        { name: "Teaching repos", value: teaching },
        { name: "Other repos", value: Math.max(0, s.prs.length - credible - teaching) },
    ];
    const headline =
        t.total === 0
            ? "No public pull requests yet."
            : `${t.total} pull request${t.total === 1 ? "" : "s"}: ${t.merged} merged, ${t.open} open, ${t.closed} closed.${s.daysSinceActivity !== null ? ` Last one opened ${s.daysSinceActivity} days before the data date.` : ""}`;

    return (
        <main className="min-h-screen pt-24 pb-16 text-white [&_h2]:scroll-mt-40">
            <div className="max-w-5xl mx-auto px-4 space-y-8">
                <nav aria-label="Breadcrumb" className="text-xs text-neutral-500 flex items-center gap-1">
                    <Link href={rootHref} className="hover:text-white">{rootLabel}</Link>
                    <ChevronRight size={12} aria-hidden />
                    <Link href={basePath} className="hover:text-white">Student tracker</Link>
                    <ChevronRight size={12} aria-hidden />
                    <span aria-current="page" className="text-neutral-300">{s.name}</span>
                </nav>

                <header className="flex flex-wrap items-center gap-4">
                    <Avatar github={s.github} alt={`${s.name}'s GitHub avatar`} size={64} />
                    <div className="flex-1 min-w-48">
                        <h1 className="text-3xl font-bold">{s.name}</h1>
                        <a href={`https://github.com/${s.github}`} target="_blank" rel="noopener noreferrer" className="text-sm text-cyan-300 hover:underline inline-flex items-center gap-1">
                            @{s.github} <ExternalLink size={12} aria-hidden />
                        </a>
                    </div>
                    <StatusBadge status={s.status} />
                </header>

                <p className="text-sm text-neutral-300" aria-label="Summary in one line">{headline}</p>

                <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-neutral-500">
                    <span>
                        {s.syncedAt ? `PR numbers refreshed ${ageLabel(s.syncedAt, now)}` : `PR numbers from the ${formatDate(s.snapshotDate)} sheet; not yet refreshed from GitHub`}
                    </span>
                    {sync && <SyncButton github={s.github} label="Refresh this student" />}
                    {s.syncError && <span className="text-yellow-300">Last sync failed: {s.syncError}. Showing the previous numbers.</span>}
                </div>

                <SectionTabs
                    label="Student sections"
                    tabs={[
                        { id: "top", label: "Summary" },
                        { id: "range-heading", label: "Graphs" },
                        { id: "work", label: "Next step" },
                        { id: "current-work", label: "Current work" },
                        { id: "weekly-summary", label: "This week" },
                        { id: "records", label: "Mentor records" },
                        { id: "prs", label: "Pull requests" },
                        { id: "praise", label: "Appreciation" },
                    ]}
                />

                <section aria-label="Numbers" className="space-y-3">
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                        <Stat label="PRs" value={t.total} hint={`${t.merged} merged, ${t.open} open, ${t.closed} closed`} />
                        <Stat label="Merged" value={t.merged} />
                        <Stat label="Credible merges" value={t.credibleMerges} hint="Merged into a repo with 200+ stars and 300+ forks, excluding teaching repos" />
                        <Stat label="Merge success" value={pct(t.mergeSuccessPct)} hint="Merged ÷ (merged + closed)" />
                    </div>
                    <ul className="flex flex-wrap gap-2 text-xs text-neutral-300">
                        {[
                            `Grade ${s.grade ?? "—"}`,
                            `GSoC: ${s.gsocReadiness || "—"}`,
                            `${t.projects} project${t.projects === 1 ? "" : "s"}`,
                            `Title hygiene ${pct(t.titleHygienePct)}`,
                            s.progress.prevTotal !== t.total || s.progress.prevMerged !== t.merged ? `Since 31 Oct: PRs ${s.progress.prevTotal} → ${t.total}, merged ${s.progress.prevMerged} → ${t.merged}` : "No change since 31 Oct",
                        ].map((chip) => <li key={chip} className="rounded-full border border-white/10 px-2.5 py-1">{chip}</li>)}
                    </ul>
                </section>

                <StudentActivity events={events} asOf={asOf} excused={excused} repoMix={repoMix} />

                <section aria-labelledby="work" className="glass rounded-2xl p-5 space-y-3">
                    <h2 id="work" className="font-bold">What needs doing</h2>
                    <p className="text-lg text-white">{s.recommendation ?? "Nothing suggested. Check in with the student."}</p>
                    <ul className="flex flex-wrap gap-2 text-xs text-neutral-300">
                        <li className="rounded-full border border-white/10 px-2.5 py-1">Blocker: {s.blocker ?? "none recorded"}</li>
                        <li className="rounded-full border border-white/10 px-2.5 py-1">{s.waitingDays !== null ? `Waiting ${s.waitingDays} days` : "Nothing waiting"}</li>
                        <li className="rounded-full border border-white/10 px-2.5 py-1">Last PR: {formatDate(s.lastStudentActivity)}{s.daysSinceActivity !== null && ` (${s.daysSinceActivity}d ago)`}</li>
                        <li className="rounded-full border border-white/10 px-2.5 py-1">Maintainer replied: {s.daysSinceMaintainer !== null ? `${s.daysSinceMaintainer}d ago` : "never on record"}</li>
                    </ul>
                    {s.suggestedMessage && (
                        <details className="text-sm">
                            <summary className="cursor-pointer text-cyan-300">Draft message (edit before sending)</summary>
                            <p className="text-neutral-300 whitespace-pre-wrap mt-2">{s.suggestedMessage}</p>
                        </details>
                    )}
                    <p className="text-xs text-neutral-500">Suggestions come from the mentorship sheet and may be out of date after a sync.</p>
                </section>

                <RecordsPanel
                    github={s.github}
                    endpoint={recordsEndpoint}
                    records={records}
                    today={asOf}
                    monday={monday}
                    weekly={weeklySummary(s, records, events, monday, excused, asOf)}
                    currentTask={work.task}
                    counts={{ open: work.open, overdue: work.overdue, blocked: work.blocked }}
                />

                <section aria-labelledby="prs" className="space-y-3">
                    <h2 id="prs" className="font-bold">Pull requests ({s.prs.length})</h2>
                    {s.prs.length === 0 ? (
                        <p className="text-sm text-neutral-400">No public pull requests on record.</p>
                    ) : (
                        <ul className="space-y-2">
                            {s.prs.map((p) => (
                                <li key={p.url} className="glass rounded-xl p-3 flex flex-wrap items-center gap-3 text-sm">
                                    <PRStateBadge state={p.state} />
                                    <a href={p.url} target="_blank" rel="noopener noreferrer" className="flex-1 min-w-48 hover:text-cyan-300">
                                        {p.title} <span className="text-neutral-500">{p.repo}#{p.number}</span>
                                    </a>
                                    <span className="text-xs text-neutral-500">{formatDate(p.createdAt)}</span>
                                    {p.credible && <span className="text-xs text-green-300">credible repo</span>}
                                    {p.teaching && <span className="text-xs text-neutral-400">teaching repo</span>}
                                </li>
                            ))}
                        </ul>
                    )}
                </section>

                <section aria-labelledby="praise" className="space-y-3">
                    <h2 id="praise" className="font-bold">Appreciation ({s.appreciation.length})</h2>
                    {s.appreciation.length === 0 ? (
                        <p className="text-sm text-neutral-400">No maintainer appreciation found yet.</p>
                    ) : (
                        <ul className="space-y-2">
                            {s.appreciation.map((a, i) => (
                                <li key={`${a.url}-${i}`} className="glass rounded-xl p-3 text-sm">
                                    <p className="text-neutral-200">“{a.comment}”</p>
                                    <p className="text-xs text-neutral-500 mt-1">
                                        {a.reviewer} · {formatDate(a.date)} · <a href={a.url} target="_blank" rel="noopener noreferrer" className="hover:text-cyan-300">{a.repo}#{a.prNumber ?? ""}</a>
                                    </p>
                                </li>
                            ))}
                        </ul>
                    )}
                </section>
            </div>
        </main>
    );
}
