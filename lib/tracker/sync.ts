import { allPRsFor, GithubError, prState, repoFacts, repoNameFromUrl } from "@/lib/github-prs";
import { applyFailure, applyFetched, pickStale, SYNC_BATCH, SYNC_TTL_MS, type FetchedPR } from "./sync-logic";
import { loadStudent, loadStudents, saveStudent } from "./store";
import type { TrackerStudent } from "./types";

/**
 * The only code path that spends GitHub API calls for the tracker.
 *
 * Page views read Firestore. This runs from the cron route and from a mentor's
 * explicit "refresh" press, spends at most one search per student, skips anyone
 * whose cache is younger than the TTL, and stops the whole batch the moment
 * GitHub says it is rate limiting, rather than burning the shared token's
 * budget on calls that will fail.
 */

export interface SyncReport {
    checked: number;
    updated: number;
    failed: number;
    skippedFresh: number;
    /** True when the batch stopped early because GitHub rate-limited us. */
    rateLimited: boolean;
}

async function fetchStudent(student: TrackerStudent): Promise<FetchedPR[]> {
    const searched = await allPRsFor(student.github);
    const out: FetchedPR[] = [];
    for (const pr of searched) {
        const repo = repoNameFromUrl(pr.repository_url);
        // repoFacts is cached for an hour across students, so popular repos cost one call.
        const facts = await repoFacts(pr.repository_url);
        out.push({
            repo,
            number: pr.number,
            title: pr.title,
            state: prState(pr),
            createdAt: pr.created_at.slice(0, 10),
            closedAt: pr.closed_at ? pr.closed_at.slice(0, 10) : null,
            url: pr.html_url,
            stars: facts?.stars ?? 0,
            forks: facts?.forks ?? 0,
        });
    }
    return out;
}

async function syncOne(student: TrackerStudent, now: Date): Promise<"updated" | "failed" | "rate-limited"> {
    try {
        await saveStudent(applyFetched(student, await fetchStudent(student), now));
        return "updated";
    } catch (error) {
        const limited = error instanceof GithubError && (error.status === 403 || error.status === 429);
        const notFound = error instanceof GithubError && (error.status === 422 || error.status === 404);
        const message = notFound
            ? "GitHub can't find or search this username. Check the handle is spelled right and the account still exists"
            : error instanceof Error ? error.message : "Unknown error";
        // Keep the old numbers; just record why they are stale.
        await saveStudent(applyFailure(student, message));
        return limited ? "rate-limited" : "failed";
    }
}

/** Refreshes whoever's cache has expired, up to one batch. */
export async function syncStale(now = new Date(), ttlMs = SYNC_TTL_MS, limit = SYNC_BATCH): Promise<SyncReport> {
    const all = await loadStudents();
    const stale = pickStale(all, now, ttlMs, limit);
    const report: SyncReport = { checked: 0, updated: 0, failed: 0, skippedFresh: all.length - stale.length, rateLimited: false };

    for (const student of stale) {
        report.checked++;
        const result = await syncOne(student, now);
        if (result === "updated") report.updated++;
        else report.failed++;
        if (result === "rate-limited") {
            report.rateLimited = true;
            break;
        }
    }
    return report;
}

/** Refreshes one student unless their cache is younger than `minAgeMs` (default five minutes). */
export async function syncStudent(github: string, now = new Date(), minAgeMs = 5 * 60_000): Promise<"updated" | "failed" | "fresh" | "missing"> {
    const student = await loadStudent(github);
    if (!student) return "missing";
    if (student.syncedAt && now.getTime() - Date.parse(student.syncedAt) < minAgeMs) return "fresh";
    const result = await syncOne(student, now);
    return result === "updated" ? "updated" : "failed";
}
