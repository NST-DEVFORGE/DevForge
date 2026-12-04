import { addDays, consistencyScore, inRange, progressDirection, type ActivityEvent, type DateRange, type DirectionResult } from "./metrics";
import { byKind, TASK_STATUS_LABELS, type TrackerRecord } from "./records";
import type { TrackerStudent } from "./types";

/**
 * The automatic weekly summary for one Monday-to-Sunday week: what was
 * finished, what is still going, what slipped, and what to do next. Built from
 * the same events and records as everything else, so it cannot disagree.
 */
export interface WeeklySummary {
    week: DateRange;
    completed: string[];
    ongoing: string[];
    missedGoals: string[];
    newContributions: string[];
    blockers: string[];
    progress: DirectionResult;
    /** Consistency over the four weeks ending this week, minus the four before. `null` when either is unscored. */
    consistencyChange: number | null;
    nextSteps: string[];
}

export function weeklySummary(s: TrackerStudent, records: TrackerRecord[], events: ActivityEvent[], weekStart: string, excused: string[] = [], asOf?: string): WeeklySummary {
    const week: DateRange = { start: weekStart, end: addDays(weekStart, 6) };
    /** A due date only counts as missed once it has passed; a week still in progress has later days to go. */
    const today = asOf ?? week.end;
    const inside = inRange(events, week);
    const tasks = byKind(records, "task");
    const review = byKind(records, "review").find((r) => r.weekStart === weekStart) ?? null;

    const completed = [
        ...inside.filter((e) => e.kind === "pr_merged").map((e) => `Merged: ${e.title}`),
        ...inside.filter((e) => e.kind === "task_completed").map((e) => `Task done: ${e.title}`),
    ];
    const ongoing = [
        ...tasks.filter((t) => t.status !== "done" && t.assignedAt <= week.end).map((t) => `${t.title} (${TASK_STATUS_LABELS[t.status].toLowerCase()})`),
        ...s.prs.filter((p) => p.state === "open" && p.createdAt && p.createdAt <= week.end).map((p) => `Open PR: ${p.title}`),
    ];
    const missedGoals = tasks
        .filter((t) => t.dueDate !== null && t.dueDate >= week.start && t.dueDate <= week.end && t.dueDate < today && !(t.status === "done" && t.completedAt && t.completedAt.slice(0, 10) <= t.dueDate))
        .map((t) => `${t.title} was due ${t.dueDate}`);
    const blockers = [
        ...tasks.filter((t) => t.status === "blocked" && t.blockers).map((t) => `${t.title}: ${t.blockers}`),
        ...(review?.blockers ? [`Weekly review: ${review.blockers}`] : []),
    ];

    const progress = progressDirection(events, week);
    const mine = (range: DateRange) => consistencyScore(events, range, excused)?.score ?? null;
    const now = mine({ start: addDays(week.end, -27), end: week.end });
    const before = mine({ start: addDays(week.end, -55), end: addDays(week.end, -28) });

    const nextSteps: string[] = [];
    if (review?.helpNeeded) nextSteps.push(`Follow up on the help asked for: ${review.helpNeeded}`);
    if (blockers.length) nextSteps.push("Talk through the blockers above and unblock or reassign.");
    if (missedGoals.length) nextSteps.push("Agree a new date for the missed goals, or drop them if priorities changed.");
    if (review === null) nextSteps.push("No weekly review was recorded for this week; ask for one.");
    if (nextSteps.length === 0) nextSteps.push("Nothing urgent. Confirm next week's plan.");

    return { week, completed, ongoing, missedGoals, newContributions: inside.filter((e) => e.kind === "pr_opened").map((e) => e.title), blockers, progress, consistencyChange: now !== null && before !== null ? now - before : null, nextSteps };
}
