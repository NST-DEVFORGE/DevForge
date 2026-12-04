import { byKind, CONTEXT_LABELS, type ContextType, type TrackerRecord } from "./records";
import { asOfDate } from "./metrics";
import type { TrackerStudent } from "./types";

/**
 * One answer per student to "what are they doing right now, and why?".
 *
 * GitHub can only tell us that someone is or is not opening PRs. The *why* for
 * a quiet student has to come from a mentor, recorded as a "context" entry
 * (leave, research, an outside project). Without one the honest answer is
 * "no reason recorded", not a guess.
 */
export type Engagement = "active" | "break" | "other-work" | "quiet" | "not-started";

export const ENGAGEMENT_ORDER: Engagement[] = ["active", "break", "other-work", "quiet", "not-started"];

export const ENGAGEMENT_LABELS: Record<Engagement, string> = {
    active: "Active",
    break: "On a break",
    "other-work": "Doing other work",
    quiet: "Quiet, no reason recorded",
    "not-started": "Not started",
};

export const ENGAGEMENT_HINTS: Record<Engagement, string> = {
    active: "Opened or updated a PR in the last 30 days",
    break: "Mentor recorded approved leave or personal circumstances",
    "other-work": "Mentor recorded research, an outside project or non-code work",
    quiet: "No PR in 30+ days and nobody has recorded why. Ask them",
    "not-started": "No public pull request yet",
};

/** A student with a PR this recently counts as active. */
export const ACTIVE_WITHIN_DAYS = 30;

export interface EngagementInfo {
    kind: Engagement;
    /** Short group used to count reasons across the cohort, e.g. "Approved leave". */
    group: string;
    /** One sentence for a person: what and why. */
    reason: string;
}

const BREAK_TYPES: ContextType[] = ["approved-leave", "personal-circumstances"];

export function engagementFor(s: TrackerStudent, records: TrackerRecord[] = [], asOf: string = asOfDate(s)): EngagementInfo {
    if (s.daysSinceActivity !== null && s.daysSinceActivity <= ACTIVE_WITHIN_DAYS) {
        return {
            kind: "active",
            group: "Opened a PR in the last 30 days",
            reason: s.daysSinceActivity === 0 ? "Opened a PR today." : `Last PR ${s.daysSinceActivity} day${s.daysSinceActivity === 1 ? "" : "s"} ago.`,
        };
    }

    // Newest entry that covers the data date wins.
    const current = byKind(records, "context")
        .filter((c) => c.startDate <= asOf && c.endDate >= asOf)
        .sort((a, b) => b.startDate.localeCompare(a.startDate))[0];
    if (current) {
        const label = CONTEXT_LABELS[current.contextType];
        const why = current.text ? `: ${current.text}` : "";
        return {
            kind: BREAK_TYPES.includes(current.contextType) ? "break" : "other-work",
            group: label,
            reason: `${label}${why} (until ${current.endDate}).`,
        };
    }

    if (s.totals.total === 0) {
        return { kind: "not-started", group: "No public PR yet", reason: "No public pull request on record." };
    }

    const gap = s.daysSinceActivity === null ? "No recent PR" : `No PR for ${s.daysSinceActivity} days`;
    const hint = s.blocker ? ` Sheet notes a blocker: ${s.blocker}.` : "";
    return { kind: "quiet", group: "No reason recorded", reason: `${gap}, and no reason is recorded.${hint}` };
}

export interface EngagementSummary {
    counts: Record<Engagement, number>;
    /** Reason groups with counts, largest first, for every kind except active. */
    reasons: { kind: Engagement; group: string; count: number }[];
}

export function summarizeEngagement(rows: { engagement: Engagement; engagementGroup: string }[]): EngagementSummary {
    const counts: Record<Engagement, number> = { active: 0, break: 0, "other-work": 0, quiet: 0, "not-started": 0 };
    const byGroup = new Map<string, { kind: Engagement; group: string; count: number }>();
    for (const r of rows) {
        counts[r.engagement]++;
        if (r.engagement === "active") continue;
        const key = `${r.engagement}|${r.engagementGroup}`;
        const g = byGroup.get(key) ?? { kind: r.engagement, group: r.engagementGroup, count: 0 };
        g.count++;
        byGroup.set(key, g);
    }
    const reasons = [...byGroup.values()].sort((a, b) => b.count - a.count || a.group.localeCompare(b.group));
    return { counts, reasons };
}
