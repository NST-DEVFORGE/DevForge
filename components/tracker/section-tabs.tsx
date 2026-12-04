"use client";

import { useEffect, useState } from "react";

export interface Tab {
    /** Element id to jump to, or "top" for the top of the page. */
    id: string;
    label: string;
}

/**
 * A sticky row of tabs that scroll to sections of the page and highlight the
 * one in view. Plain buttons, so they work with the keyboard and screen
 * readers; `aria-current` marks the active one.
 */
export function SectionTabs({ tabs, label }: { tabs: Tab[]; label: string }) {
    const [active, setActive] = useState(tabs[0]?.id ?? "top");

    useEffect(() => {
        const ids = tabs.map((t) => t.id).filter((id) => id !== "top");
        const targets = ids.map((id) => document.getElementById(id)).filter((el): el is HTMLElement => el !== null);
        if (targets.length === 0) return;

        const update = () => {
            // Active = the last section whose top has passed the sticky bars.
            let current = tabs[0]?.id ?? "top";
            if (window.scrollY > 200) {
                for (const t of tabs) {
                    if (t.id === "top") continue;
                    const el = document.getElementById(t.id);
                    if (el && el.getBoundingClientRect().top <= 180) current = t.id;
                }
            }
            setActive(current);
        };
        update();
        window.addEventListener("scroll", update, { passive: true });
        return () => window.removeEventListener("scroll", update);
    }, [tabs]);

    function go(id: string) {
        const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
        const behavior: ScrollBehavior = reduce ? "auto" : "smooth";
        if (id === "top") window.scrollTo({ top: 0, behavior });
        else document.getElementById(id)?.scrollIntoView({ behavior, block: "start" });
        setActive(id);
    }

    return (
        <nav aria-label={label} className="sticky top-[76px] z-40 -mx-1">
            <ul className="flex gap-1 overflow-x-auto rounded-2xl border border-white/10 bg-neutral-950 px-2 py-1.5">
                {tabs.map((t) => (
                    <li key={t.id}>
                        <button
                            type="button"
                            onClick={() => go(t.id)}
                            aria-current={active === t.id ? "true" : undefined}
                            className={`whitespace-nowrap px-3 py-1.5 rounded-full text-sm font-medium transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400 ${
                                active === t.id ? "bg-cyan-400/15 text-cyan-300" : "text-neutral-400 hover:text-white hover:bg-white/5"
                            }`}
                        >
                            {t.label}
                        </button>
                    </li>
                ))}
            </ul>
        </nav>
    );
}
