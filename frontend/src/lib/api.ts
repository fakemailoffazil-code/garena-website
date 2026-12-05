// API base — in production same origin (Flask serves React build)
// In dev Vite proxies /api → localhost:5000
const BASE = '';

function getToken(): string {
  try { return localStorage.getItem('token') || ''; } catch { return ''; }
}

async function req<T>(method: string, path: string, body?: unknown, auth = true): Promise<T & { ok: boolean }> {
  try {
    const headers: Record<string, string> = { 'Content-Type': 'application/json' };
    if (auth) {
      const t = getToken();
      if (t) headers['Authorization'] = `Bearer ${t}`;
    }
    const res = await fetch(BASE + path, {
      method,
      headers,
      body: body ? JSON.stringify(body) : undefined,
    });
    const json = await res.json();
    return json as T & { ok: boolean };
  } catch (e) {
    return { ok: false, error: 'Network error' } as unknown as T & { ok: boolean };
  }
}

// ---- Shared types ----

export interface Transaction {
  id: number;
  utr: string;
  amount: number;
  credits: number;
  status: string;   // 'pending' | 'approved' | 'rejected'
  created_at: string;
}

export interface AdminStats {
  ok: boolean;
  total_users?: number;
  active_users?: number;
  total_revenue?: number;
  pending_revenue?: number;
  otps_today?: number;
  credits_issued?: number;
  credits_used?: number;
  error?: string;
}

export interface AdminUser {
  id: number;
  username: string;
  email: string;
  credits: number;
  is_banned: boolean;
  is_admin: boolean;
  otp_count: number;
  created_at: string;
}

export interface AdminTransaction extends Transaction {
  username: string;
}

// ---- API ----

export const api = {

  // --- Auth ---
  register: (data: { username: string; email: string; password: string }) =>
    req<{ token?: string; username?: string; error?: string }>('POST', '/api/auth/register', data, false),

  login: (data: { username: string; password: string }) =>
    req<{ token?: string; username?: string; credits?: number; is_admin?: boolean; error?: string }>('POST', '/api/auth/login', data, false),

  me: () =>
    req<{ username?: string; email?: string; credits?: number; is_admin?: boolean; is_banned?: boolean; error?: string }>('GET', '/api/auth/me'),

  adminLogin: (password: string) =>
    req<{ token?: string; error?: string }>('POST', '/api/auth/admin-login', { password }, false),

  // --- Payment ---
  submitUtr: (utr: string, plan: 1 | 3, _amount: number) =>
    // app.py expects plan as "plan_50" or "plan_100"
    req<{ message?: string; error?: string }>('POST', '/api/payment/submit-utr', { utr, plan: plan === 1 ? 'plan_50' : 'plan_100' }),

  paymentHistory: () =>
    req<{ transactions?: Transaction[]; error?: string }>('GET', '/api/payment/history'),

  // --- Resubscribe (1 credit per call) ---
  // app.py requires email + garena_username; locale defaults to en-SG
  resubscribe: (email: string, garena_username: string) =>
    req<{ message?: string; credits_remaining?: number; error?: string; need_credits?: boolean; captcha_required?: boolean }>('POST', '/api/resubscribe', { email, garena_username, locale: 'en-SG' }),

  // --- Admin ---
  adminStats: () =>
    req<AdminStats>('GET', '/api/admin/stats'),

  adminUsers: () =>
    req<{ users?: AdminUser[]; error?: string }>('GET', '/api/admin/users'),

  adminBan: (username: string, ban: boolean) =>
    // app.py uses param name "banned"
    req<{ error?: string }>('POST', '/api/admin/ban', { username, banned: ban }),

  adminAddCredits: (username: string, credits: number) =>
    // app.py uses param name "amount"
    req<{ new_balance?: number; error?: string }>('POST', '/api/admin/add-credits', { username, amount: credits }),

  adminTransactions: () =>
    req<{ transactions?: AdminTransaction[]; error?: string }>('GET', '/api/admin/transactions?status=all'),

  adminApproveUtr: (utr: string, approve: boolean) =>
    // app.py uses action: 'approve' | 'reject'
    req<{ error?: string }>('POST', '/api/admin/approve-utr', { utr, action: approve ? 'approve' : 'reject' }),
};
