import { describe, expect, it } from "vitest";
import { parseCsv } from "./csv";
import { parseLongDate, parseSheetExport, statusFromCell } from "./parse-sheet";

const STUDENTS = `#,Student Name,GitHub Username,GitHub Profile,PR Grade,GSoC Readiness,Total PRs,Open,Merged,Closed (unmerged),Merged % of PRs,Open % of PRs,Closed % of PRs,Merge success % (of resolved),Credible merges,Credible open PRs,Review feedback handled,PR title hygiene %,PR approvals,Projects count,Projects / repos worked in,Merged PR links,Open PR links,Last student activity,Days since student activity,Last maintainer response,Days since maintainer response,Waiting days (primary PR),Primary blocker,Mentor recommendation,Suggested message,Appreciation highlights
1,Asha Rao,asha-r,https://github.com/asha-r,B,Nearly there,3,1,1,1,33%,33%,33%,50.0%,1,0,0,40.0%,0,2,"org/a
org/b",x,y,2026-11-06,7,,,52,no maintainer response since opening (52d),Post a nudge,"Hi Asha, a message",—
2,Ben Lee,Ben-L,https://github.com/Ben-L,D,No evidence,0,0,0,0,0%,0%,0%,,0,0,0,,0,0,,,,,,,,,no authored PRs,Ask for an issue,,—
`;

const PROGRESS = `#,Student,GitHub Username,Status,Priority,Total PRs (31 Oct),Total PRs (13 Nov),Merged (31 Oct),Merged (13 Nov),Grade (prev),Grade (now),Grade change,Progress summary
1,Asha Rao,asha-r,🔴 Stuck,Critical,1,3,0,1,C,B,C → B,+2 PRs
2,Ben Lee,ben-l,❓ No PR data,High,0,0,0,0,D,D,No change,No change`;

const ALL_PRS = `#,Student,GitHub Username,Student Status,Priority,Repo,Org,PR #,Title,State,Created,Merged / Closed on,Last update,Waiting days,Blocker,Draft,Credible repo,Teaching repo,Stars,Forks,Commits in PR,Maintainer comments,Approved,PR link
1,Asha Rao,asha-r,🔴 Stuck,Critical,org/a,org,5,Fix thing,Merged,2026-10-01,2026-10-02,2026-10-02,,—,No,Yes,No,500,600,1,0,No,https://github.com/org/a/pull/5
2,Asha Rao,asha-r,🔴 Stuck,Critical,org/a,org,5,Fix thing,Merged,2026-10-01,2026-10-02,2026-10-02,,—,No,Yes,No,500,600,1,0,No,https://github.com/org/a/pull/5
3,Ghost,nobody,x,x,o/r,o,1,t,Open,2026-10-01,,,,—,No,No,No,0,0,1,0,No,https://github.com/o/r/pull/1
4,Asha Rao,asha-r,x,x,o/r,o,x,bad row,Open,2026-10-01,,,,—,No,No,No,0,0,1,0,No,not-a-url`;

const APPRECIATION = `#,Student,GitHub Username,Repo,PR #,PR title,PR state,Mentor / reviewer,Role,Date,Type,Praise words found,Comment (verbatim),PR link
1,Asha Rao,asha-r,org/a,5,Fix thing,Merged,maint,MEMBER,2026-10-02,Personal praise,thanks,"Thanks, great fix",https://github.com/org/a/pull/5
2,Asha Rao,asha-r,org/a,5,Fix thing,Merged,bot,NONE,2026-10-01,Template / automated welcome,welcome,Welcome!,https://github.com/org/a/pull/5`;

const EXPORT = `## Sheet name: Dashboard
Student Mentorship Dashboard
Cohort snapshot: 13 November 2026  ·  2 students

## Sheet name: Students
${STUDENTS}
## Sheet name: All PRs
${ALL_PRS}
## Sheet name: Mentor Appreciation
${APPRECIATION}
## Sheet name: Monthly Progress
${PROGRESS}
`;

describe("parseCsv", () => {
    it("keeps newlines and commas inside quoted cells and unescapes doubled quotes", () => {
        expect(parseCsv('a,"b\nc","d,""e"""\n1,2,3')).toEqual([["a", "b\nc", 'd,"e"'], ["1", "2", "3"]]);
    });
});

describe("parseLongDate / statusFromCell", () => {
    it("reads long dates", () => expect(parseLongDate("13 November 2026")).toBe("2026-11-13"));
    it("rejects unknown months", () => expect(parseLongDate("13 Smarch 2026")).toBeNull());
    it("strips emoji and matches the words", () => {
        expect(statusFromCell("🔴 Stuck")).toBe("stuck");
        expect(statusFromCell("🟡 Follow-up needed")).toBe("follow-up");
        expect(statusFromCell("❓ No PR data")).toBe("no-pr-data");
        expect(statusFromCell("something else")).toBeNull();
    });
});

describe("parseSheetExport", () => {
    const result = parseSheetExport(EXPORT);
    const asha = result.students.find((s) => s.github === "asha-r")!;

    it("reads the snapshot date and every student", () => {
        expect(result.snapshotDate).toBe("2026-11-13");
        expect(result.students).toHaveLength(2);
    });

    it("joins tabs on the handle regardless of case", () => {
        const ben = result.students.find((s) => s.github === "Ben-L")!;
        expect(ben.status).toBe("no-pr-data");
        expect(ben.priority).toBe("High");
    });

    it("maps counts, percentages and the multi-line repo list", () => {
        expect(asha.totals).toMatchObject({ total: 3, merged: 1, open: 1, closed: 1, mergeSuccessPct: 50, projects: 2 });
        expect(asha.repos).toEqual(["org/a", "org/b"]);
        expect(asha.waitingDays).toBe(52);
    });

    it("treats empty cells and dashes as null, not zero", () => {
        const ben = result.students.find((s) => s.github === "Ben-L")!;
        expect(ben.totals.mergeSuccessPct).toBeNull();
        expect(ben.waitingDays).toBeNull();
        expect(ben.lastStudentActivity).toBeNull();
        expect(ben.suggestedMessage).toBeNull();
    });

    it("does not double count a PR repeated in the export", () => {
        expect(asha.prs).toHaveLength(1);
        expect(asha.prs[0]).toMatchObject({ state: "merged", credible: true, teaching: false });
    });

    it("drops unreadable PR rows and PRs for unknown students, with warnings", () => {
        expect(result.warnings.some((w) => w.includes("unreadable PR row"))).toBe(true);
        expect(result.warnings.some((w) => w.includes('"nobody"'))).toBe(true);
    });

    it("keeps real appreciation and drops greeting-bot templates", () => {
        expect(asha.appreciation).toHaveLength(1);
        expect(asha.appreciation[0].comment).toBe("Thanks, great fix");
    });

    it("warns when open + merged + closed disagree with total", () => {
        const odd = parseSheetExport(EXPORT.replace("3,1,1,1,33%", "4,1,1,1,33%"));
        expect(odd.warnings.some((w) => w.includes("does not equal total"))).toBe(true);
    });

    it("starts with no sync state", () => {
        expect(asha.syncedAt).toBeNull();
        expect(asha.syncError).toBeNull();
    });

    it("refuses an export with no Students tab", () => {
        expect(() => parseSheetExport("## Sheet name: Dashboard\nCohort snapshot: 13 November 2026")).toThrow(/Students/);
    });
});

describe("percent cells from a raw spreadsheet (fractions, no % sign)", () => {
    const raw = parseSheetExport(
        EXPORT.replace("33%,33%,33%,50.0%", "0.3333,0.3333,0.3333,1").replace("40.0%", "0.4"),
    );
    const asha = raw.students.find((s) => s.github === "asha-r")!;

    it("reads 1 as 100% and 0.4 as 40%, not 1% and 0.4%", () => {
        expect(asha.totals.mergeSuccessPct).toBe(100);
        expect(asha.totals.titleHygienePct).toBe(40);
    });

    it("still reads text percentages as they are", () => {
        const text = parseSheetExport(EXPORT).students.find((s) => s.github === "asha-r")!;
        expect(text.totals.mergeSuccessPct).toBe(50);
        expect(text.totals.titleHygienePct).toBe(40);
    });
});
