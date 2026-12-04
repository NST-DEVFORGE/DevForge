import { z } from "zod";
import { addDays, dayNum, isIsoDate, weekStart, type ActivityEvent } from "./metrics";

/**
 * Mentor-entered records, stored apart from the synced PR cache so a GitHub
 * sync can never overwrite them. One collection holds every kind; `kind`
 * says which fields apply. Everything here is pure (validation + helpers);
 * Firestore access lives in records-store.ts.
 */

export const TASK_STATUSES = ["planned", "in-progress", "blocked", "in-review", "done"] as const;
export const DIFFICULTIES = ["easy", "medium", "hard"] as const;
export const NOTE_TYPES = [
    "learned", "difficult-problem", "technical-skill", "communication", "teamwork", "initiative", "problem-solving",
    "handling-feedback", "helped-others", "research", "challenge", "overcame-challenge", "mentor-observation", "student-reflection",
] as const;
export const BADGES = [
    "first-pull-request", "first-merged-pull-request", "consistent-contributor", "documentation-champion", "bug-finder",
    "helpful-reviewer", "community-contributor", "mentors-choice", "open-source-streak", "issue-resolution-leader", "general",
] as const;
export const CONTEXT_TYPES = ["approved-leave", "research", "non-code-contribution", "external-project", "personal-circumstances"] as const;

export type TaskStatus = (typeof TASK_STATUSES)[number];
export type NoteType = (typeof NOTE_TYPES)[number];
export type Badge = (typeof BADGES)[number];
export type ContextType = (typeof CONTEXT_TYPES)[number];

export const TASK_STATUS_LABELS: Record<TaskStatus, string> = {
    planned: "Planned", "in-progress": "Working on it", blocked: "Blocked", "in-review": "In review", done: "Done",
};
export const NOTE_TYPE_LABELS: Record<NoteType, string> = {
    learned: "What they learned", "difficult-problem": "Difficult problem solved", "technical-skill": "Technical skill improved",
    communication: "Communication", teamwork: "Teamwork", initiative: "Initiative", "problem-solving": "Problem-solving",
    "handling-feedback": "Handling feedback", "helped-others": "Helped other contributors", research: "Research completed",
    challenge: "Challenge faced", "overcame-challenge": "How they overcame it", "mentor-observation": "Mentor observation", "student-reflection": "Student reflection",
};
export const BADGE_LABELS: Record<Badge, string> = {
    "first-pull-request": "First Pull Request", "first-merged-pull-request": "First Merged Pull Request", "consistent-contributor": "Consistent Contributor",
    "documentation-champion": "Documentation Champion", "bug-finder": "Bug Finder", "helpful-reviewer": "Helpful Reviewer",
    "community-contributor": "Community Contributor", "mentors-choice": "Mentor’s Choice", "open-source-streak": "Open Source Streak",
    "issue-resolution-leader": "Issue Resolution Leader", general: "Appreciation",
};
export const CONTEXT_LABELS: Record<ContextType, string> = {
    "approved-leave": "Approved leave", research: "Research work", "non-code-contribution": "Non-code contribution",
    "external-project": "External project work", "personal-circumstances": "Health or personal circumstances",
};

/* ---------- validation ---------- */

const text = (max: number) => z.string().trim().max(max);
const required = (max: number) => z.string().trim().min(1, "Required").max(max);
const optionalText = (max: number) => text(max).default("");
const date = z.string().refine(isIsoDate, "Use a real date, yyyy-mm-dd");
/** Only http(s): a stored `javascript:` link would run when a mentor clicks it. */
const url = z.string().trim().max(500).refine((v) => v === "" || /^https?:\/\/[^\s]+$/i.test(v), "Must be an http(s) link").default("");

const base = { github: z.string().trim().min(1).max(39) };

export const taskInput = z.object({
    ...base,
    kind: z.literal("task"),
    title: required(140),
    repo: optionalText(100),
    issueNumber: z.number().int().positive().max(10_000_000).nullable().default(null),
    issueUrl: url,
    description: optionalText(2000),
    difficulty: z.enum(DIFFICULTIES),
    status: z.enum(TASK_STATUSES),
    assignedAt: date,
    dueDate: date.nullable().default(null),
    blockers: optionalText(1000),
    nextAction: optionalText(500),
}).refine((t) => !t.dueDate || t.dueDate >= t.assignedAt, { message: "Due date cannot be before the assigned date", path: ["dueDate"] });

export const noteInput = z.object({
    ...base,
    kind: z.literal("note"),
    noteType: z.enum(NOTE_TYPES),
    text: required(2000),
    /** "mentors" stays private; "student" is for the student view to show once it exists. */
    visibility: z.enum(["mentors", "student"]).default("mentors"),
    relatedTask: optionalText(80),
});

export const appreciationInput = z.object({
    ...base,
    kind: z.literal("appreciation"),
    title: required(120),
    reason: required(1000),
    badge: z.enum(BADGES).default("general"),
    sourceUrl: url,
    date,
});

export const reviewInput = z.object({
    ...base,
    kind: z.literal("review"),
    weekStart: date.refine((d) => weekStart(d) === d, "Week must start on a Monday"),
    completed: optionalText(2000),
    inProgress: optionalText(2000),
    learned: optionalText(2000),
    difficult: optionalText(2000),
    helpNeeded: optionalText(1000),
    nextWeek: optionalText(2000),
    blockers: optionalText(1000),
    confidence: z.number().int().min(1).max(5),
    hours: z.number().min(0).max(80).nullable().default(null),
    mentorFeedback: optionalText(2000),
});

export const contextInput = z.object({
    ...base,
    kind: z.literal("context"),
    contextType: z.enum(CONTEXT_TYPES),
    startDate: date,
    endDate: date,
    text: optionalText(1000),
}).refine((c) => c.startDate <= c.endDate, { message: "End date cannot be before the start date", path: ["endDate"] })
  .refine((c) => dayNum(c.endDate) - dayNum(c.startDate) < 370, { message: "A single entry can cover at most a year", path: ["endDate"] });

export const recordInput = z.discriminatedUnion("kind", [taskInput, noteInput, appreciationInput, reviewInput, contextInput]);
export type RecordInput = z.infer<typeof recordInput>;

export type TrackerRecord = RecordInput & {
    id: string;
    /** USN of the member who wrote it; mentors can only change their own. */
    authorUsn: string;
    authorName: string;
    createdAt: string;
    updatedAt: string;
    /** Set when a task first becomes "done"; cleared if it is reopened. */
    completedAt?: string | null;
    dedupeKey: string;
};

/* ---------- helpers ---------- */

/** What makes two records the same record. Used to refuse double entry. */
export function dedupeKey(r: RecordInput): string {
    const norm = (s: string) => s.trim().toLowerCase().replace(/\s+/g, " ");
    switch (r.kind) {
        case "task": return `task|${norm(r.repo)}|${r.issueNumber ?? ""}|${norm(r.title)}|${r.assignedAt}`;
        case "note": return `note|${r.noteType}|${norm(r.text)}`;
        case "appreciation": return `appreciation|${r.date}|${norm(r.title)}`;
        case "review": return `review|${r.weekStart}`;
        case "context": return `context|${r.contextType}|${r.startDate}|${r.endDate}`;
    }
}

export const byKind = <K extends TrackerRecord["kind"]>(records: TrackerRecord[], kind: K) =>
    records.filter((r): r is Extract<TrackerRecord, { kind: K }> => r.kind === kind);

/** Every day covered by a mentor-recorded leave or context entry, for the consistency score. */
export function excusedDays(records: TrackerRecord[]): string[] {
    const days = new Set<string>();
    for (const c of byKind(records, "context")) {
        const len = dayNum(c.endDate) - dayNum(c.startDate);
        for (let i = 0; i <= len && i < 370; i++) days.add(addDays(c.startDate, i));
    }
    return [...days];
}

/** Records as timeline events, so notes, tasks and reviews sit beside PRs. */
export function recordEvents(records: TrackerRecord[]): ActivityEvent[] {
    const out: ActivityEvent[] = [];
    for (const r of records) {
        const link = `record:${r.id}`;
        switch (r.kind) {
            case "task":
                if (r.status === "done" && r.completedAt) out.push({ date: r.completedAt.slice(0, 10), kind: "task_completed", title: r.title, detail: [r.repo, r.issueNumber ? `#${r.issueNumber}` : ""].filter(Boolean).join(""), url: r.issueUrl || link });
                break;
            case "appreciation":
                out.push({ date: r.date, kind: "appreciation", title: `${BADGE_LABELS[r.badge]}: ${r.title}`, detail: `${r.reason.slice(0, 100)} · from ${r.authorName}`, url: r.sourceUrl || link });
                break;
            case "review":
                out.push({ date: addDays(r.weekStart, 6), kind: "weekly_review", title: `Weekly review (confidence ${r.confidence}/5)`, detail: r.blockers ? `Blockers: ${r.blockers.slice(0, 100)}` : "No blockers reported", url: link });
                break;
            case "note":
                if (r.noteType === "mentor-observation") out.push({ date: r.createdAt.slice(0, 10), kind: "mentor_note", title: NOTE_TYPE_LABELS[r.noteType], detail: r.text.slice(0, 140), url: link });
                break;
            case "context":
                break;
        }
    }
    return out.filter((e) => isIsoDate(e.date));
}

export interface CurrentWork {
    task: Extract<TrackerRecord, { kind: "task" }> | null;
    open: number;
    overdue: number;
    blocked: number;
}

/** The task a mentor should see first: blocked, then in progress, then the rest, newest assigned first. */
export function currentWork(records: TrackerRecord[], today: string): CurrentWork {
    const open = byKind(records, "task").filter((t) => t.status !== "done");
    const rank: Record<TaskStatus, number> = { blocked: 0, "in-progress": 1, "in-review": 2, planned: 3, done: 4 };
    const sorted = [...open].sort((a, b) => rank[a.status] - rank[b.status] || b.assignedAt.localeCompare(a.assignedAt));
    return {
        task: sorted[0] ?? null,
        open: open.length,
        overdue: open.filter((t) => t.dueDate !== null && t.dueDate < today).length,
        blocked: open.filter((t) => t.status === "blocked").length,
    };
}
