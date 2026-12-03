"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { RefreshCw } from "lucide-react";

/**
 * Asks the server to refresh from GitHub. The server skips anyone synced
 * recently, so pressing this repeatedly is cheap and cannot hammer the API.
 */
export function SyncButton({ github, label }: { github?: string; label: string }) {
    const router = useRouter();
    const [busy, setBusy] = useState(false);
    const [message, setMessage] = useState<string | null>(null);

    async function run() {
        setBusy(true);
        setMessage(null);
        try {
            const res = await fetch("/api/admin/tracker/sync", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify(github ? { github } : {}),
            });
            const data = (await res.json().catch(() => ({}))) as {
                ok?: boolean;
                message?: string;
                result?: string;
                report?: { updated: number; failed: number; skippedFresh: number; rateLimited: boolean };
            };
            if (!res.ok || data.ok === false) {
                setMessage(data.message ?? "Sync failed. The cached numbers are unchanged.");
            } else if (data.report) {
                const r = data.report;
                setMessage(
                    `${r.updated} updated, ${r.skippedFresh} already fresh${r.failed ? `, ${r.failed} failed` : ""}${r.rateLimited ? ". GitHub is rate limiting; try later." : "."}`,
                );
            } else {
                setMessage(data.result === "fresh" ? "Already up to date." : "Updated.");
            }
            router.refresh();
        } catch {
            setMessage("Could not reach the server.");
        } finally {
            setBusy(false);
        }
    }

    return (
        <div className="flex items-center gap-3">
            <button
                type="button"
                onClick={run}
                disabled={busy}
                className="inline-flex items-center gap-2 text-sm px-3 py-2 rounded-lg border border-cyan-400/30 text-cyan-300 hover:bg-cyan-400/10 disabled:opacity-50 transition-colors"
            >
                <RefreshCw size={14} className={busy ? "animate-spin" : ""} aria-hidden />
                {busy ? "Syncing…" : label}
            </button>
            <span role="status" aria-live="polite" className="text-xs text-neutral-400">
                {message}
            </span>
        </div>
    );
}
