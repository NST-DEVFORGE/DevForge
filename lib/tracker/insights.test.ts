import { describe, expect, it } from "vitest";
import { cohortInsights, groupInsights, insightsFor } from "./insights";
import { pr, student } from "./test-fixtures";

const withPRs = (over: Parameters<typeof student>[0] = {}) =>
    student({ totals: { ...student().totals, total: 1, open: 1 }, prs: [pr({ url: "x" })], ...over });
const kinds = (s: ReturnType<typeof student>) => insightsFor(s).map((i) => i.kind);

describe("insightsFor", () => {
    it("flags a student with no PR at all and stops there", () => {
        const found = insightsFor(student({ name: "Asha Rao" }));
        expect(found).toHaveLength(1);
        expect(found[0].kind).toBe("no-activity");
        expect(found[0].reason).toMatch(/may need attention/);
        expect(found[0].action).toContain("Asha");
    });

    it("flags a PR waiting past the threshold, naming the days, but not before it", () => {
        const waiting = insightsFor(withPRs({ waitingDays: 6 })).find((i) => i.kind === "waiting-on-review");
        expect(waiting?.reason).toContain("6 days");
        expect(kinds(withPRs({ waitingDays: 4 }))).not.toContain("waiting-on-review");
    });

    it("says changes-requested instead of waiting-on-review when the ball is with the student", () => {
        const k = kinds(withPRs({ status: "changes-requested", waitingDays: 12 }));
        expect(k).toContain("changes-unaddressed");
        expect(k).not.toContain("waiting-on-review");
    });

    it("flags long inactivity with a hedged reason", () => {
        const found = insightsFor(withPRs({ daysSinceActivity: 45 })).find((i) => i.kind === "inactive");
        expect(found?.reason).toContain("45 days");
        expect(found?.reason).toMatch(/might be on a break/);
    });

    it("celebrates a recent credible merge", () => {
        const s = student({
            totals: { ...student().totals, total: 1, merged: 1 },
            prs: [pr({ url: "m", state: "merged", credible: true, createdAt: "2026-11-05", closedAt: "2026-11-10" })],
        });
        const found = insightsFor(s).find((i) => i.kind === "deserves-appreciation");
        expect(found?.tone).toBe("positive");
    });

    it("does not celebrate an old merge or a non-credible one", () => {
        const old = student({ totals: { ...student().totals, total: 1, merged: 1 }, prs: [pr({ url: "m", state: "merged", credible: true, createdAt: "2026-08-01", closedAt: "2026-08-03" })] });
        const small = student({ totals: { ...student().totals, total: 1, merged: 1 }, prs: [pr({ url: "m", state: "merged", credible: false, createdAt: "2026-11-05", closedAt: "2026-11-10" })] });
        expect(kinds(old)).not.toContain("deserves-appreciation");
        expect(kinds(small)).not.toContain("deserves-appreciation");
    });

    it("gives every insight a reason and an action", () => {
        for (const i of insightsFor(withPRs({ waitingDays: 30, daysSinceActivity: 60 }))) {
            expect(i.reason.length).toBeGreaterThan(10);
            expect(i.action.length).toBeGreaterThan(10);
        }
    });
});

describe("cohortInsights / groupInsights", () => {
    it("puts attention before positives and the longest waits first", () => {
        const a = withPRs({ github: "a", waitingDays: 10 });
        const b = withPRs({ github: "b", waitingDays: 40 });
        const win = student({ github: "w", totals: { ...student().totals, total: 1, merged: 1 }, prs: [pr({ url: "w", state: "merged", credible: true, createdAt: "2026-11-05", closedAt: "2026-11-10" })] });
        const all = cohortInsights([a, win, b]);
        expect(all.map((i) => i.github)).toEqual(["b", "a", "w"]);
        expect(all[2].tone).toBe("positive");
    });

    it("groups by kind", () => {
        const groups = groupInsights(cohortInsights([withPRs({ github: "a", waitingDays: 10 }), withPRs({ github: "b", waitingDays: 20 })]));
        expect(groups).toHaveLength(1);
        expect(groups[0].items).toHaveLength(2);
    });

    it("is empty for an empty cohort", () => {
        expect(cohortInsights([])).toEqual([]);
    });
});
