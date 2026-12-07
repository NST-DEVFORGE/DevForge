import type { CalendarEvent } from "./types";

/**
 * Sessions planned in the "Dev Club Charter and Roadmap" playbook.
 *
 * Source facts: regular in-person sittings run Mon/Tue/Fri 6:00-7:30 PM IST; the planning
 * meeting is Wed 2 Dec; the all-nighter is Fri 4 Dec into Sat 5 Dec (room and hours open);
 * the 16-week learning track and the second-semester sequence follow it.
 *
 * Mondays are not generated here: the weekly "Session #N" series already covers them.
 *
 * ASSUMPTION: the playbook gives no start date for the learning track. Week 1 is taken as
 * the week of the first sitting after the planning meeting. Change LEARNING_TRACK_START
 * if the club starts it on another Monday. Everything after December is marked expected.
 */
export const LEARNING_TRACK_START = "2026-12-07"; // a Monday
const DECEMBER_END = "2026-12-31";

const TIME = { start: "18:00", end: "19:30" };
const LOCATION = "In person, room to be announced";

const WEEKS: [focus: string, brings: string][] = [
    ["Club foundation", "GitHub profile, interests and skill check. Meet the divisions and see a repository demonstration."],
    ["Developer mindset", "Five short problems, one peer explanation, mentor pairing and a personal objective."],
    ["Programming foundations", "A small assignment using conditions, loops, functions and arrays. Identify and fix a bug."],
    ["Git and GitHub", "A branch, issue, reviewed club PR and updated README. Check newcomer engagement."],
    ["Web fundamentals", "A personal profile page with semantic HTML, CSS and a usable mobile layout."],
    ["JavaScript", "An interactive page using events, arrays or objects. Explain one DOM update."],
    ["Frontend engineering", "A multi-page app with components, state, routing or an API call."],
    ["Backend fundamentals", "A working API. Demonstrate a successful request and an error response."],
    ["Databases", "A database-backed feature with tables, relationships and CRUD operations."],
    ["Authentication", "A basic access-controlled workflow, validated inputs and documented configuration."],
    ["Testing and debugging", "A reproducible bug, a test and evidence that the changed behavior works."],
    ["Deployment", "A working demo in an approved environment, with configuration and a monitoring check."],
    ["Project discovery", "Interview a campus user and write a problem statement and proposal."],
    ["Architecture and planning", "User stories, a simple architecture, issue owners and sprint milestones."],
    ["Development sprint", "A working feature, reviewed PRs and a list of unresolved blockers."],
    ["Demo and retrospective", "A prototype, user or faculty feedback, a retrospective and a semester report."],
];

const REVIEW_WEEKS = new Set([4, 8, 12, 16]);

/** Second-semester four-week blocks (weeks 17-40). */
const SEMESTER_TWO: [from: number, to: number, title: string, what: string][] = [
    [17, 20, "Seasons of Code", "Publish ideas and mentor pairs. Map the repository and allocate issues. Run a development sprint and review PRs. Demo the midpoint and adjust scope."],
    [21, 24, "Open source", "Explore an external repository. Investigate an issue, documentation gap or missing test. Prepare a useful PR where appropriate. Review maintainer feedback and credit the work."],
    [25, 28, "Specialization", "Choose a technical track. Build an advanced feature and present a short talk. Add tests and continuous integration. Deploy and collect user feedback."],
    [29, 32, "Hackathon", "Publish themes. Form teams and validate ideas. Build and demo. Evaluate projects, recognize contributors and name owners for work that continues."],
    [33, 36, "Careers", "Review portfolios and résumés. Practise DSA. Conduct mock interviews around real project decisions. Connect with alumni and submit suitable applications."],
    [37, 40, "Handover", "Close milestones. Update docs and transfer repositories. Run an exhibition and publish an impact report. Complete leadership selection and succession."],
];

function addDays(ymd: string, days: number): string {
    const d = new Date(`${ymd}T00:00:00Z`);
    d.setUTCDate(d.getUTCDate() + days);
    return d.toISOString().slice(0, 10);
}

export function buildPlanEvents(): CalendarEvent[] {
    const events: CalendarEvent[] = [
        {
            id: "plan-2026-12-02-planning",
            title: "Club planning meeting",
            category: "session",
            group: "club",
            start: "2026-12-02",
            end: "2026-12-02",
            description: "One-off meeting. Name a host for Friday, agree the first tasks for newcomers, and decide who announces the room and overnight timings.",
            confirmed: true,
        },
        {
            id: "plan-2026-12-04-allnighter",
            title: "Friday all-nighter",
            category: "big-event",
            group: "club",
            start: "2026-12-04",
            end: "2026-12-05",
            description: "Overnight session running into Saturday 5 December. The room and exact overnight hours are still open. Other Fridays follow the regular 6:00-7:30 PM slot unless a further all-nighter is announced.",
            confirmed: true,
        },
    ];

    for (let week = 1; week <= WEEKS.length; week++) {
        const [focus, brings] = WEEKS[week - 1];
        const monday = addDays(LEARNING_TRACK_START, (week - 1) * 7);
        const tuesday = addDays(monday, 1);
        const friday = addDays(monday, 4);
        // Dates are only firm for December; later ones can move for exams and campus holidays.
        const tuesdayFirm = tuesday <= DECEMBER_END;
        const fridayFirm = friday <= DECEMBER_END;

        events.push({
            id: `plan-w${week}-tue`,
            title: `Peer learning, week ${week}: ${focus}`,
            category: "session",
            group: "club",
            start: tuesday,
            end: tuesday,
            time: TIME,
            location: LOCATION,
            description: `Peer teaching: a short explanation leads straight into work you do yourself. Learning track week ${week} of 16. Bring: ${brings}`,
            confirmed: tuesdayFirm,
        });
        events.push({
            id: `plan-w${week}-fri`,
            title: `Friday review, week ${week}`,
            category: "session",
            group: "club",
            start: friday,
            end: friday,
            time: TIME,
            location: LOCATION,
            description: `Member demos and pull request reviews, in parallel groups. Everyone presents a change, a test or a blocker.${
                REVIEW_WEEKS.has(week) ? ` Week ${week} is a checkpoint: review students' work, their ability to explain it, and where mentoring needs to change.` : ""
            }`,
            confirmed: fridayFirm,
        });
    }

    for (const [from, to, title, what] of SEMESTER_TWO) {
        events.push({
            id: `plan-sem2-${from}-${to}`,
            title: `${title} (weeks ${from}-${to})`,
            category: "roadmap",
            group: "club",
            start: addDays(LEARNING_TRACK_START, (from - 1) * 7),
            end: addDays(LEARNING_TRACK_START, (to - 1) * 7 + 4),
            description: what,
            confirmed: false,
        });
    }

    return events;
}
