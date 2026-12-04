import { parseCsvRecords } from "./csv";
import {
    STATUS_LABELS,
    type Grade,
    type Priority,
    type PRState,
    type StatusKey,
    type TrackerAppreciation,
    type TrackerPR,
    type TrackerStudent,
} from "./types";

/**
 * Turns the mentorship workbook export (every tab concatenated, each under a
 * `## Sheet name: <tab>` line) into one record per student.
 *
 * The workbook is the single source: this reads the tabs it needs and joins
 * them on the GitHub handle. Nothing is computed from outside the file, so a
 * number on the tracker is always a number somebody can find in the sheet.
 */

export interface ParseResult {
    snapshotDate: string;
    students: TrackerStudent[];
    /** Things a person should look at before importing. Never fatal. */
    warnings: string[];
}

const MONTHS: Record<string, string> = {
    january: "01", february: "02", march: "03", april: "04", may: "05", june: "06",
    july: "07", august: "08", september: "09", october: "10", november: "11", december: "12",
};

export function splitSheets(text: string): Record<string, string> {
    const parts = text.split(/^## Sheet name: (.+)$/m);
    const sheets: Record<string, string> = {};
    for (let i = 1; i < parts.length; i += 2) sheets[parts[i].trim()] = parts[i + 1].replace(/^\n+/, "");
    return sheets;
}

/** "13 November 2026" → "2026-11-13". */
export function parseLongDate(value: string): string | null {
    const match = /(\d{1,2})\s+([A-Za-z]+)\s+(\d{4})/.exec(value);
    if (!match) return null;
    const month = MONTHS[match[2].toLowerCase()];
    if (!month) return null;
    return `${match[3]}-${month}-${match[1].padStart(2, "0")}`;
}

/** Only real yyyy-mm-dd dates survive; anything else is "no date", not a wrong one. */
function isoDate(value: string | undefined): string | null {
    const v = (value ?? "").trim();
    if (!/^\d{4}-\d{2}-\d{2}$/.test(v)) return null;
    return Number.isNaN(Date.parse(v)) ? null : v;
}

/** Non-negative whole number, or null. Negative or garbled counts are not data. */
function count(value: string | undefined): number | null {
    const v = (value ?? "").trim();
    if (!/^\d+$/.test(v)) return null;
    return Number(v);
}

/**
 * "100.0%" is already a percentage. A bare number is a spreadsheet's raw
 * fraction (a cell formatted as %, read without its format): 1 means 100%,
 * 0.2857 means 28.6%. Without this a fully merged student read as "1%".
 */
function percent(value: string | undefined): number | null {
    const raw = (value ?? "").trim();
    const hasSign = raw.endsWith("%");
    const v = raw.replace("%", "");
    if (v === "" || !/^\d+(\.\d+)?$/.test(v)) return null;
    const n = Number(v);
    const pct = !hasSign && n <= 1 ? Math.round(n * 1000) / 10 : n;
    return pct >= 0 && pct <= 100 ? pct : null;
}

function text(value: string | undefined): string | null {
    const v = (value ?? "").trim();
    return v === "" || v === "—" || v === "-" ? null : v;
}

function yes(value: string | undefined): boolean {
    return (value ?? "").trim().toLowerCase() === "yes";
}

const STATUS_BY_WORDS: [RegExp, StatusKey][] = [
    [/no pr data/i, "no-pr-data"],
    [/closed without merge/i, "closed-without-merge"],
    [/waiting on maintainer/i, "waiting-on-maintainer"],
    [/follow-up/i, "follow-up"],
    [/changes requested/i, "changes-requested"],
    [/inactive/i, "inactive"],
    [/stuck/i, "stuck"],
    [/merged/i, "merged"],
];

export function statusFromCell(value: string | undefined): StatusKey | null {
    const v = (value ?? "").trim();
    return STATUS_BY_WORDS.find(([pattern]) => pattern.test(v))?.[1] ?? null;
}

const PRIORITIES: Priority[] = ["Critical", "High", "Medium", "Low", "Completed"];

function priorityFromCell(value: string | undefined): Priority | null {
    const v = (value ?? "").trim();
    return PRIORITIES.find((p) => p.toLowerCase() === v.toLowerCase()) ?? null;
}

function gradeFromCell(value: string | undefined): Grade | null {
    const v = (value ?? "").trim().toUpperCase();
    return v === "A" || v === "B" || v === "C" || v === "D" ? v : null;
}

function prStateFromCell(value: string | undefined): PRState | null {
    const v = (value ?? "").trim().toLowerCase();
    return v === "merged" || v === "open" || v === "closed" ? v : null;
}

/** Handles are matched case-insensitively; GitHub treats them that way too. */
const key = (github: string) => github.trim().toLowerCase();

export function parseSheetExport(raw: string): ParseResult {
    const sheets = splitSheets(raw);
    const warnings: string[] = [];

    for (const required of ["Students", "Monthly Progress"]) {
        if (!sheets[required]) throw new Error(`The export has no "${required}" tab, so it cannot be imported.`);
    }

    const snapshotLine = /Cohort snapshot:\s*(\d{1,2}\s+[A-Za-z]+\s+\d{4})/.exec(sheets["Dashboard"] ?? "");
    const notesLine = /Snapshot date,(.+)/.exec(sheets["Notes & Method"] ?? "");
    const snapshotDate = parseLongDate(snapshotLine?.[1] ?? notesLine?.[1] ?? "");
    if (!snapshotDate) throw new Error("Could not find a snapshot date (expected 'Cohort snapshot: 13 November 2026').");

    const progress = new Map(
        parseCsvRecords(sheets["Monthly Progress"])
            .filter((r) => r["GitHub Username"])
            .map((r) => [key(r["GitHub Username"]), r]),
    );
    const gsoc = new Map(
        parseCsvRecords(sheets["GSoC Shortlist"] ?? "")
            .filter((r) => r["GitHub Username"])
            .map((r) => [key(r["GitHub Username"]), r]),
    );

    const prsByStudent = new Map<string, TrackerPR[]>();
    for (const r of parseCsvRecords(sheets["All PRs"] ?? "")) {
        const handle = key(r["GitHub Username"] ?? "");
        const state = prStateFromCell(r["State"]);
        const number = count(r["PR #"]);
        const url = (r["PR link"] ?? "").trim();
        if (!handle || !state || number === null || !/^https:\/\/github\.com\//.test(url)) {
            if (handle) warnings.push(`Skipped an unreadable PR row for ${handle} (#${r["#"] ?? "?"}).`);
            continue;
        }
        const list = prsByStudent.get(handle) ?? [];
        // The same PR can appear twice if the export is concatenated twice.
        if (list.some((p) => p.url === url)) continue;
        list.push({
            repo: r["Repo"] ?? "",
            number,
            title: r["Title"] ?? "",
            state,
            createdAt: isoDate(r["Created"]),
            closedAt: isoDate(r["Merged / Closed on"]),
            lastUpdate: isoDate(r["Last update"]),
            waitingDays: count(r["Waiting days"]),
            blocker: text(r["Blocker"]),
            credible: yes(r["Credible repo"]),
            teaching: yes(r["Teaching repo"]),
            approved: yes(r["Approved"]),
            url,
        });
        prsByStudent.set(handle, list);
    }

    const appreciationByStudent = new Map<string, TrackerAppreciation[]>();
    for (const r of parseCsvRecords(sheets["Mentor Appreciation"] ?? "")) {
        const handle = key(r["GitHub Username"] ?? "");
        // Greeting bots are not appreciation; the sheet's own counts leave them out too.
        if (!handle || /template|automated/i.test(r["Type"] ?? "")) continue;
        const list = appreciationByStudent.get(handle) ?? [];
        const url = (r["PR link"] ?? "").trim();
        const comment = (r["Comment (verbatim)"] ?? "").trim();
        if (list.some((a) => a.url === url && a.comment === comment)) continue;
        list.push({
            repo: r["Repo"] ?? "",
            prNumber: count(r["PR #"]),
            prTitle: r["PR title"] ?? "",
            reviewer: r["Mentor / reviewer"] ?? "",
            reviewerRole: r["Role"] ?? "",
            date: isoDate(r["Date"]),
            type: r["Type"] ?? "",
            comment,
            url,
        });
        appreciationByStudent.set(handle, list);
    }

    const students: TrackerStudent[] = [];
    const seen = new Set<string>();

    for (const r of parseCsvRecords(sheets["Students"])) {
        const github = (r["GitHub Username"] ?? "").trim();
        if (!github) continue;
        const handle = key(github);
        if (seen.has(handle)) {
            warnings.push(`Duplicate handle "${github}" in Students; the first row was kept.`);
            continue;
        }
        seen.add(handle);

        const p = progress.get(handle);
        const g = gsoc.get(handle);
        const status = statusFromCell(p?.["Status"]) ?? statusFromCell(g?.["Status"]);
        if (!status) {
            warnings.push(`No readable status for ${github}; treated as "No PR data".`);
        }
        const resolvedStatus: StatusKey = status ?? "no-pr-data";
        const prs = (prsByStudent.get(handle) ?? []).sort((a, b) => (b.createdAt ?? "").localeCompare(a.createdAt ?? ""));

        const total = count(r["Total PRs"]) ?? 0;
        const open = count(r["Open"]) ?? 0;
        const merged = count(r["Merged"]) ?? 0;
        const closed = count(r["Closed (unmerged)"]) ?? 0;
        if (open + merged + closed !== total) {
            warnings.push(`${github}: open + merged + closed (${open + merged + closed}) does not equal total PRs (${total}).`);
        }

        students.push({
            github,
            name: (r["Student Name"] ?? "").trim() || github,
            snapshotDate,
            status: resolvedStatus,
            statusLabel: STATUS_LABELS[resolvedStatus],
            priority: priorityFromCell(p?.["Priority"]) ?? priorityFromCell(g?.["Priority"]) ?? "Medium",
            grade: gradeFromCell(r["PR Grade"]),
            gsocReadiness: (r["GSoC Readiness"] ?? "").trim(),
            gsocRank: count(g?.["Rank"]),
            gsocScore: count(g?.["Score"]),
            gsocNote: text(g?.["Readiness note"]),
            totals: {
                total,
                open,
                merged,
                closed,
                credibleMerges: count(r["Credible merges"]) ?? 0,
                credibleOpen: count(r["Credible open PRs"]) ?? 0,
                mergeSuccessPct: percent(r["Merge success % (of resolved)"]),
                titleHygienePct: percent(r["PR title hygiene %"]),
                approvals: count(r["PR approvals"]) ?? 0,
                reviewFeedbackHandled: count(r["Review feedback handled"]) ?? 0,
                projects: count(r["Projects count"]) ?? 0,
            },
            repos: (r["Projects / repos worked in"] ?? "")
                .split("\n")
                .map((s) => s.trim())
                .filter(Boolean),
            lastStudentActivity: isoDate(r["Last student activity"]),
            daysSinceActivity: count(r["Days since student activity"]),
            daysSinceMaintainer: count(r["Days since maintainer response"]),
            waitingDays: count(r["Waiting days (primary PR)"]),
            blocker: text(r["Primary blocker"]),
            recommendation: text(r["Mentor recommendation"]),
            suggestedMessage: text(r["Suggested message"]),
            progress: {
                prevTotal: count(p?.["Total PRs (31 Oct)"]) ?? 0,
                prevMerged: count(p?.["Merged (31 Oct)"]) ?? 0,
                prevGrade: gradeFromCell(p?.["Grade (prev)"]),
                gradeChange: (p?.["Grade change"] ?? "").trim(),
                summary: (p?.["Progress summary"] ?? "").trim(),
            },
            prs,
            appreciation: (appreciationByStudent.get(handle) ?? []).sort((a, b) => (b.date ?? "").localeCompare(a.date ?? "")),
            syncedAt: null,
            syncError: null,
        });
    }

    const known = new Set(students.map((s) => key(s.github)));
    for (const handle of new Set([...prsByStudent.keys(), ...appreciationByStudent.keys()])) {
        if (!known.has(handle)) warnings.push(`PR or appreciation rows for "${handle}" match no student and were dropped.`);
    }

    return { snapshotDate, students, warnings };
}
