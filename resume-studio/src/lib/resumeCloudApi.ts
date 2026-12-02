import type {
  JobApplicationRecord,
  MasterLibrary,
  ResumeSnapshot,
  ResumeVersion,
} from '@/types/resume';

export interface CloudWorkspacePayload {
  schemaVersion: number;
  masterLibrary: MasterLibrary;
  versions: ResumeVersion[];
  activeVersionId: string;
  snapshots?: ResumeSnapshot[];
  applications?: JobApplicationRecord[];
  updatedAt?: string;
}

export interface ResumeShareSummary {
  token: string;
  label: string;
  versionTitle: string;
  hasPassword: boolean;
  redacted: boolean;
  allowPrint: boolean;
  expiresAt: string | null;
  revoked: boolean;
  viewsCount: number;
  lastViewedAt: string | null;
  createdAt: string;
}

export interface CreateShareLinkPayload {
  label: string;
  version: ResumeVersion;
  password?: string;
  redacted: boolean;
  allowPrint: boolean;
  expiresInDays: number | null; // null => never expires
}

export interface PublicShareResponse {
  requiresPassword?: boolean;
  label?: string;
  versionTitle?: string;
  allowPrint?: boolean;
  redacted?: boolean;
  expiresAt?: string | null;
  version?: ResumeVersion;
  viewsCount?: number;
}

export interface AuthHealthResult {
  ok: boolean;
  status: number;
  authenticated: boolean;
  configured: boolean;
  googleQuickLoginEnabled: boolean;
  unreachable: boolean;
}

export interface ApiResult<T> {
  ok: boolean;
  status: number;
  data: T | null;
  error?: string;
}

const SSO_CHANNEL_NAME = 'sanctuary-sso-v1';
const SSO_STORAGE_KEY = 'sanctuary-sso-event';
const SSO_TAB_ID =
  typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
    ? crypto.randomUUID()
    : `tab_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 10)}`;

const GOOGLE_ERROR_MESSAGES: Record<string, string> = {
  unauthorized: '该 Google 账号与已绑定的主人账号不一致，已拒绝登录。',
  cancelled: '已取消 Google 登录授权。',
  state_invalid: 'Google 登录状态已过期，请重新点击登录。',
  token_failed: 'Google 授权校验失败，请稍后重试。',
  profile_failed: '未能获取 Google 账号信息，请稍后重试。',
  error: 'Google 登录未能完成，请重试或改用密码登录。',
};

export function isLocalHostname(): boolean {
  if (typeof window === 'undefined') return false;
  return window.location.hostname === '127.0.0.1' || window.location.hostname === 'localhost';
}

export function getResumeApiBase(): string {
  return '/api/journal';
}

export function getGoogleQuickLoginUrl(nextPath = '/resume/'): string {
  const safeNext = nextPath.startsWith('/') ? nextPath : '/resume/';
  return `${getResumeApiBase()}/google/auth-start?intent=login&next=${encodeURIComponent(safeNext)}`;
}

export function consumeGoogleAuthError(): string {
  if (typeof window === 'undefined') return '';
  try {
    const url = new URL(window.location.href);
    const code = url.searchParams.get('google') || '';
    if (!code) return '';
    url.searchParams.delete('google');
    const clean =
      url.pathname + (url.searchParams.toString() ? `?${url.searchParams.toString()}` : '') + url.hash;
    window.history.replaceState({}, '', clean);
    return GOOGLE_ERROR_MESSAGES[code] || '';
  } catch {
    return '';
  }
}

export function broadcastSsoEvent(type: 'login' | 'logout'): void {
  if (typeof window === 'undefined') return;
  const payload = {
    type,
    tabId: SSO_TAB_ID,
    ts: Date.now(),
    r: Math.random().toString(36).slice(2, 10),
  };
  try {
    if (typeof BroadcastChannel !== 'undefined') {
      const ch = new BroadcastChannel(SSO_CHANNEL_NAME);
      ch.postMessage(payload);
      ch.close();
    }
  } catch {
    // ignore channel errors
  }
  try {
    window.localStorage.setItem(SSO_STORAGE_KEY, JSON.stringify(payload));
  } catch {
    // ignore storage errors
  }
}

export function subscribeSsoEvents(handlers: {
  onLogin?: () => void;
  onLogout?: () => void;
}): () => void {
  if (typeof window === 'undefined') return () => {};
  let lastSig = '';

  const dispatch = (msg: unknown): void => {
    if (!msg || typeof msg !== 'object') return;
    const data = msg as { type?: string; tabId?: string; ts?: number; r?: string };
    if (data.tabId && data.tabId === SSO_TAB_ID) return;
    const sig = `${data.type ?? ''}:${data.ts ?? 0}:${data.r ?? ''}`;
    if (sig === lastSig) return;
    lastSig = sig;
    if (data.type === 'logout') {
      handlers.onLogout?.();
    } else if (data.type === 'login') {
      handlers.onLogin?.();
    }
  };

  let channel: BroadcastChannel | null = null;
  try {
    if (typeof BroadcastChannel !== 'undefined') {
      channel = new BroadcastChannel(SSO_CHANNEL_NAME);
      channel.onmessage = (ev: MessageEvent) => dispatch(ev.data);
    }
  } catch {
    channel = null;
  }

  const onStorage = (ev: StorageEvent): void => {
    if (ev.key !== SSO_STORAGE_KEY || !ev.newValue) return;
    try {
      dispatch(JSON.parse(ev.newValue));
    } catch {
      // ignore malformed storage events
    }
  };
  window.addEventListener('storage', onStorage);

  return () => {
    if (channel) {
      try {
        channel.close();
      } catch {
        // ignore
      }
    }
    window.removeEventListener('storage', onStorage);
  };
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
    googleQuickLoginEnabled?: boolean;
  }>('/health', { method: 'GET' });

  if (res.status === 0 || res.status === 404) {
    return {
      ok: false,
      status: res.status,
      authenticated: false,
      configured: false,
      googleQuickLoginEnabled: false,
      unreachable: true,
    };
  }

  return {
    ok: res.ok,
    status: res.status,
    authenticated: Boolean(res.ok && res.data?.authenticated),
    configured: Boolean(res.data?.configured),
    googleQuickLoginEnabled: Boolean(res.ok && res.data?.googleQuickLoginEnabled),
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

export async function listShareLinks(): Promise<ApiResult<{ shares: ResumeShareSummary[] }>> {
  return apiFetch('/resume-shares', { method: 'GET' });
}

export async function createShareLink(
  payload: CreateShareLinkPayload
): Promise<ApiResult<{ ok?: boolean; share: ResumeShareSummary }>> {
  return apiFetch('/resume-shares', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export async function revokeShareLink(token: string): Promise<ApiResult<{ ok?: boolean }>> {
  return apiFetch(`/resume-shares/${encodeURIComponent(token)}`, {
    method: 'DELETE',
  });
}

export async function fetchPublicShare(
  token: string
): Promise<ApiResult<PublicShareResponse>> {
  return apiFetch(`/resume-share/${encodeURIComponent(token)}`, {
    method: 'GET',
    credentials: 'omit',
  });
}

export async function unlockPublicShare(
  token: string,
  password: string
): Promise<ApiResult<PublicShareResponse>> {
  return apiFetch(`/resume-share/${encodeURIComponent(token)}/unlock`, {
    method: 'POST',
    credentials: 'omit',
    body: JSON.stringify({ password }),
  });
}
