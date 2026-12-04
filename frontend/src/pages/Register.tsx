import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { User, Mail, Lock, Loader2, Eye, EyeOff } from 'lucide-react';
import { api } from '../lib/api';
import { saveAuth } from '../lib/auth';

export const Register: React.FC = () => {
  const nav = useNavigate();
  const [form, setForm] = useState({ username: '', email: '', password: '' });
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const [showPw, setShowPw] = useState(false);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (form.password.length < 6) { setError('Password must be at least 6 characters'); return; }
    setError(''); setLoading(true);
    const res = await api.register({
      username: form.username.trim().toLowerCase(),
      email: form.email.trim().toLowerCase(),
      password: form.password,
    });
    setLoading(false);
    if (res.ok && res.token) {
      saveAuth(res.token, res.username || form.username, 0);
      nav('/dashboard');
    } else {
      setError(res.error || 'Registration failed');
    }
  };

  return (
    <div className="min-h-screen flex items-center justify-center px-4" style={{ background: 'linear-gradient(135deg, #0a0205 0%, #150307 100%)' }}>
      <div className="fixed inset-0 pointer-events-none" style={{ background: 'radial-gradient(ellipse 70% 50% at 50% 0%, rgba(229,29,36,0.08) 0%, transparent 70%)' }} />

      <div className="relative z-10 w-full max-w-sm animate-slide-up">
        <div className="text-center mb-8">
          <div className="inline-flex items-center gap-3 mb-3">
            <svg viewBox="0 0 200 200" fill="none" className="w-10 h-10 drop-shadow-[0_0_12px_rgba(229,29,36,0.6)]">
              <path d="M178.6 86.4C175.2 60.1 155.8 38.6 131.2 30.5c-4.8-1.6-9.8-2.6-14.9-3.2-6.5-.8-13.1-.7-19.5.4-23.7 4-44.2 18-56.1 38.4-1.2 2-2.2 4.1-3.1 6.3-10.4 24.3-6.2 53.2 10.9 73.1 19.3 22.4 49.3 31.6 77.8 23.9 12.8-3.5 24.5-10.5 33.6-20.1 16.5-17.6 23.3-42.3 18.7-62.9z" fill="#E51D24"/>
            </svg>
            <span className="font-display font-black text-3xl text-white">Garena</span>
          </div>
          <p className="text-white/40 text-sm">Create your account — remember your credentials!</p>
        </div>

        <div className="glass rounded-2xl overflow-hidden">
          <div className="accent-line" />
          <div className="p-6 space-y-4">
            {error && (
              <div className="px-3 py-2.5 rounded-xl bg-red-500/10 border border-red-500/25 text-xs text-red-400">{error}</div>
            )}

            <form onSubmit={submit} className="space-y-4">
              {[
                { key: 'username', label: 'Username', icon: User, type: 'text', placeholder: 'Choose a username' },
                { key: 'email',    label: 'Email',    icon: Mail, type: 'email', placeholder: 'your@email.com' },
              ].map(({ key, label, icon: Icon, type, placeholder }) => (
                <div key={key} className="space-y-1.5">
                  <label className="text-xs font-semibold text-white/60 uppercase tracking-wider">{label}</label>
                  <div className="relative">
                    <Icon className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-white/30 pointer-events-none" />
                    <input
                      type={type} placeholder={placeholder} autoComplete={key}
                      value={(form as Record<string, string>)[key]}
                      onChange={e => setForm(p => ({ ...p, [key]: e.target.value }))}
                      disabled={loading}
                      className="input-dark w-full pl-10 pr-4 py-3 rounded-xl text-sm font-medium disabled:opacity-50"
                    />
                  </div>
                </div>
              ))}

              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-white/60 uppercase tracking-wider">Password</label>
                <div className="relative">
                  <Lock className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-white/30 pointer-events-none" />
                  <input
                    type={showPw ? 'text' : 'password'} autoComplete="new-password" placeholder="Min 6 characters"
                    value={form.password} onChange={e => setForm(p => ({ ...p, password: e.target.value }))}
                    disabled={loading}
                    className="input-dark w-full pl-10 pr-10 py-3 rounded-xl text-sm font-medium disabled:opacity-50"
                  />
                  <button type="button" onClick={() => setShowPw(p => !p)} className="absolute right-3 top-1/2 -translate-y-1/2 text-white/30 hover:text-white/70 transition-colors">
                    {showPw ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              {/* Warning */}
              <div className="px-3 py-2.5 rounded-xl bg-amber-500/10 border border-amber-500/20">
                <p className="text-[11px] text-amber-400/80 leading-relaxed">
                  ⚠️ Remember your username and password. There is no password recovery — these credentials are needed to claim your credits.
                </p>
              </div>

              <button type="submit" disabled={loading} className="btn-red w-full py-3.5 rounded-xl font-bold text-white text-sm flex items-center justify-center gap-2 disabled:opacity-60">
                {loading ? <><Loader2 className="w-4 h-4 animate-spin" /> Creating account...</> : 'Create Account'}
              </button>
            </form>

            <p className="text-center text-xs text-white/40">
              Already have an account?{' '}
              <Link to="/login" className="text-[#E51D24] hover:text-[#FF5A5A] font-semibold transition-colors">Sign in</Link>
            </p>
          </div>
        </div>
      </div>
    </div>
  );
};
