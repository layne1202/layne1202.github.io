import type { MasterLibrary, ResumeVersion } from '@/types/resume';

export interface CloudWorkspacePayload {
  schemaVersion: number;
  masterLibrary: MasterLibrary;
  versions: ResumeVersion[];
  activeVersionId: string;
  updatedAt?: string;
}

export interface AuthHealthResult {
  ok: boolean;
  status: number;
  authenticated: boolean;
  configured: boolean;
  unreachable: boolean;
}

export interface ApiResult<T> {
  ok: boolean;
  status: number;
  data: T | null;
  error?: string;
}

export function isLocalHostname(): boolean {
  if (typeof window === 'undefined') return false;
  return window.location.hostname === '127.0.0.1' || window.location.hostname === 'localhost';
}

export function getResumeApiBase(): string {
  if (isLocalHostname()) {
    return '/api/journal';
  }
  return 'https://journal-api.zhenguowang.dpdns.org/api/journal';
}

async function apiFetch<T>(path: string, init: RequestInit = {}): Promise<ApiResult<T>> {
  try {
    const res = await fetch(`${getResumeApiBase()}${path}`, {
      credentials: 'include',
      ...init,
      headers: {
        'Content-Type': 'application/json',
        ...(init.headers ?? {}),
      },
    });
    const text = await res.text();
    let parsed: (T & { error?: string }) | null = null;
    try {
      parsed = text ? (JSON.parse(text) as T & { error?: string }) : null;
    } catch {
      parsed = null;
    }
    return {
      ok: res.ok,
      status: res.status,
      data: parsed,
      error: parsed?.error,
    };
  } catch {
    return {
      ok: false,
      status: 0,
      data: null,
      error: '无法连接私密鉴权服务，请检查网络连接。',
    };
  }
}

export async function checkAuthHealth(): Promise<AuthHealthResult> {
  const res = await apiFetch<{
    ok?: boolean;
    authenticated?: boolean;
    configured?: boolean;
  }>('/health', { method: 'GET' });

  if (res.status === 0 || res.status === 404) {
    return {
      ok: false,
      status: res.status,
      authenticated: false,
      configured: false,
      unreachable: true,
    };
  }

  return {
    ok: res.ok,
    status: res.status,
    authenticated: Boolean(res.ok && res.data?.authenticated),
    configured: Boolean(res.data?.configured),
    unreachable: false,
  };
}

export async function loginPrivateVault(
  username: string,
  password: string,
  remember: boolean
): Promise<ApiResult<{ ok?: boolean; user?: { username: string } }>> {
  return apiFetch('/auth/login', {
    method: 'POST',
    body: JSON.stringify({ username, password, remember }),
  });
}

export async function logoutPrivateVault(): Promise<ApiResult<{ ok?: boolean }>> {
  return apiFetch('/auth/logout', { method: 'POST' });
}

export async function fetchCloudWorkspace(): Promise<
  ApiResult<{ workspace: CloudWorkspacePayload | null; updatedAt: string | null }>
> {
  return apiFetch('/resume-workspace', { method: 'GET' });
}

export async function saveCloudWorkspace(
  payload: CloudWorkspacePayload
): Promise<ApiResult<{ ok?: boolean; updatedAt?: string }>> {
  return apiFetch('/resume-workspace', {
    method: 'PUT',
    body: JSON.stringify(payload),
  });
}
