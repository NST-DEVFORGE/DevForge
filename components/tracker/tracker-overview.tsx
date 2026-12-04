import Link from "next/link";
import { ChevronRight } from "lucide-react";
import { loadStudents } from "@/lib/tracker/store";
import { loadAllRecords } from "@/lib/tracker/records-store";
import { byKind } from "@/lib/tracker/records";
import { toRow } from "@/lib/tracker/rows";
import { summarize } from "@/lib/tracker/summary";
import { cohortInsights } from "@/lib/tracker/insights";
import { ageLabel, formatDate } from "@/lib/tracker/format";
import { TrackerDashboard, type FeedItem } from "./tracker-dashboard";
import { SyncButton } from "./sync-button";
import { SectionTabs } from "./section-tabs";

interface Props {
    /** Where student pages live, e.g. "/admin/tracker". */
    basePath: string;
    rootHref: string;
    rootLabel: string;
    /** Show the GitHub refresh button. Off in demo mode, where nothing is synced. */
    sync: boolean;
}

/** Everything the tracker home shows once access has been checked. Auth is the caller's job. */
export async function TrackerOverview({ basePath, rootHref, rootLabel, sync }: Props) {
    const [students, allRecords] = await Promise.all([loadStudents(), loadAllRecords()]);
    const now = new Date();

    if (students.length === 0) {
        return (
            <main className="min-h-screen pt-24 pb-16 max-w-3xl mx-auto px-4 text-white">
                <h1 className="text-3xl font-bold mb-3">Open Source Student Tracker</h1>
                <p className="text-neutral-400">
                    No first-year data has been imported yet. Run <code className="text-cyan-300">npm run import:tracker -- &lt;export.txt&gt; --commit</code> to load the mentorship workbook.
                </p>
            </main>
        );
    }

    const summary = summarize(students);
    const snapshotDate = students.reduce((latest, s) => (s.snapshotDate > latest ? s.snapshotDate : latest), "");
    const synced = students.filter((s) => s.syncedAt).map((s) => s.syncedAt as string).sort();
    const failing = students.filter((s) => s.syncError).length;

    const feed: FeedItem[] = students
        .flatMap((s) => s.appreciation.map((a) => ({ github: s.github, name: s.name, reviewer: a.reviewer, comment: a.comment.slice(0, 220), date: a.date, repo: a.repo, url: a.url })))
        .concat(students.flatMap((st) => byKind(allRecords.get(st.github) ?? [], "appreciation").map((a) => ({ github: st.github, name: st.name, reviewer: a.authorName, comment: `${a.title}: ${a.reason}`.slice(0, 220), date: a.date, repo: "Mentor appreciation", url: a.sourceUrl || `${basePath}/${st.github}` }))))
        .sort((a, b) => (b.date ?? "").localeCompare(a.date ?? ""))
        .slice(0, 8);

    return (
        <main className="min-h-screen pt-24 pb-16 text-white [&_h2]:scroll-mt-40">
            <div className="max-w-6xl mx-auto px-4 space-y-8">
                <nav aria-label="Breadcrumb" className="text-xs text-neutral-500 flex items-center gap-1">
                    <Link href={rootHref} className="hover:text-white">{rootLabel}</Link>
                    <ChevronRight size={12} aria-hidden />
                    <span aria-current="page" className="text-neutral-300">Student tracker</span>
                </nav>

                <header className="space-y-3">
                    <h1 className="text-4xl font-bold tracking-tight">Open Source <span className="text-cyan-400">Student Tracker</span></h1>
                    <p className="text-neutral-400 max-w-2xl">
                        First-year progress in open source. Numbers describe public GitHub activity only, so a quiet student may be working privately.
                    </p>
                    <p className="text-xs text-neutral-500">
                        Imported snapshot {formatDate(snapshotDate)} · {synced.length}/{students.length} students refreshed from GitHub
                        {synced.length > 0 && ` · latest ${ageLabel(synced[synced.length - 1], now)}`}
                        {failing > 0 && ` · ${failing} failed their last sync`}
                    </p>
                    {sync && <SyncButton label="Refresh stale students" />}
                </header>

                <SectionTabs
                    label="Tracker sections"
                    tabs={[
                        { id: "top", label: "Overview" },
                        { id: "engagement", label: "Who is doing what" },
                        { id: "status-chart", label: "Progress" },
                        { id: "insights", label: "Insights" },
                        { id: "students", label: "Students" },
                        { id: "praise", label: "Appreciation" },
                    ]}
                />

                <TrackerDashboard rows={students.map((st) => toRow(st, allRecords.get(st.github) ?? []))} summary={summary} feed={feed} insights={cohortInsights(students, allRecords)} snapshotDate={snapshotDate} basePath={basePath} />
            </div>
        </main>
    );
}
