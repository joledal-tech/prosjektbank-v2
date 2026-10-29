'use client';

import React from 'react';
import Link from 'next/link';
import { LockClosedIcon, ArrowLeftIcon } from '@heroicons/react/24/outline';
import { useAuth } from '../context/AuthContext';

export default function AdminOnlyGuard({ children }: { children: React.ReactNode }) {
    const { isAdmin, actualRole, setPreviewAsViewer, openAdminDialog } = useAuth();

    if (isAdmin) {
        return <>{children}</>;
    }

    return (
        <div className="max-w-lg mx-auto mt-16 bg-white dark:bg-[#0F273C] rounded-[12px] border border-black/[0.08] dark:border-white/[0.10] p-8">
            <div className="w-10 h-10 rounded-[6px] bg-[#011627] dark:bg-[#17324A] text-[#009DE0] flex items-center justify-center mb-4">
                <LockClosedIcon className="w-5 h-5" />
            </div>
            <h1 className="text-xl font-bold tracking-[-0.02em] text-[#011627] dark:text-white mb-2">
                Administratortilgang kreves
            </h1>
            <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed mb-6">
                Prosjektbanken er satt i skrivebeskyttet visningsmodus slik at kvalitetssikrede prosjektreferanser ikke endres ved et uhell.
            </p>
            <div className="flex flex-wrap items-center gap-3">
                {actualRole === 'admin' ? (
                    <button
                        type="button"
                        onClick={() => setPreviewAsViewer(false)}
                        className="px-4 py-2.5 rounded-[6px] bg-[#02547B] hover:bg-[#024566] text-white text-sm font-semibold transition-colors cursor-pointer"
                    >
                        Gå tilbake til Admin-modus
                    </button>
                ) : (
                    <button
                        type="button"
                        onClick={openAdminDialog}
                        className="px-4 py-2.5 rounded-[6px] bg-[#02547B] hover:bg-[#024566] text-white text-sm font-semibold transition-colors cursor-pointer"
                    >
                        Lås opp med admin-kode
                    </button>
                )}
                <Link
                    href="/"
                    className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-[6px] border border-black/[0.12] dark:border-white/[0.14] text-sm font-medium text-[#011627] dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-[#17324A] transition-colors"
                >
                    <ArrowLeftIcon className="w-4 h-4" />
                    Tilbake til prosjektoversikten
                </Link>
            </div>
        </div>
    );
}
