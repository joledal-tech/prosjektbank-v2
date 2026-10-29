"use client";

import { useTheme } from "next-themes";
import { useEffect, useState } from "react";
import { SunIcon, MoonIcon } from "@heroicons/react/24/solid";

export default function ThemeToggle() {
    const { resolvedTheme, systemTheme, setTheme } = useTheme();
    const [mounted, setMounted] = useState(false);

    useEffect(() => {
        setMounted(true);
    }, []);

    if (!mounted) {
        return (
            <div
                aria-hidden="true"
                className="h-[38px] w-[78px] rounded-full border border-[#011627]/12 dark:border-white/14 bg-white dark:bg-[#0B2238]"
            />
        );
    }

    const isDark = resolvedTheme === "dark";

    const selectScheme = (target: "light" | "dark") => {
        // Undo stored override when matching the current OS preference so automatic OS day/night stays intact
        if (systemTheme && target === systemTheme) {
            setTheme("system");
        } else {
            setTheme(target);
        }
    };

    return (
        <div
            role="group"
            aria-label="Fargemodus"
            className="flex items-center gap-1 border border-[#011627]/12 dark:border-white/14 bg-white dark:bg-[#0B2238] rounded-full p-1 shadow-xs"
        >
            <button
                type="button"
                onClick={() => selectScheme("light")}
                aria-pressed={!isDark}
                title="Lys visning"
                className={`p-1.5 rounded-full transition-colors cursor-pointer ${
                    !isDark
                        ? "bg-[#EAE8E0] text-[#02547B] shadow-xs"
                        : "text-slate-400 hover:text-slate-200"
                }`}
            >
                <SunIcon className="h-4 w-4" />
                <span className="sr-only">Bytt til lys visning</span>
            </button>
            <button
                type="button"
                onClick={() => selectScheme("dark")}
                aria-pressed={isDark}
                title="Mørk visning (ØMF Marine)"
                className={`p-1.5 rounded-full transition-colors cursor-pointer ${
                    isDark
                        ? "bg-[#12314E] text-[#CED600] shadow-xs"
                        : "text-slate-400 hover:text-[#011627]"
                }`}
            >
                <MoonIcon className="h-4 w-4" />
                <span className="sr-only">Bytt til mørk visning</span>
            </button>
        </div>
    );
}
