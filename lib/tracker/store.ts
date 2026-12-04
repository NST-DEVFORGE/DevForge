import { club, COLLECTIONS } from "@/lib/firebase/collections";
import { demoEnabled, demoStore } from "./demo";
import type { TrackerStudent } from "./types";

/**
 * Reads the tracker cache. This is the only thing a page view touches:
 * Firestore, never GitHub. Fresh data arrives through lib/tracker/sync.ts.
 */
const tracker = () => club<TrackerStudent>(COLLECTIONS.firstYearTracker);

export const docId = (github: string) => github.trim().toLowerCase();

export async function loadStudents(): Promise<TrackerStudent[]> {
    if (demoEnabled()) return [...demoStore().students.values()].sort((a, b) => a.name.localeCompare(b.name));
    const snap = await tracker().get();
    return snap.docs.map((d) => d.data()).sort((a, b) => a.name.localeCompare(b.name));
}

export async function loadStudent(github: string): Promise<TrackerStudent | null> {
    if (demoEnabled()) return demoStore().students.get(docId(github)) ?? null;
    const snap = await tracker().doc(docId(github)).get();
    return snap.exists ? (snap.data() as TrackerStudent) : null;
}

export async function saveStudent(student: TrackerStudent): Promise<void> {
    if (demoEnabled()) {
        demoStore().students.set(docId(student.github), student);
        return;
    }
    await tracker().doc(docId(student.github)).set(student);
}
