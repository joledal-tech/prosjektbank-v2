'use client';

import React, { useEffect, useRef, useState } from 'react';
import NextImage from 'next/image';
import Link from 'next/link';
import {
    LockClosedIcon,
    KeyIcon,
    EyeIcon,
    EyeSlashIcon,
    ArrowRightOnRectangleIcon,
    ShieldCheckIcon,
    XMarkIcon,
} from '@heroicons/react/24/outline';
import { useAuth } from '../context/AuthContext';

function AccessGate() {
    const { login } = useAuth();
    const [code, setCode] = useState('');
    const [showCode, setShowCode] = useState(false);
    const [submitting, setSubmitting] = useState(false);
    const [error, setError] = useState<string | null>(null);

    const handleSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
        e.preventDefault();
        if (!code.trim() || submitting) return;
        setSubmitting(true);
        setError(null);

        const res = await login(code);
        if (!res.ok) {
            setError(res.error || 'Ugyldig tilgangskode. Kontroller koden og prøv igjen.');
            setSubmitting(false);
        }
    };

    return (
        <div className="min-h-screen bg-[#F8FAFC] dark:bg-[#011627] text-[#011627] dark:text-[#F8FAFC] flex flex-col justify-center px-4 py-10">
            <div className="w-full max-w-4xl mx-auto rounded-[12px] overflow-hidden bg-white dark:bg-[#0F273C] border border-black/[0.08] dark:border-white/[0.10] shadow-[0_1px_2px_rgba(1,22,39,0.05),0_18px_40px_-14px_rgba(1,22,39,0.16)] grid grid-cols-1 lg:grid-cols-12">
                {/* Left Architectural Rail (5 cols) */}
                <div className="lg:col-span-5 bg-[#011627] text-white p-8 lg:p-10 flex flex-col justify-between border-b-4 lg:border-b-0 lg:border-r-4 border-[#CED600]">
                    <div>
                        <NextImage
                            src="/om-fjeld-logo-v2.png"
                            alt="Ø.M. Fjeld"
                            width={190}
                            height={48}
                            className="h-9 w-auto mb-8"
                            priority
                        />
                        <p className="font-mono text-[11px] uppercase tracking-[0.06em] text-[#009DE0] mb-2">
                            INTERN PROSJEKTBANK
                        </p>
                        <h1 className="text-2xl sm:text-[26px] font-bold leading-[1.12] tracking-[-0.022em] text-white">
                            Kvalitetssikrede referanser for tilbud og prekvalifisering
                        </h1>
                        <p className="mt-4 text-sm text-slate-300 leading-relaxed">
                            Søk, filtrer og sorter konsernets referanseprosjekter på byggkategori, selskap, entrepriseform, kommune og kontraktsverdi – med direkte uttak av PDF-referanseark og byggherreattester.
                        </p>
                    </div>

                    <div className="mt-8 pt-5 border-t border-white/[0.10] grid grid-cols-3 divide-x divide-white/[0.10] font-mono tabular-nums">
                        <div className="pr-3">
                            <div className="text-lg font-semibold text-white">67</div>
                            <div className="text-[11px] uppercase tracking-[0.06em] text-slate-400">Prosjekter</div>
                        </div>
                        <div className="px-3">
                            <div className="text-lg font-semibold text-white">14</div>
                            <div className="text-[11px] uppercase tracking-[0.06em] text-slate-400">Kategorier</div>
                        </div>
                        <div className="pl-3">
                            <div className="text-lg font-semibold text-[#CED600]">PDF</div>
                            <div className="text-[11px] uppercase tracking-[0.06em] text-slate-400">1-klikks ark</div>
                        </div>
                    </div>
                </div>

                {/* Right Sign-In Stage (7 cols) */}
                <div className="lg:col-span-7 p-8 lg:p-12 flex flex-col justify-center">
                    <div className="max-w-md w-full mx-auto">
                        <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-[4px] bg-slate-100 dark:bg-[#17324A] text-slate-700 dark:text-slate-200 font-mono text-[11px] uppercase tracking-[0.06em] mb-4">
                            <LockClosedIcon className="w-3.5 h-3.5 text-[#009DE0]" />
                            Tilgangskontroll
                        </div>

                        <h2 className="text-xl font-bold tracking-[-0.02em] text-[#011627] dark:text-white">
                            Logg inn med tilgangskode
                        </h2>
                        <p className="mt-1.5 text-sm text-slate-600 dark:text-slate-300">
                            Oppgi tilgangskoden du har mottatt for å åpne Ø.M. Fjelds prosjektbank.
                        </p>

                        <form onSubmit={handleSubmit} className="mt-6 space-y-4">
                            {/* Hidden username field so browser password managers associate the saved access code cleanly */}
                            <input
                                type="text"
                                id="omf-account-id"
                                name="username"
                                value="omf-prosjektbank"
                                autoComplete="username"
                                spellCheck={false}
                                autoCorrect="off"
                                autoCapitalize="none"
                                readOnly
                                tabIndex={-1}
                                aria-hidden="true"
                                className="sr-only"
                            />

                            <div>
                                <div className="flex items-center justify-between mb-1.5">
                                    <label
                                        htmlFor="omf-current-password"
                                        className="block text-xs font-semibold uppercase tracking-[0.04em] text-slate-700 dark:text-slate-200"
                                    >
                                        Tilgangskode
                                    </label>
                                    <button
                                        type="button"
                                        onClick={() => setShowCode((v) => !v)}
                                        className="inline-flex items-center gap-1 text-xs font-medium text-[#02547B] dark:text-[#009DE0] hover:underline cursor-pointer"
                                    >
                                        {showCode ? (
                                            <>
                                                <EyeSlashIcon className="w-3.5 h-3.5" />
                                                Skjul kode
                                            </>
                                        ) : (
                                            <>
                                                <EyeIcon className="w-3.5 h-3.5" />
                                                Vis kode
                                            </>
                                        )}
                                    </button>
                                </div>

                                <input
                                    id="omf-current-password"
                                    name="password"
                                    type={showCode ? 'text' : 'password'}
                                    autoComplete="current-password"
                                    spellCheck={false}
                                    autoCorrect="off"
                                    autoCapitalize="none"
                                    enterKeyHint="done"
                                    required
                                    autoFocus
                                    value={code}
                                    onChange={(e) => {
                                        setCode(e.target.value);
                                        if (error) setError(null);
                                    }}
                                    placeholder="Skriv inn tilgangskode"
                                    className="w-full px-3.5 py-2.5 text-base bg-white dark:bg-[#071F33] border border-slate-300 dark:border-white/[0.16] rounded-[6px] text-[#011627] dark:text-white placeholder:text-slate-400 focus:outline-none focus:border-[#009DE0] focus:ring-2 focus:ring-[#009DE0]/25"
                                />
                            </div>

                            {error && (
                                <div
                                    role="alert"
                                    className="px-3.5 py-2.5 rounded-[6px] bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-800/60 text-sm text-[#B91C1C] dark:text-red-300"
                                >
                                    {error}
                                </div>
                            )}

                            <button
                                type="submit"
                                disabled={submitting}
                                className="w-full py-2.5 px-4 rounded-[6px] bg-[#02547B] hover:bg-[#024566] active:scale-[0.98] text-white font-semibold text-sm transition-[background-color,transform] duration-150 disabled:opacity-60 cursor-pointer"
                            >
                                {submitting ? 'Verifiserer tilgang...' : 'Åpne prosjektbanken'}
                            </button>
                        </form>

                        <p className="mt-5 text-xs text-slate-500 dark:text-slate-400">
                            Tilgangen huskes automatisk i denne nettleseren. Ta kontakt med Jøran Ledal dersom du mangler kode.
                        </p>
                    </div>
                </div>
            </div>
        </div>
    );
}

function AdminUnlockDialog() {
    const { adminDialogOpen, closeAdminDialog, login } = useAuth();
    const dialogRef = useRef<HTMLDialogElement | null>(null);
    const [adminCode, setAdminCode] = useState('');
    const [showAdminCode, setShowAdminCode] = useState(false);
    const [submitting, setSubmitting] = useState(false);
    const [error, setError] = useState<string | null>(null);

    useEffect(() => {
        const dialog = dialogRef.current;
        if (!dialog) return;

        if (adminDialogOpen) {
            setAdminCode('');
            setError(null);
            if (!dialog.open) {
                dialog.showModal();
            }
        } else if (dialog.open) {
            dialog.close();
        }
    }, [adminDialogOpen]);

    // Fallback for browsers (e.g., Safari) without native <dialog closedby="any">
    useEffect(() => {
        const dialog = dialogRef.current;
        if (!dialog) return;

        const handleNativeClose = () => {
            closeAdminDialog();
        };
        dialog.addEventListener('close', handleNativeClose);

        let removeClickFallback: (() => void) | null = null;
        if (typeof HTMLDialogElement !== 'undefined' && !('closedBy' in HTMLDialogElement.prototype)) {
            const onBackdropClick = (event: MouseEvent) => {
                if (event.target !== dialog) return;
                const rect = dialog.getBoundingClientRect();
                const isInside =
                    rect.top <= event.clientY &&
                    event.clientY <= rect.top + rect.height &&
                    rect.left <= event.clientX &&
                    event.clientX <= rect.left + rect.width;
                if (!isInside) {
                    dialog.close();
                }
            };
            dialog.addEventListener('click', onBackdropClick);
            removeClickFallback = () => dialog.removeEventListener('click', onBackdropClick);
        }

        return () => {
            dialog.removeEventListener('close', handleNativeClose);
            removeClickFallback?.();
        };
    }, [closeAdminDialog]);

    const handleUnlock = async (e: React.FormEvent<HTMLFormElement>) => {
        e.preventDefault();
        if (!adminCode.trim() || submitting) return;
        setSubmitting(true);
        setError(null);

        const res = await login(adminCode);
        setSubmitting(false);

        if (!res.ok) {
            setError(res.error || 'Ugyldig admin-kode.');
            return;
        }
        if (res.role !== 'admin') {
            setError('Dette er lesekoden. Oppgi administrator-koden for å låse opp redigering.');
            return;
        }
        closeAdminDialog();
    };

    return (
        <dialog
            ref={dialogRef}
            {...({ closedby: 'any' } as any)}
            aria-labelledby="omf-admin-dialog-title"
            className="omf-modal-dialog m-auto w-full max-w-md rounded-[12px] bg-white dark:bg-[#0F273C] text-[#011627] dark:text-white border border-black/[0.10] dark:border-white/[0.12] p-0 shadow-2xl"
        >
            <div className="p-6">
                <div className="flex items-start justify-between gap-4 mb-4">
                    <div>
                        <span className="font-mono text-[11px] uppercase tracking-[0.06em] text-[#02547B] dark:text-[#009DE0]">
                            ADMINISTRATOR
                        </span>
                        <h2 id="omf-admin-dialog-title" className="text-lg font-bold tracking-[-0.02em] mt-0.5">
                            Lås opp redigeringsmodus
                        </h2>
                    </div>
                    <button
                        type="button"
                        onClick={closeAdminDialog}
                        aria-label="Lukk dialog"
                        className="p-1.5 rounded-[6px] text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-[#17324A] cursor-pointer"
                    >
                        <XMarkIcon className="w-5 h-5" />
                    </button>
                </div>

                <p className="text-sm text-slate-600 dark:text-slate-300 mb-4">
                    Låser opp mulighet til å registrere nye prosjekter, redigere nøkkeldata og åpne CV-banken.
                </p>

                <form onSubmit={handleUnlock} className="space-y-4">
                    <input
                        type="text"
                        name="username"
                        value="omf-admin"
                        autoComplete="username"
                        spellCheck={false}
                        autoCorrect="off"
                        autoCapitalize="none"
                        readOnly
                        tabIndex={-1}
                        aria-hidden="true"
                        className="sr-only"
                    />

                    <div>
                        <div className="flex items-center justify-between mb-1.5">
                            <label
                                htmlFor="omf-admin-password"
                                className="block text-xs font-semibold uppercase tracking-[0.04em] text-slate-700 dark:text-slate-200"
                            >
                                Admin-kode
                            </label>
                            <button
                                type="button"
                                onClick={() => setShowAdminCode((v) => !v)}
                                className="inline-flex items-center gap-1 text-xs font-medium text-[#02547B] dark:text-[#009DE0] hover:underline cursor-pointer"
                            >
                                {showAdminCode ? 'Skjul' : 'Vis'}
                            </button>
                        </div>
                        <input
                            id="omf-admin-password"
                            name="password"
                            type={showAdminCode ? 'text' : 'password'}
                            autoComplete="current-password"
                            spellCheck={false}
                            autoCorrect="off"
                            autoCapitalize="none"
                            enterKeyHint="done"
                            required
                            value={adminCode}
                            onChange={(e) => {
                                setAdminCode(e.target.value);
                                if (error) setError(null);
                            }}
                            placeholder="Skriv inn admin-kode"
                            className="w-full px-3.5 py-2.5 text-base bg-white dark:bg-[#071F33] border border-slate-300 dark:border-white/[0.16] rounded-[6px] text-[#011627] dark:text-white placeholder:text-slate-400 focus:outline-none focus:border-[#009DE0] focus:ring-2 focus:ring-[#009DE0]/25"
                        />
                    </div>

                    {error && (
                        <div
                            role="alert"
                            className="px-3 py-2 rounded-[6px] bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-800/60 text-xs text-[#B91C1C] dark:text-red-300"
                        >
                            {error}
                        </div>
                    )}

                    <div className="flex justify-end gap-2 pt-1">
                        <button
                            type="button"
                            onClick={closeAdminDialog}
                            className="px-4 py-2 rounded-[6px] border border-slate-300 dark:border-white/[0.14] text-sm font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-[#17324A] cursor-pointer"
                        >
                            Avbryt
                        </button>
                        <button
                            type="submit"
                            disabled={submitting}
                            className="px-4 py-2 rounded-[6px] bg-[#02547B] hover:bg-[#024566] text-white text-sm font-semibold transition-colors disabled:opacity-60 cursor-pointer"
                        >
                            {submitting ? 'Låser opp...' : 'Lås opp redigering'}
                        </button>
                    </div>
                </form>
            </div>
        </dialog>
    );
}

export default function AppShell({ children }: { children: React.ReactNode }) {
    const {
        status,
        actualRole,
        isAdmin,
        previewAsViewer,
        setPreviewAsViewer,
        logout,
        openAdminDialog,
    } = useAuth();

    if (status === 'checking') {
        return (
            <div className="min-h-screen bg-[#F4F3EE] dark:bg-[#011627]">
                <div className="bg-omf-dark h-[76px] border-b-4 border-omf-lime" />
            </div>
        );
    }

    if (status === 'unauthenticated') {
        return <AccessGate />;
    }

    return (
        <>
            <nav className="bg-omf-dark text-white px-4 py-3.5 shadow-md border-b-4 border-omf-lime sticky top-0 z-50">
                <div className="container mx-auto flex justify-between items-center gap-4 relative">
                    <Link href="/" className="z-10 flex-shrink-0">
                        <NextImage
                            src="/om-fjeld-logo-v2.png"
                            alt="Ø.M. Fjeld Logo"
                            width={200}
                            height={50}
                            className="h-9 sm:h-10 w-auto cursor-pointer"
                            priority
                        />
                    </Link>

                    <div className="hidden md:flex absolute left-1/2 -translate-x-1/2 items-center gap-8 text-base font-semibold">
                        <Link href="/" className="hover:text-omf-cyan transition-colors">
                            Prosjekter
                        </Link>
                        {isAdmin && (
                            <Link href="/cv-bank" className="hover:text-omf-cyan transition-colors">
                                CV-bank
                            </Link>
                        )}
                    </div>

                    <div className="z-10 flex items-center gap-2 sm:gap-2.5">
                        {actualRole === 'admin' ? (
                            <div className="inline-flex items-center bg-white/[0.08] p-0.5 rounded-[6px] border border-white/[0.12] text-xs">
                                <button
                                    type="button"
                                    onClick={() => setPreviewAsViewer(false)}
                                    className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-[4px] font-semibold transition-colors cursor-pointer ${
                                        !previewAsViewer
                                            ? 'bg-[#009DE0] text-white'
                                            : 'text-slate-300 hover:text-white'
                                    }`}
                                    title="Full administratortilgang (redigering og CV-bank synlig)"
                                >
                                    <ShieldCheckIcon className="w-3.5 h-3.5" />
                                    Admin
                                </button>
                                <button
                                    type="button"
                                    onClick={() => setPreviewAsViewer(true)}
                                    className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-[4px] font-semibold transition-colors cursor-pointer ${
                                        previewAsViewer
                                            ? 'bg-white text-[#011627]'
                                            : 'text-slate-300 hover:text-white'
                                    }`}
                                    title="Forhåndsvis nøyaktig slik daglige ledere ser banken"
                                >
                                    <EyeIcon className="w-3.5 h-3.5" />
                                    Leservisning
                                </button>
                            </div>
                        ) : (
                            <button
                                type="button"
                                onClick={openAdminDialog}
                                title="Lås opp redigeringsmodus (administrator)"
                                className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-[6px] text-xs font-medium text-slate-300 hover:text-white hover:bg-white/[0.08] border border-white/[0.10] transition-colors cursor-pointer"
                            >
                                <KeyIcon className="w-3.5 h-3.5 text-[#009DE0]" />
                                <span className="hidden sm:inline">Admin</span>
                            </button>
                        )}

                        <button
                            type="button"
                            onClick={logout}
                            title="Logg ut"
                            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-[6px] text-xs font-medium text-slate-300 hover:text-white hover:bg-white/[0.08] transition-colors cursor-pointer"
                        >
                            <ArrowRightOnRectangleIcon className="w-4 h-4" />
                            <span className="hidden sm:inline">Logg ut</span>
                        </button>
                    </div>
                </div>
            </nav>

            <main className="container mx-auto p-4 min-h-screen">{children}</main>

            <AdminUnlockDialog />
        </>
    );
}
