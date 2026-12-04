/**
 * Refreshes every tracker student from GitHub, batch by batch.
 *
 *   npx tsx scripts/sync-tracker-all.ts
 *
 * Uses the same sync as the dashboard's refresh button (lib/tracker/sync.ts),
 * which spends one GitHub search per student. It waits a minute between batches
 * to stay inside GitHub's 30-searches-a-minute limit and backs off longer if
 * GitHub says it is rate limiting. Students synced within the last 3 hours are
 * skipped, so it is safe to re-run or stop at any point.
 */
import { config } from "dotenv";
config({ path: ".env.local" });

const WAIT_MS = 65_000;
const RATE_LIMIT_WAIT_MS = 5 * 60_000;
const MAX_ROUNDS = 30;

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

async function main() {
    const { syncStale } = await import("../lib/tracker/sync");
    const { loadStudents } = await import("../lib/tracker/store");

    let outages = 0;
    for (let round = 1; round <= MAX_ROUNDS; round++) {
        let report;
        let all;
        try {
            report = await syncStale();
            all = await loadStudents();
            outages = 0;
        } catch (error) {
            // A dropped connection should pause the run, not end it. Finished students are already saved.
            if (++outages > 5) throw error;
            console.log(`network/Firestore error (${(error as Error).message.slice(0, 80)}); retrying in 30s (${outages}/5)`);
            await sleep(30_000);
            round--;
            continue;
        }
        const synced = all.filter((s) => s.syncedAt && !s.syncError).length;
        console.log(`round ${round}: checked ${report.checked}, updated ${report.updated}, failed ${report.failed}, rateLimited ${report.rateLimited} | ${synced}/${all.length} students synced`);

        if (report.checked === 0) {
            console.log("Nobody left to refresh.");
            return;
        }
        await sleep(report.rateLimited ? RATE_LIMIT_WAIT_MS : WAIT_MS);
    }
    console.log("Stopped after the maximum number of rounds; run it again to continue.");
}

main().then(() => process.exit(0)).catch((e) => { console.error(e); process.exit(1); });
