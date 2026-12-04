import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { StudentActivity } from "./student-activity";
import { buildEvents } from "@/lib/tracker/metrics";
import { pr, student } from "@/lib/tracker/test-fixtures";

const s = student({
    prs: [
        pr({ url: "a", title: "Fix the parser", createdAt: "2026-09-02" }),
        pr({ url: "b", title: "Docs tweak", state: "merged", createdAt: "2026-10-12", closedAt: "2026-10-14" }),
        pr({ url: "c", title: "Add tests", createdAt: "2026-11-03" }),
        pr({ url: "d", title: "Handle empty input", createdAt: "2026-11-10" }),
    ],
});

describe("StudentActivity", () => {
    it("renders the totals, direction, consistency breakdown and timeline for one month", () => {
        const html = renderToStaticMarkup(<StudentActivity events={buildEvents(s)} asOf="2026-11-13" initialRange="1m" />);
        expect(html).toContain("Progress direction");
        expect(html).toContain("Consistency score");
        expect(html).toContain("Weekly regularity");
        expect(html).toContain("Add tests");
        expect(html).toContain("Handle empty input");
        expect(html).not.toContain("Fix the parser"); // opened before the one-month window
        expect(html).toContain("data as of 13 Nov 2026");
    });

    it("opens on all time by default so a quiet recent month does not hide a student's history", () => {
        const html = renderToStaticMarkup(<StudentActivity events={buildEvents(s)} asOf="2026-11-13" />);
        expect(html).toContain("Fix the parser"); // opened in September, outside the last month
        expect(html).toContain("2 Sept 2026 to 13 Nov 2026");
        expect(html).toContain("Pull requests over time");
    });

    it("says there is not enough data instead of drawing empty charts", () => {
        const html = renderToStaticMarkup(<StudentActivity events={[]} asOf="2026-11-13" />);
        expect(html).toContain("Not enough activity data yet.");
        expect(html).toContain("No activity on record to score yet.");
        expect(html).toContain("Nothing recorded in this period.");
    });

    it("never promises metrics it does not collect", () => {
        const html = renderToStaticMarkup(<StudentActivity events={buildEvents(s)} asOf="2026-11-13" />);
        expect(html).toContain("not collected yet");
    });
});
