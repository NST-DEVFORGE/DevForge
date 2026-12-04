import { club, COLLECTIONS } from "@/lib/firebase/collections";
import { dedupeKey, recordInput, type RecordInput, type TrackerRecord } from "./records";
import { demoEnabled, demoStore } from "./demo";
import { docId, loadStudent } from "./store";

const records = () => club<TrackerRecord>(COLLECTIONS.trackerRecords);

/** Newest first. Sorted here, not in Firestore: a where()+orderBy() would need a composite index on a shared project. */
const newestFirst = (a: TrackerRecord, b: TrackerRecord) => b.createdAt.localeCompare(a.createdAt);

export async function loadRecords(github: string): Promise<TrackerRecord[]> {
    if (demoEnabled()) return [...demoStore().records.values()].filter((r) => r.github === docId(github)).sort(newestFirst);
    const snap = await records().where("github", "==", docId(github)).get();
    return snap.docs.map((d) => d.data()).sort(newestFirst);
}

/** Every student's records in one read, grouped by handle, for the dashboard. */
export async function loadAllRecords(): Promise<Map<string, TrackerRecord[]>> {
    const all = demoEnabled() ? [...demoStore().records.values()] : (await records().get()).docs.map((d) => d.data());
    const out = new Map<string, TrackerRecord[]>();
    for (const r of all) {
        out.set(r.github, [...(out.get(r.github) ?? []), r]);
    }
    for (const [k, v] of out) out.set(k, v.sort(newestFirst));
    return out;
}

export type SaveResult =
    | { ok: true; record: TrackerRecord }
    | { ok: false; status: 400 | 403 | 404 | 409; message: string };

export interface Author {
    usn: string;
    name: string;
    /** Admins may change anyone's record; others only their own. */
    isAdmin: boolean;
}

const nowIso = () => new Date().toISOString();

/** One place that writes, so demo mode and Firestore stay in step. */
async function persist(record: TrackerRecord): Promise<void> {
    if (demoEnabled()) demoStore().records.set(record.id, record);
    else await records().doc(record.id).set(record);
}
const newId = (): string => (demoEnabled() ? `demo-${Math.random().toString(36).slice(2, 10)}` : records().doc().id);
async function fetchRecord(id: string): Promise<TrackerRecord | null> {
    if (demoEnabled()) return demoStore().records.get(id) ?? null;
    const snap = await records().doc(id).get();
    return snap.exists ? (snap.data() as TrackerRecord) : null;
}

/** Keeps completedAt in step with status: set the first time a task is done, cleared if reopened. */
export function completionFor(input: RecordInput, previous: TrackerRecord | null, now: string): string | null | undefined {
    if (input.kind !== "task") return undefined;
    if (input.status !== "done") return null;
    return previous && previous.kind === "task" && previous.status === "done" && previous.completedAt ? previous.completedAt : now;
}

export async function createRecord(raw: unknown, author: Author): Promise<SaveResult> {
    const parsed = recordInput.safeParse(raw);
    if (!parsed.success) return { ok: false, status: 400, message: parsed.error.issues[0]?.message ?? "Invalid record." };
    const input = { ...parsed.data, github: docId(parsed.data.github) };

    if (!(await loadStudent(input.github))) return { ok: false, status: 404, message: "No such student." };

    const key = dedupeKey(input);
    const existing = await loadRecords(input.github);
    if (existing.some((r) => r.dedupeKey === key)) return { ok: false, status: 409, message: "This looks like a record that already exists." };

    const now = nowIso();
    const record = { ...input, id: newId(), authorUsn: author.usn, authorName: author.name, createdAt: now, updatedAt: now, dedupeKey: key, completedAt: completionFor(input, null, now) } as TrackerRecord;
    // Firestore rejects undefined fields.
    if (record.completedAt === undefined) delete (record as { completedAt?: unknown }).completedAt;
    await persist(record);
    return { ok: true, record };
}

export async function updateRecord(id: string, raw: unknown, author: Author): Promise<SaveResult> {
    const parsed = recordInput.safeParse(raw);
    if (!parsed.success) return { ok: false, status: 400, message: parsed.error.issues[0]?.message ?? "Invalid record." };

    const previous = await fetchRecord(id);
    if (!previous) return { ok: false, status: 404, message: "No such record." };
    if (previous.authorUsn !== author.usn && !author.isAdmin) return { ok: false, status: 403, message: "You can only change records you wrote." };
    if (previous.kind !== parsed.data.kind || previous.github !== docId(parsed.data.github)) return { ok: false, status: 400, message: "A record's student and type cannot be changed." };

    const input = { ...parsed.data, github: previous.github };
    const key = dedupeKey(input);
    const clash = (await loadRecords(previous.github)).some((r) => r.id !== id && r.dedupeKey === key);
    if (clash) return { ok: false, status: 409, message: "Another record already matches this one." };

    const now = nowIso();
    const record = { ...input, id, authorUsn: previous.authorUsn, authorName: previous.authorName, createdAt: previous.createdAt, updatedAt: now, dedupeKey: key, completedAt: completionFor(input, previous, now) } as TrackerRecord;
    if (record.completedAt === undefined) delete (record as { completedAt?: unknown }).completedAt;
    await persist(record);
    return { ok: true, record };
}

export async function deleteRecord(id: string, author: Author): Promise<SaveResult | { ok: true; record: null }> {
    const previous = await fetchRecord(id);
    if (!previous) return { ok: false, status: 404, message: "No such record." };
    if (previous.authorUsn !== author.usn && !author.isAdmin) return { ok: false, status: 403, message: "You can only delete records you wrote." };
    if (demoEnabled()) demoStore().records.delete(id);
    else await records().doc(id).delete();
    return { ok: true, record: null };
}
