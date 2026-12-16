export function getApiBaseUrl(): string {
  const configured = (import.meta.env.VITE_API_BASE_URL || '').trim().replace(/\/+$/, '');
  return configured;
}

export function apiUrl(path: string): string {
  const normalized = path.startsWith('/') ? path : `/${path}`;
  const base = getApiBaseUrl();
  if (!base) return normalized;
  return `${base}${normalized}`;
}

export async function apiFetch(path: string, init: RequestInit = {}): Promise<Response> {
  const headers = new Headers(init.headers);
  if (!headers.has('X-Requested-With')) {
    headers.set('X-Requested-With', 'XMLHttpRequest');
  }
  return fetch(apiUrl(path), {
    ...init,
    headers,
    credentials: 'include',
  });
}

export async function exchangeFirebaseSession(idToken: string): Promise<boolean> {
  try {
    const resp = await apiFetch('/api/v1/auth/firebase-exchange', {
      method: 'POST',
      headers: { Authorization: `Bearer ${idToken}` },
    });
    return resp.ok;
  } catch {
    return false;
  }
}

export async function fetchVpsDashboard(tenantId: string, idToken?: string) {
  const headers: Record<string, string> = {};
  if (idToken) headers.Authorization = `Bearer ${idToken}`;
  const resp = await apiFetch(`/api/v1/dashboard?tenantId=${encodeURIComponent(tenantId)}`, { headers });
  if (!resp.ok) return null;
  return resp.json();
}
