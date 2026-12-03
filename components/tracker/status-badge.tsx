import { AlertTriangle, CheckCircle2, CircleDashed, Clock, GitPullRequestClosed, MessageSquareWarning, PauseCircle, Hourglass } from "lucide-react";
import type { ReactNode } from "react";
import { STATUS_LABELS, type StatusKey } from "@/lib/tracker/types";

const STYLES: Record<StatusKey, { tone: string; icon: ReactNode }> = {
    merged: { tone: "bg-green-500/15 text-green-300 border-green-500/30", icon: <CheckCircle2 size={12} aria-hidden /> },
    stuck: { tone: "bg-red-500/15 text-red-300 border-red-500/30", icon: <AlertTriangle size={12} aria-hidden /> },
    inactive: { tone: "bg-red-500/15 text-red-300 border-red-500/30", icon: <PauseCircle size={12} aria-hidden /> },
    "changes-requested": { tone: "bg-yellow-500/15 text-yellow-300 border-yellow-500/30", icon: <MessageSquareWarning size={12} aria-hidden /> },
    "follow-up": { tone: "bg-yellow-500/15 text-yellow-300 border-yellow-500/30", icon: <Clock size={12} aria-hidden /> },
    "waiting-on-maintainer": { tone: "bg-sky-500/15 text-sky-300 border-sky-500/30", icon: <Hourglass size={12} aria-hidden /> },
    "closed-without-merge": { tone: "bg-neutral-500/15 text-neutral-300 border-neutral-500/30", icon: <GitPullRequestClosed size={12} aria-hidden /> },
    "no-pr-data": { tone: "bg-neutral-500/15 text-neutral-300 border-neutral-500/30", icon: <CircleDashed size={12} aria-hidden /> },
};

/** Colour plus an icon plus the status in words, so colour is never the only cue. */
export function StatusBadge({ status }: { status: StatusKey }) {
    const { tone, icon } = STYLES[status];
    return (
        <span className={`inline-flex items-center gap-1 text-xs font-medium px-2 py-1 rounded-full border whitespace-nowrap ${tone}`}>
            {icon}
            {STATUS_LABELS[status]}
        </span>
    );
}
