"use client";

import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { CalendarClock, CheckCircle2, Pencil, Plus, Trash2, TriangleAlert, X } from "lucide-react";
import { formatDate } from "@/lib/tracker/format";
import {
    BADGES, BADGE_LABELS, CONTEXT_LABELS, CONTEXT_TYPES, DIFFICULTIES, NOTE_TYPES, NOTE_TYPE_LABELS, TASK_STATUSES, TASK_STATUS_LABELS,
    type TrackerRecord,
} from "@/lib/tracker/records";
import type { WeeklySummary } from "@/lib/tracker/weekly";

type Kind = TrackerRecord["kind"];
type Values = Record<string, string>;

interface Field {
    name: string;
    label: string;
    type: "text" | "textarea" | "date" | "number" | "select";
    required?: boolean;
    options?: readonly (readonly [string, string])[];
    hint?: string;
}

const opts = <T extends string>(values: readonly T[], labels?: Record<T, string>) => values.map((v) => [v, labels?.[v] ?? v] as const);

const FIELDS: Record<Kind, Field[]> = {
    task: [
        { name: "title", label: "Task or issue title", type: "text", required: true },
        { name: "repo", label: "Repository (owner/name)", type: "text" },
        { name: "issueNumber", label: "Issue number", type: "number" },
        { name: "issueUrl", label: "Issue link", type: "text", hint: "Must start with https://" },
        { name: "description", label: "Description", type: "textarea" },
        { name: "difficulty", label: "Difficulty", type: "select", required: true, options: opts(DIFFICULTIES, { easy: "Easy", medium: "Medium", hard: "Hard" }) },
        { name: "status", label: "Status", type: "select", required: true, options: opts(TASK_STATUSES, TASK_STATUS_LABELS) },
        { name: "assignedAt", label: "Assigned on", type: "date", required: true },
        { name: "dueDate", label: "Expected by", type: "date" },
        { name: "blockers", label: "Blockers", type: "textarea" },
        { name: "nextAction", label: "Next action", type: "text" },
    ],
    note: [
        { name: "noteType", label: "Type of note", type: "select", required: true, options: opts(NOTE_TYPES, NOTE_TYPE_LABELS) },
        { name: "text", label: "Note", type: "textarea", required: true },
        { name: "visibility", label: "Who can see it", type: "select", required: true, options: [["mentors", "Mentors only"], ["student", "Mentors and the student"]], hint: "The student view is not built yet, so nothing is shown to students today." },
    ],
    appreciation: [
        { name: "title", label: "Title", type: "text", required: true },
        { name: "reason", label: "Why they deserve it", type: "textarea", required: true },
        { name: "badge", label: "Badge", type: "select", required: true, options: opts(BADGES, BADGE_LABELS) },
        { name: "sourceUrl", label: "Link to the work", type: "text" },
        { name: "date", label: "Date", type: "date", required: true },
    ],
    review: [
        { name: "weekStart", label: "Week starting (Monday)", type: "date", required: true },
        { name: "completed", label: "Completed this week", type: "textarea" },
        { name: "inProgress", label: "In progress", type: "textarea" },
        { name: "learned", label: "What was learned", type: "textarea" },
        { name: "difficult", label: "What was difficult", type: "textarea" },
        { name: "helpNeeded", label: "Help needed", type: "textarea" },
        { name: "nextWeek", label: "Plan for next week", type: "textarea" },
        { name: "blockers", label: "Blockers", type: "textarea" },
        { name: "confidence", label: "Confidence", type: "select", required: true, options: [["1", "1 – lost"], ["2", "2 – unsure"], ["3", "3 – okay"], ["4", "4 – good"], ["5", "5 – very confident"]] },
        { name: "hours", label: "Hours or sessions", type: "number" },
        { name: "mentorFeedback", label: "Mentor feedback", type: "textarea" },
    ],
    context: [
        { name: "contextType", label: "What happened", type: "select", required: true, options: opts(CONTEXT_TYPES, CONTEXT_LABELS), hint: "These days are left out of the consistency score." },
        { name: "startDate", label: "From", type: "date", required: true },
        { name: "endDate", label: "To", type: "date", required: true },
        { name: "text", label: "Detail (optional)", type: "textarea" },
    ],
};

const KIND_LABELS: Record<Kind, string> = { task: "Task", note: "Note", appreciation: "Appreciation", review: "Weekly review", context: "Leave / context" };
const NUMERIC = new Set(["issueNumber", "confidence", "hours"]);
const NULLABLE = new Set(["issueNumber", "hours", "dueDate"]);

export function defaults(kind: Kind, today: string, monday: string): Values {
    switch (kind) {
        case "task": return { difficulty: "medium", status: "planned", assignedAt: today };
        case "note": return { noteType: "learned", visibility: "mentors" };
        case "appreciation": return { badge: "general", date: today };
        case "review": return { weekStart: monday, confidence: "3" };
        case "context": return { contextType: "approved-leave", startDate: today, endDate: today };
    }
}

/** Form strings → the JSON the API validates. Blank optional numbers and dates become null. */
export function toPayload(kind: Kind, github: string, values: Values): Record<string, unknown> {
    const out: Record<string, unknown> = { github, kind };
    for (const f of FIELDS[kind]) {
        const raw = (values[f.name] ?? "").trim();
        if (raw === "" && NULLABLE.has(f.name)) out[f.name] = null;
        else if (NUMERIC.has(f.name)) out[f.name] = raw === "" ? undefined : Number(raw);
        else out[f.name] = raw;
    }
    return out;
}

const fromRecord = (r: TrackerRecord): Values =>
    Object.fromEntries(FIELDS[r.kind].map((f) => [f.name, String((r as unknown as Record<string, unknown>)[f.name] ?? "")]));

function summary(r: TrackerRecord): { title: string; sub: string; date: string } {
    switch (r.kind) {
        case "task": return { title: r.title, sub: `${TASK_STATUS_LABELS[r.status]} · ${r.difficulty}${r.dueDate ? ` · due ${formatDate(r.dueDate)}` : ""}${r.blockers ? ` · blocked: ${r.blockers}` : ""}`, date: r.assignedAt };
        case "note": return { title: NOTE_TYPE_LABELS[r.noteType], sub: r.text, date: r.createdAt.slice(0, 10) };
        case "appreciation": return { title: `${BADGE_LABELS[r.badge]}: ${r.title}`, sub: r.reason, date: r.date };
        case "review": return { title: `Week of ${formatDate(r.weekStart)} (confidence ${r.confidence}/5)`, sub: [r.completed && `Done: ${r.completed}`, r.blockers && `Blockers: ${r.blockers}`, r.helpNeeded && `Needs: ${r.helpNeeded}`].filter(Boolean).join(" · ") || "No details", date: r.weekStart };
        case "context": return { title: CONTEXT_LABELS[r.contextType], sub: r.text || `${formatDate(r.startDate)} to ${formatDate(r.endDate)}`, date: r.startDate };
    }
}

interface Props {
    github: string;
    /** Records API; defaults to the real, signed-in one. */
    endpoint?: string;
    records: TrackerRecord[];
    today: string;
    monday: string;
    weekly: WeeklySummary;
    currentTask: Extract<TrackerRecord, { kind: "task" }> | null;
    counts: { open: number; overdue: number; blocked: number };
}

const input = "mt-1 w-full bg-neutral-900 border border-white/10 rounded-lg px-3 py-2 text-sm text-white focus:outline-none focus:border-cyan-400/60";

function List({ title, items }: { title: string; items: string[] }) {
    return (
        <div>
            <dt className="text-neutral-500">{title}</dt>
            <dd>{items.length === 0 ? <span className="text-neutral-500">None</span> : <ul className="list-disc ml-4 text-neutral-200">{items.slice(0, 5).map((i) => <li key={i}>{i}</li>)}{items.length > 5 && <li className="list-none text-neutral-500">and {items.length - 5} more</li>}</ul>}</dd>
        </div>
    );
}

export function RecordsPanel({ github, endpoint = "/api/admin/tracker/records", records, today, monday, weekly, currentTask, counts }: Props) {
    const router = useRouter();
    const [kind, setKind] = useState<Kind>("task");
    const [values, setValues] = useState<Values>(defaults("task", today, monday));
    const [editing, setEditing] = useState<string | null>(null);
    const [open, setOpen] = useState(false);
    const [busy, setBusy] = useState(false);
    const [confirming, setConfirming] = useState<string | null>(null);
    const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);

    function start(k: Kind, record?: TrackerRecord) {
        setKind(k);
        setValues(record ? fromRecord(record) : defaults(k, today, monday));
        setEditing(record?.id ?? null);
        setOpen(true);
        setMessage(null);
    }

    async function call(method: string, url: string, body?: unknown): Promise<{ ok: boolean; message?: string }> {
        try {
            const res = await fetch(url, { method, headers: body ? { "Content-Type": "application/json" } : undefined, body: body ? JSON.stringify(body) : undefined });
            return await res.json().catch(() => ({ ok: false, message: `Request failed (${res.status}).` }));
        } catch {
            return { ok: false, message: "Could not reach the server. Check your connection and try again." };
        }
    }

    async function submit(e: FormEvent) {
        e.preventDefault();
        setBusy(true);
        const payload = toPayload(kind, github, values);
        const res = await call(editing ? "PUT" : "POST", endpoint, editing ? { ...payload, id: editing } : payload);
        setBusy(false);
        if (res.ok) {
            setMessage({ ok: true, text: editing ? "Saved." : "Added." });
            setOpen(false);
            setEditing(null);
            router.refresh();
        } else setMessage({ ok: false, text: res.message ?? "Something went wrong." });
    }

    async function remove(id: string) {
        setBusy(true);
        const res = await call("DELETE", `${endpoint}?id=${encodeURIComponent(id)}`);
        setBusy(false);
        setConfirming(null);
        setMessage(res.ok ? { ok: true, text: "Deleted." } : { ok: false, text: res.message ?? "Could not delete." });
        if (res.ok) router.refresh();
    }

    return (
        <div className="space-y-8">
            <section aria-labelledby="current-work" className="glass rounded-2xl p-5 space-y-3">
                <h2 id="current-work" className="font-bold">Current work</h2>
                {currentTask ? (
                    <>
                        <p className="text-lg text-white">{currentTask.title}</p>
                        <dl className="grid sm:grid-cols-2 gap-x-6 gap-y-2 text-sm">
                            <div><dt className="text-neutral-500">Repository</dt><dd>{currentTask.repo || "—"}{currentTask.issueNumber ? ` #${currentTask.issueNumber}` : ""}</dd></div>
                            <div><dt className="text-neutral-500">Status</dt><dd>{TASK_STATUS_LABELS[currentTask.status]} · {currentTask.difficulty}</dd></div>
                            <div><dt className="text-neutral-500">Assigned / expected</dt><dd>{formatDate(currentTask.assignedAt)} / {formatDate(currentTask.dueDate)}</dd></div>
                            <div><dt className="text-neutral-500">Next action</dt><dd>{currentTask.nextAction || "—"}</dd></div>
                            <div className="sm:col-span-2"><dt className="text-neutral-500">Blockers</dt><dd>{currentTask.blockers || "None recorded"}</dd></div>
                            {currentTask.description && <div className="sm:col-span-2"><dt className="text-neutral-500">Description</dt><dd className="text-neutral-300 whitespace-pre-wrap">{currentTask.description}</dd></div>}
                        </dl>
                        <p className="text-xs text-neutral-500">{counts.open} open task{counts.open === 1 ? "" : "s"}{counts.overdue > 0 && ` · ${counts.overdue} overdue`}{counts.blocked > 0 && ` · ${counts.blocked} blocked`}</p>
                    </>
                ) : (
                    <p className="text-sm text-neutral-400">No open task recorded. Add one below so mentors can see what this student is working on.</p>
                )}
            </section>

            <section aria-labelledby="weekly-summary" className="glass rounded-2xl p-5 space-y-3">
                <h2 id="weekly-summary" className="font-bold flex items-center gap-2"><CalendarClock size={16} aria-hidden /> Week of {formatDate(weekly.week.start)}</h2>
                <dl className="grid sm:grid-cols-2 gap-x-6 gap-y-3 text-sm">
                    <List title="Completed" items={weekly.completed} />
                    <List title="In progress" items={weekly.ongoing} />
                    <List title="New contributions" items={weekly.newContributions} />
                    <List title="Missed goals" items={weekly.missedGoals} />
                    <List title="Blockers" items={weekly.blockers} />
                    <div>
                        <dt className="text-neutral-500">Progress and consistency</dt>
                        <dd className="text-neutral-200">{weekly.progress.explanation}{weekly.consistencyChange !== null && ` Consistency ${weekly.consistencyChange >= 0 ? "up" : "down"} ${Math.abs(weekly.consistencyChange)} points over four weeks.`}</dd>
                    </div>
                    <div className="sm:col-span-2"><List title="Recommended next steps" items={weekly.nextSteps} /></div>
                </dl>
            </section>

            <section aria-labelledby="records" className="space-y-4">
                <div className="flex flex-wrap items-center gap-2">
                    <h2 id="records" className="font-bold mr-auto">Mentor records ({records.length})</h2>
                    {(Object.keys(KIND_LABELS) as Kind[]).map((k) => (
                        <button key={k} type="button" onClick={() => start(k)} className="inline-flex items-center gap-1 text-xs px-3 py-1.5 rounded-lg border border-white/10 hover:border-cyan-400/60 text-neutral-200">
                            <Plus size={12} aria-hidden /> {KIND_LABELS[k]}
                        </button>
                    ))}
                </div>

                <div role="status" aria-live="polite">
                    {message && (
                        <p className={`text-sm inline-flex items-center gap-2 ${message.ok ? "text-green-300" : "text-red-300"}`}>
                            {message.ok ? <CheckCircle2 size={14} aria-hidden /> : <TriangleAlert size={14} aria-hidden />}{message.text}
                        </p>
                    )}
                </div>

                {open && (
                    <form onSubmit={submit} className="glass rounded-2xl p-5 space-y-3" aria-label={`${editing ? "Edit" : "Add"} ${KIND_LABELS[kind]}`}>
                        <div className="flex items-center justify-between">
                            <h3 className="text-sm font-bold">{editing ? "Edit" : "Add"}: {KIND_LABELS[kind]}</h3>
                            <button type="button" onClick={() => setOpen(false)} aria-label="Close form" className="text-neutral-400 hover:text-white"><X size={16} aria-hidden /></button>
                        </div>
                        <div className="grid sm:grid-cols-2 gap-3">
                            {FIELDS[kind].map((f) => {
                                const common = { id: `f-${f.name}`, name: f.name, required: f.required, value: values[f.name] ?? "", className: input, onChange: (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>) => setValues((v) => ({ ...v, [f.name]: e.target.value })) };
                                return (
                                    <div key={f.name} className={f.type === "textarea" ? "sm:col-span-2" : ""}>
                                        <label htmlFor={common.id} className="text-xs text-neutral-400">{f.label}{f.required && <span aria-hidden> *</span>}</label>
                                        {f.type === "textarea" ? <textarea {...common} rows={3} />
                                            : f.type === "select" ? <select {...common}>{f.options?.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select>
                                            : <input {...common} type={f.type} {...(f.type === "number" ? { min: 0, step: f.name === "hours" ? "0.5" : "1" } : {})} />}
                                        {f.hint && <p className="text-[11px] text-neutral-500 mt-1">{f.hint}</p>}
                                    </div>
                                );
                            })}
                        </div>
                        <button type="submit" disabled={busy} className="px-4 py-2 rounded-lg bg-cyan-500 text-black text-sm font-semibold disabled:opacity-50">{busy ? "Saving…" : editing ? "Save changes" : "Add"}</button>
                    </form>
                )}

                {records.length === 0 ? (
                    <p className="text-sm text-neutral-400 glass rounded-xl p-4">Nothing recorded yet. Use the buttons above to add a task, note, appreciation, weekly review or leave.</p>
                ) : (
                    <ul className="space-y-2">
                        {records.map((r) => {
                            const s = summary(r);
                            return (
                                <li key={r.id} className="glass rounded-xl p-3 text-sm flex flex-wrap items-start gap-3">
                                    <span className="text-xs text-neutral-500 w-24 shrink-0 pt-0.5">{formatDate(s.date)}</span>
                                    <span className="text-[11px] font-medium px-2 py-0.5 rounded-full border border-white/10 whitespace-nowrap text-neutral-300">{KIND_LABELS[r.kind]}</span>
                                    <span className="flex-1 min-w-48">
                                        <span className="text-neutral-100">{s.title}</span>
                                        <span className="block text-xs text-neutral-400 whitespace-pre-wrap">{s.sub}</span>
                                        <span className="block text-[11px] text-neutral-600">by {r.authorName}{r.kind === "note" && ` · ${r.visibility === "mentors" ? "mentors only" : "visible to student"}`}</span>
                                    </span>
                                    {confirming === r.id ? (
                                        <span className="flex items-center gap-2 text-xs" role="alertdialog" aria-label="Confirm delete">
                                            <span className="text-red-300">Delete this record?</span>
                                            <button type="button" disabled={busy} onClick={() => remove(r.id)} className="px-2 py-1 rounded bg-red-500/80 text-white">Yes, delete</button>
                                            <button type="button" onClick={() => setConfirming(null)} className="px-2 py-1 rounded border border-white/10">Cancel</button>
                                        </span>
                                    ) : (
                                        <span className="flex items-center gap-1">
                                            <button type="button" onClick={() => start(r.kind, r)} aria-label={`Edit ${s.title}`} className="p-1.5 rounded text-neutral-400 hover:text-white"><Pencil size={14} aria-hidden /></button>
                                            <button type="button" onClick={() => setConfirming(r.id)} aria-label={`Delete ${s.title}`} className="p-1.5 rounded text-neutral-400 hover:text-red-300"><Trash2 size={14} aria-hidden /></button>
                                        </span>
                                    )}
                                </li>
                            );
                        })}
                    </ul>
                )}
            </section>
        </div>
    );
}
