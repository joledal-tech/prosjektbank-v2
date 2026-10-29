// API & Auth Fetch Configuration

export type AuthRole = 'viewer' | 'admin';

export const AUTH_TOKEN_STORAGE_KEY = 'omf_prosjektbank_token_v1';
export const AUTH_ROLE_STORAGE_KEY = 'omf_prosjektbank_role_v1';
export const AUTH_EXPIRED_EVENT = 'omf-auth-expired';

const getApiUrl = (): string => {
    if (typeof window !== 'undefined') {
        return process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8001';
    }
    return process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8001';
};

export const API_URL = getApiUrl();

export const getStoredAuthToken = (): string | null => {
    if (typeof window === 'undefined') return null;
    try {
        return window.localStorage.getItem(AUTH_TOKEN_STORAGE_KEY);
    } catch {
        return null;
    }
};

export const getStoredAuthRole = (): AuthRole | null => {
    if (typeof window === 'undefined') return null;
    try {
        const val = window.localStorage.getItem(AUTH_ROLE_STORAGE_KEY);
        return val === 'admin' || val === 'viewer' ? val : null;
    } catch {
        return null;
    }
};

export const setStoredAuthSession = (token: string, role: AuthRole): void => {
    if (typeof window === 'undefined') return;
    try {
        window.localStorage.setItem(AUTH_TOKEN_STORAGE_KEY, token);
        window.localStorage.setItem(AUTH_ROLE_STORAGE_KEY, role);
    } catch {
        // Ignore storage quota errors
    }
};

export const clearStoredAuthSession = (): void => {
    if (typeof window === 'undefined') return;
    try {
        window.localStorage.removeItem(AUTH_TOKEN_STORAGE_KEY);
        window.localStorage.removeItem(AUTH_ROLE_STORAGE_KEY);
    } catch {
        // Ignore storage errors
    }
};

export async function authFetch(
    input: RequestInfo | URL,
    init: RequestInit = {}
): Promise<Response> {
    const headers = new Headers(init.headers || {});
    const token = getStoredAuthToken();
    if (token && !headers.has('Authorization')) {
        headers.set('Authorization', `Bearer ${token}`);
    }

    const response = await fetch(input, {
        ...init,
        headers,
    });

    if (response.status === 401 && typeof window !== 'undefined') {
        clearStoredAuthSession();
        window.dispatchEvent(new CustomEvent(AUTH_EXPIRED_EVENT));
    }

    return response;
}

// Helper function to get URL for static files (proxied same-origin on /static/...)
export const getStaticUrl = (path: string): string => {
    if (!path) return '';
    if (path.startsWith('http') || path.startsWith('blob:')) {
        return path;
    }
    if (path.startsWith('/static/')) {
        return path;
    }
    return `${API_URL}${path}`;
};
