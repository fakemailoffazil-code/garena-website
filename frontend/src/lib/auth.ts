export function saveAuth(token: string, username: string, credits: number, isAdmin = false) {
  localStorage.setItem('token', token);
  localStorage.setItem('username', username);
  localStorage.setItem('credits', String(credits));
  if (isAdmin) localStorage.setItem('is_admin', '1');
}

export function clearAuth() {
  localStorage.removeItem('token');
  localStorage.removeItem('username');
  localStorage.removeItem('credits');
  localStorage.removeItem('is_admin');
}

export function getUsername(): string { return localStorage.getItem('username') || ''; }
export function getCredits(): number  { return parseInt(localStorage.getItem('credits') || '0'); }
export function isLoggedIn(): boolean { return !!localStorage.getItem('token'); }
export function isAdmin(): boolean    { return localStorage.getItem('is_admin') === '1'; }

export function updateCredits(n: number) { localStorage.setItem('credits', String(n)); }
