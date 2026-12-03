import { notFound, redirect } from "next/navigation";
import Link from "next/link";
import { ChevronRight, ExternalLink } from "lucide-react";
import { Avatar } from "@/components/ui/avatar";
import { PRStateBadge } from "@/components/ui/badge";
import { StatusBadge } from "@/components/tracker/status-badge";
import { SyncButton } from "@/components/tracker/sync-button";
import { getMember, getSession } from "@/lib/session";
import { can } from "@/lib/permissions";
import { loadStudent } from "@/lib/tracker/store";
import { ageLabel, formatDate } from "@/lib/tracker/format";

export const dynamic = "force-dynamic";

export async function generateMetadata({ params }: { params: Promise<{ github: string }> }) {
    const { github } = await params;
    return { title: `${decodeURIComponent(github)} · Student tracker` };
}

function Stat({ label, value, hint }: { label: string; value: string | number; hint?: string }) {
    return (
        <div className="glass rounded-xl p-4" title={hint}>
            <div className="text-xl font-black font-mono tabular-nums">{value}</div>
            <div className="text-xs uppercase tracking-wider text-neutral-400">{label}</div>
        </div>
    );
}

export default async function StudentTrackerPage({ params }: { params: Promise<{ github: string }> }) {
    const { github } = await params;
    const session = await getSession();
    if (!session) redirect(`/login?next=/admin/tracker/${github}`);
    const me = await getMember(session.usn);
    if (!me || me.status !== "approved" || !can(me, "tracker:view")) redirect("/dashboard");

    const s = await loadStudent(decodeURIComponent(github));
    if (!s) notFound();
    const now = new Date();
    const t = s.totals;
    const pct = (n: number | null) => (n === null ? "—" : `${n}%`);

    return (
        <main className="min-h-screen pt-24 pb-16 text-white">
            <div className="max-w-5xl mx-auto px-4 space-y-8">
                <nav aria-label="Breadcrumb" className="text-xs text-neutral-500 flex items-center gap-1">
                    <Link href="/admin" className="hover:text-white">Admin</Link>
                    <ChevronRight size={12} aria-hidden />
                    <Link href="/admin/tracker" className="hover:text-white">Student tracker</Link>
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

                <div className="flex flex-wrap items-center gap-4 text-xs text-neutral-500">
                    <span>
                        {s.syncedAt ? `PR numbers refreshed ${ageLabel(s.syncedAt, now)}` : `PR numbers from the ${formatDate(s.snapshotDate)} sheet; not yet refreshed from GitHub`}
                    </span>
                    <SyncButton github={s.github} label="Refresh this student" />
                    {s.syncError && <span className="text-yellow-300">Last sync failed: {s.syncError}. Showing the previous numbers.</span>}
                </div>

                <section aria-label="Numbers" className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                    <Stat label="PRs" value={t.total} hint={`${t.merged} merged, ${t.open} open, ${t.closed} closed`} />
                    <Stat label="Merged" value={t.merged} />
                    <Stat label="Credible merges" value={t.credibleMerges} hint="Merged into a repo with 200+ stars and 300+ forks, excluding teaching repos" />
                    <Stat label="Grade" value={s.grade ?? "—"} />
                    <Stat label="Merge success" value={pct(t.mergeSuccessPct)} hint="Merged ÷ (merged + closed)" />
                    <Stat label="Title hygiene" value={pct(t.titleHygienePct)} />
                    <Stat label="Projects" value={t.projects} />
                    <Stat label="GSoC readiness" value={s.gsocReadiness || "—"} />
                </section>

                <section aria-labelledby="work" className="glass rounded-2xl p-5 space-y-3">
                    <h2 id="work" className="font-bold">What needs doing</h2>
                    <dl className="grid sm:grid-cols-2 gap-x-6 gap-y-3 text-sm">
                        <div><dt className="text-neutral-500">Blocker</dt><dd>{s.blocker ?? "None recorded"}</dd></div>
                        <div><dt className="text-neutral-500">Waiting</dt><dd>{s.waitingDays !== null ? `${s.waitingDays} days on the primary PR` : "—"}</dd></div>
                        <div><dt className="text-neutral-500">Last PR opened</dt><dd>{formatDate(s.lastStudentActivity)}{s.daysSinceActivity !== null && ` (${s.daysSinceActivity}d ago)`}</dd></div>
                        <div><dt className="text-neutral-500">Last maintainer response</dt><dd>{s.daysSinceMaintainer !== null ? `${s.daysSinceMaintainer}d ago` : "None on record"}</dd></div>
                        <div className="sm:col-span-2"><dt className="text-neutral-500">Suggested next step</dt><dd>{s.recommendation ?? "—"}</dd></div>
                        {s.suggestedMessage && <div className="sm:col-span-2"><dt className="text-neutral-500">Draft message (edit before sending)</dt><dd className="text-neutral-300 whitespace-pre-wrap">{s.suggestedMessage}</dd></div>}
                    </dl>
                    <p className="text-xs text-neutral-500">These suggestions come from the mentorship sheet and may be out of date after a sync.</p>
                </section>

                <section aria-labelledby="progress" className="glass rounded-2xl p-5">
                    <h2 id="progress" className="font-bold mb-2">Change since 31 Oct</h2>
                    <p className="text-sm text-neutral-300">
                        {s.progress.summary || "No change recorded."} (PRs {s.progress.prevTotal} → {t.total}, merged {s.progress.prevMerged} → {t.merged}
                        {s.progress.gradeChange && `, grade ${s.progress.gradeChange}`})
                    </p>
                </section>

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
