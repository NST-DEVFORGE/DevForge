/**
 * Loads the first-year mentorship workbook into Firestore.
 *
 *   npx tsx scripts/import-tracker-sheet.ts <export.txt>            # dry run, writes nothing
 *   npx tsx scripts/import-tracker-sheet.ts <export.txt> --commit   # writes devforge_first_year_tracker
 *
 * The export holds who is stuck, what maintainers said and suggested nudges for
 * named students. That is mentor-only material, so it goes to Firestore (read
 * behind the tracker:view capability) and never to a file under data/ in this
 * public repo. Keep the export itself outside the repo too.
 *
 * Re-importing replaces the sheet-derived fields and resets syncedAt, so the
 * next sync refreshes the numbers from GitHub.
 */
import { config } from "dotenv";
config({ path: ".env.local" });

import { readFileSync } from "node:fs";
import { parseSheetExport } from "../lib/tracker/parse-sheet";
import { summarize } from "../lib/tracker/summary";

const args = process.argv.slice(2);
const file = args.find((a) => !a.startsWith("--"));
const commit = args.includes("--commit");

if (!file) {
    console.error("Usage: npx tsx scripts/import-tracker-sheet.ts <export.txt> [--commit]");
    process.exit(1);
}

async function main() {
    const result = parseSheetExport(readFileSync(file!, "utf8"));
    const s = summarize(result.students);

    console.log(`Snapshot ${result.snapshotDate}: ${s.students} students, ${s.totalPRs} PRs (${s.mergedPRs} merged, ${s.openPRs} open, ${s.closedPRs} closed), ${s.appreciation} appreciation comments.`);
    console.log("By status:", s.byStatus);
    for (const w of result.warnings) console.warn("warning:", w);

    if (!commit) {
        console.log("Dry run: nothing written. Add --commit to write to Firestore.");
        return;
    }

    // Imported lazily so a dry run needs no Firebase credentials.
    const { saveStudent } = await import("../lib/tracker/store");
    for (const student of result.students) await saveStudent(student);
    console.log(`Wrote ${result.students.length} documents to devforge_first_year_tracker.`);
}

main().catch((error) => {
    console.error(error);
    process.exit(1);
});
