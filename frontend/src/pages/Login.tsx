import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { User, Lock, Loader2, Eye, EyeOff } from 'lucide-react';
import { api } from '../lib/api';
import { saveAuth } from '../lib/auth';

export const Login: React.FC = () => {
  const nav = useNavigate();
  const [form, setForm] = useState({ username: '', password: '' });
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const [showPw, setShowPw] = useState(false);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(''); setLoading(true);
    const res = await api.login({ username: form.username.trim().toLowerCase(), password: form.password });
    setLoading(false);
    if (res.ok && res.token) {
      saveAuth(res.token, res.username || form.username, res.credits || 0, res.is_admin || false);
      nav('/dashboard');
    } else {
      setError(res.error || 'Login failed');
    }
  };

  return (
    <div className="min-h-screen flex items-center justify-center px-4" style={{ background: 'linear-gradient(135deg, #0a0205 0%, #150307 100%)' }}>
      <div className="fixed inset-0 pointer-events-none" style={{ background: 'radial-gradient(ellipse 70% 50% at 50% 0%, rgba(229,29,36,0.08) 0%, transparent 70%)' }} />

      <div className="relative z-10 w-full max-w-sm animate-slide-up">
        {/* Logo */}
        <div className="text-center mb-8">
          <div className="inline-flex items-center gap-3 mb-3">
            <svg viewBox="0 0 200 200" fill="none" className="w-10 h-10 drop-shadow-[0_0_12px_rgba(229,29,36,0.6)]">
              <path d="M178.6 86.4C175.2 60.1 155.8 38.6 131.2 30.5c-4.8-1.6-9.8-2.6-14.9-3.2-6.5-.8-13.1-.7-19.5.4-23.7 4-44.2 18-56.1 38.4-1.2 2-2.2 4.1-3.1 6.3-10.4 24.3-6.2 53.2 10.9 73.1 19.3 22.4 49.3 31.6 77.8 23.9 12.8-3.5 24.5-10.5 33.6-20.1 16.5-17.6 23.3-42.3 18.7-62.9z" fill="#E51D24"/>
            </svg>
            <span className="font-display font-black text-3xl text-white">Garena</span>
          </div>
          <p className="text-white/40 text-sm">Resubscribe Portal — Sign in to continue</p>
        </div>

        {/* Card */}
        <div className="glass rounded-2xl overflow-hidden">
          <div className="accent-line" />
          <div className="p-6 space-y-4">
            {error && (
              <div className="px-3 py-2.5 rounded-xl bg-red-500/10 border border-red-500/25 text-xs text-red-400">{error}</div>
            )}

            <form onSubmit={submit} className="space-y-4">
              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-white/60 uppercase tracking-wider">Username</label>
                <div className="relative">
                  <User className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-white/30 pointer-events-none" />
                  <input
                    type="text" autoComplete="username" placeholder="Your username"
                    value={form.username} onChange={e => setForm(p => ({ ...p, username: e.target.value }))}
                    disabled={loading}
                    className="input-dark w-full pl-10 pr-4 py-3 rounded-xl text-sm font-medium disabled:opacity-50"
                  />
                </div>
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-white/60 uppercase tracking-wider">Password</label>
                <div className="relative">
                  <Lock className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-white/30 pointer-events-none" />
                  <input
                    type={showPw ? 'text' : 'password'} autoComplete="current-password" placeholder="Your password"
                    value={form.password} onChange={e => setForm(p => ({ ...p, password: e.target.value }))}
                    disabled={loading}
                    className="input-dark w-full pl-10 pr-10 py-3 rounded-xl text-sm font-medium disabled:opacity-50"
                  />
                  <button type="button" onClick={() => setShowPw(p => !p)} className="absolute right-3 top-1/2 -translate-y-1/2 text-white/30 hover:text-white/70 transition-colors">
                    {showPw ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              <button type="submit" disabled={loading} className="btn-red w-full py-3.5 rounded-xl font-bold text-white text-sm flex items-center justify-center gap-2 disabled:opacity-60">
                {loading ? <><Loader2 className="w-4 h-4 animate-spin" /> Signing in...</> : 'Sign In'}
              </button>
            </form>

            <p className="text-center text-xs text-white/40">
              No account?{' '}
              <Link to="/register" className="text-[#E51D24] hover:text-[#FF5A5A] font-semibold transition-colors">Register here</Link>
            </p>
          </div>
        </div>
      </div>
    </div>
  );
};
