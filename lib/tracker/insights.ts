import { asOfDate, buildEvents, daysBetween, progressDirection, resolveRange, type DirectionResult } from "./metrics";
import { byKind, currentWork, recordEvents, type TrackerRecord } from "./records";
import type { TrackerStudent } from "./types";

/**
 * Mentor insights: who may need a reply, a nudge or a thank-you. Each one says
 * why it fired and what to do, in hedged words, because the data is public PR
 * activity and a quiet student may simply be working somewhere we cannot see.
 */
export type InsightKind =
    | "waiting-on-review"
    | "changes-unaddressed"
    | "inactive"
    | "declining"
    | "strong-progress"
    | "deserves-appreciation"
    | "no-activity"
    | "blocked-task"
    | "help-requested";

export interface Insight {
    kind: InsightKind;
    github: string;
    name: string;
    /** Why this fired, naming the numbers. */
    reason: string;
    /** What a mentor could do about it. */
    action: string;
    /** "attention" needs a human soon; "positive" is worth a thank-you. */
    tone: "attention" | "positive";
    /** Higher sorts first within a tone. */
    weight: number;
}

export const INSIGHT_TITLES: Record<InsightKind, string> = {
    "waiting-on-review": "Pull requests waiting for review",
    "changes-unaddressed": "Changes requested, not addressed",
    inactive: "Quiet for a long time",
    declining: "Activity dropping",
    "strong-progress": "Making strong progress",
    "deserves-appreciation": "Deserve appreciation",
    "no-activity": "No public pull request yet",
    "blocked-task": "Blocked tasks",
    "help-requested": "Asked for help",
};

export const WAITING_REVIEW_DAYS = 5;
export const INACTIVE_DAYS = 30;
const RECENT_WIN_DAYS = 14;

export function insightsFor(s: TrackerStudent, records: TrackerRecord[] = []): Insight[] {
    const out: Insight[] = [];
    const base = { github: s.github, name: s.name };
    const asOf = asOfDate(s);
    const range = resolveRange("1m", asOf);
    const dir: DirectionResult | null = range ? progressDirection(buildEvents(s, recordEvents(records)), range) : null;
    const first = s.name.split(" ")[0] || s.name;

    const work = currentWork(records, asOf);
    const blocked = byKind(records, "task").filter((t) => t.status === "blocked");
    if (blocked.length > 0) {
        const oldest = blocked.reduce((a, b) => (a.assignedAt <= b.assignedAt ? a : b));
        out.push({ ...base, kind: "blocked-task", tone: "attention", weight: 3.5,
            reason: `This may need attention because "${oldest.title}" is marked blocked${oldest.blockers ? ` (${oldest.blockers})` : ""}${work.overdue ? ` and ${work.overdue} task${work.overdue === 1 ? " is" : "s are"} overdue` : ""}.`,
            action: "Ask what is in the way and whether another mentor or maintainer can unblock it." });
    }
    const latestReview = byKind(records, "review")[0];
    if (latestReview?.helpNeeded) {
        out.push({ ...base, kind: "help-requested", tone: "attention", weight: 3,
            reason: `In the weekly review for ${latestReview.weekStart}, ${first} asked for help: "${latestReview.helpNeeded.slice(0, 120)}".`,
            action: "Reply to the request, or pair them with someone who has done this before." });
    }

    if (s.totals.total === 0) {
        out.push({ ...base, kind: "no-activity", tone: "attention", weight: 1,
            reason: "This may need attention because no public pull request is on record. They could be working privately or not have started.",
            action: `Ask ${first} which issue they picked up, or assign one small starter issue.` });
        return out;
    }

    if (s.status === "changes-requested") {
        out.push({ ...base, kind: "changes-unaddressed", tone: "attention", weight: 3 + (s.waitingDays ?? 0) / 100,
            reason: `A maintainer asked ${first} for changes${s.waitingDays !== null ? ` and the PR has been waiting ${s.waitingDays} days` : ""}. The ball may be with the student.`,
            action: "Sit with them, walk through the requested changes and agree a short deadline." });
    } else if (s.totals.open > 0 && s.waitingDays !== null && s.waitingDays >= WAITING_REVIEW_DAYS && s.status !== "inactive") {
        out.push({ ...base, kind: "waiting-on-review", tone: "attention", weight: 2 + s.waitingDays / 100,
            reason: `${first} has had a pull request waiting ${s.waitingDays} days${s.daysSinceMaintainer === null ? " with no maintainer reply on record" : ""}.`,
            action: "Post a polite nudge, or consider routing it to another maintainer." });
    }

    if (s.daysSinceActivity !== null && s.daysSinceActivity >= INACTIVE_DAYS) {
        out.push({ ...base, kind: "inactive", tone: "attention", weight: 2.5 + Math.min(s.daysSinceActivity, 200) / 1000,
            reason: `This may need attention because the last PR was opened ${s.daysSinceActivity} days before the data date. They might be on a break.`,
            action: `Check in directly: find out whether ${first} wants to continue, and reassign if not.` });
    } else if (dir?.direction === "declining") {
        out.push({ ...base, kind: "declining", tone: "attention", weight: 1.5,
            reason: `${dir.explanation}`,
            action: "A quick conversation will tell you whether this is a break, a hard task or a blocker." });
    }

    const recentCredible = s.prs.filter(
        (p) => p.state === "merged" && p.credible && p.closedAt && daysBetween(p.closedAt.slice(0, 10), asOf) <= RECENT_WIN_DAYS && daysBetween(p.closedAt.slice(0, 10), asOf) >= 0,
    );
    if (recentCredible.length > 0) {
        out.push({ ...base, kind: "deserves-appreciation", tone: "positive", weight: 2 + recentCredible.length,
            reason: `${first} merged ${recentCredible.length} PR${recentCredible.length === 1 ? "" : "s"} into credible repositories in the last ${RECENT_WIN_DAYS} days.`,
            action: "Say thank you in the group and line up the next, slightly larger issue." });
    }
    if (dir?.direction === "improving" && dir.current >= 3) {
        out.push({ ...base, kind: "strong-progress", tone: "positive", weight: 1 + dir.current / 100,
            reason: dir.explanation,
            action: "Worth recognising, and a good moment to suggest a stretch goal." });
    }
    return out;
}

/** All insights across the cohort, attention first, then by weight. */
export function cohortInsights(students: TrackerStudent[], records: Map<string, TrackerRecord[]> = new Map()): Insight[] {
    return students
        .flatMap((s) => insightsFor(s, records.get(s.github) ?? []))
        .sort((a, b) => (a.tone === b.tone ? b.weight - a.weight : a.tone === "attention" ? -1 : 1));
}

export function groupInsights(all: Insight[]): { kind: InsightKind; items: Insight[] }[] {
    const groups = new Map<InsightKind, Insight[]>();
    for (const i of all) groups.set(i.kind, [...(groups.get(i.kind) ?? []), i]);
    return [...groups].map(([kind, items]) => ({ kind, items }));
}
