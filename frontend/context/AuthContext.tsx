'use client';

import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import {
    API_URL,
    AUTH_EXPIRED_EVENT,
    AuthRole,
    clearStoredAuthSession,
    getStoredAuthRole,
    getStoredAuthToken,
    setStoredAuthSession,
} from '../lib/api';

type AuthStatus = 'checking' | 'unauthenticated' | 'authenticated';

interface LoginResult {
    ok: boolean;
    role?: AuthRole;
    error?: string;
}

interface AuthContextValue {
    status: AuthStatus;
    actualRole: AuthRole | null;
    isAdmin: boolean;
    previewAsViewer: boolean;
    setPreviewAsViewer: (preview: boolean) => void;
    login: (code: string) => Promise<LoginResult>;
    logout: () => void;
    adminDialogOpen: boolean;
    openAdminDialog: () => void;
    closeAdminDialog: () => void;
}

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

export function AuthProvider({ children }: { children: React.ReactNode }) {
    const [status, setStatus] = useState<AuthStatus>('checking');
    const [actualRole, setActualRole] = useState<AuthRole | null>(null);
    const [previewAsViewer, setPreviewAsViewer] = useState(false);
    const [adminDialogOpen, setAdminDialogOpen] = useState(false);

    useEffect(() => {
        const token = getStoredAuthToken();
        const cachedRole = getStoredAuthRole();

        if (!token) {
            setStatus('unauthenticated');
            setActualRole(null);
            return;
        }

        if (cachedRole) {
            setActualRole(cachedRole);
        }

        let cancelled = false;
        fetch(`${API_URL}/auth/me`, {
            headers: { Authorization: `Bearer ${token}` },
        })
            .then(async (res) => {
                if (cancelled) return;
                if (!res.ok) {
                    clearStoredAuthSession();
                    setActualRole(null);
                    setStatus('unauthenticated');
                    return;
                }
                const data = await res.json();
                const verifiedRole: AuthRole = data.role === 'admin' ? 'admin' : 'viewer';
                setStoredAuthSession(token, verifiedRole);
                setActualRole(verifiedRole);
                setStatus('authenticated');
            })
            .catch(() => {
                if (cancelled) return;
                // Keep cached session if transient network hiccup occurs
                if (cachedRole) {
                    setStatus('authenticated');
                } else {
                    setStatus('unauthenticated');
                }
            });

        return () => {
            cancelled = true;
        };
    }, []);

    useEffect(() => {
        const handleExpired = () => {
            setActualRole(null);
            setPreviewAsViewer(false);
            setStatus('unauthenticated');
        };
        window.addEventListener(AUTH_EXPIRED_EVENT, handleExpired);
        return () => window.removeEventListener(AUTH_EXPIRED_EVENT, handleExpired);
    }, []);

    const login = useCallback(async (code: string): Promise<LoginResult> => {
        try {
            const res = await fetch(`${API_URL}/auth/login`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ code: code.trim() }),
            });

            const data = await res.json().catch(() => ({}));
            if (!res.ok || !data.token) {
                return {
                    ok: false,
                    error: data.detail || 'Ugyldig tilgangskode. Kontroller koden og prøv igjen.',
                };
            }

            const role: AuthRole = data.role === 'admin' ? 'admin' : 'viewer';
            setStoredAuthSession(data.token, role);
            setActualRole(role);
            setPreviewAsViewer(false);
            setStatus('authenticated');
            return { ok: true, role };
        } catch {
            return {
                ok: false,
                error: 'Fikk ikke kontakt med serveren. Sjekk nettforbindelsen og prøv igjen.',
            };
        }
    }, []);

    const logout = useCallback(() => {
        clearStoredAuthSession();
        setActualRole(null);
        setPreviewAsViewer(false);
        setAdminDialogOpen(false);
        setStatus('unauthenticated');
    }, []);

    const openAdminDialog = useCallback(() => setAdminDialogOpen(true), []);
    const closeAdminDialog = useCallback(() => setAdminDialogOpen(false), []);

    const value = useMemo<AuthContextValue>(
        () => ({
            status,
            actualRole,
            isAdmin: actualRole === 'admin' && !previewAsViewer,
            previewAsViewer,
            setPreviewAsViewer,
            login,
            logout,
            adminDialogOpen,
            openAdminDialog,
            closeAdminDialog,
        }),
        [status, actualRole, previewAsViewer, login, logout, adminDialogOpen, openAdminDialog, closeAdminDialog]
    );

    return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
    const ctx = useContext(AuthContext);
    if (!ctx) {
        throw new Error('useAuth må brukes innenfor AuthProvider');
    }
    return ctx;
}
