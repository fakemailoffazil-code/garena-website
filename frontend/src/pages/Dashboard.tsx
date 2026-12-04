import React, { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { Mail, User, Loader2, CreditCard, Clock, CheckCircle, XCircle, AlertCircle, RefreshCw } from 'lucide-react';
import { Layout } from '../components/Layout';
import { api, Transaction } from '../lib/api';
import { getCredits, updateCredits } from '../lib/auth';

type OtpState = 'idle' | 'loading' | 'success' | 'error';

export const Dashboard: React.FC = () => {
  const [credits, setCredits] = useState(getCredits());
  const [email, setEmail] = useState('');
  const [garenaUser, setGarenaUser] = useState('');
  const [otpState, setOtpState] = useState<OtpState>('idle');
  const [otpMsg, setOtpMsg] = useState('');
  const [history, setHistory] = useState<Transaction[]>([]);
  const [histLoading, setHistLoading] = useState(true);

  useEffect(() => {
    api.me().then(r => {
      if (r.ok) { updateCredits(r.credits || 0); setCredits(r.credits || 0); }
    });
    api.paymentHistory().then(r => {
      setHistLoading(false);
      if (r.ok && r.transactions) setHistory(r.transactions);
    });
  }, []);

  const sendOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!email.trim() || !garenaUser.trim()) return;
    setOtpState('loading'); setOtpMsg('');
    const res = await api.resubscribe(email.trim().toLowerCase(), garenaUser.trim());
    if (res.ok) {
      setOtpState('success');
      setOtpMsg(res.message || 'OTP sent to your email!');
      const newCr = res.credits_remaining ?? credits - 1;
      updateCredits(newCr); setCredits(newCr);
    } else {
      setOtpState('error');
      setOtpMsg(res.error || 'Failed to send OTP');
      api.me().then(r => { if (r.ok) { updateCredits(r.credits || 0); setCredits(r.credits || 0); } });
    }
  };

  const reset = () => { setOtpState('idle'); setOtpMsg(''); setEmail(''); setGarenaUser(''); };

  const statusIcon = (s: string) => {
    if (s === 'approved') return <CheckCircle className="w-3.5 h-3.5 text-green-400" />;
    if (s === 'rejected') return <XCircle className="w-3.5 h-3.5 text-red-400" />;
    return <Clock className="w-3.5 h-3.5 text-amber-400" />;
  };
  const statusColor = (s: string) => {
    if (s === 'approved') return 'text-green-400';
    if (s === 'rejected') return 'text-red-400';
    return 'text-amber-400';
  };

  return (
    <Layout credits={credits}>
      <div className="space-y-6">

        {/* Credits banner */}
        <div className="glass rounded-2xl overflow-hidden">
          <div className="accent-line" />
          <div className="p-5 flex items-center justify-between flex-wrap gap-4">
            <div className="flex items-center gap-4">
              <div className="w-12 h-12 rounded-xl bg-[#E51D24]/20 flex items-center justify-center">
                <CreditCard className="w-6 h-6 text-[#E51D24]" />
              </div>
              <div>
                <p className="text-xs text-white/40 font-medium uppercase tracking-wider">Your Balance</p>
                <p className="text-3xl font-black text-white">{credits} <span className="text-base font-normal text-white/40">credits</span></p>
              </div>
            </div>
            {credits === 0 ? (
              <Link to="/buy-credits" className="btn-red px-5 py-2.5 rounded-xl font-bold text-white text-sm flex items-center gap-2">
                <CreditCard className="w-4 h-4" /> Buy Credits
              </Link>
            ) : (
              <div className="text-xs text-white/30 text-right">
                <p>1 credit = 1 OTP send</p>
                <Link to="/buy-credits" className="text-[#E51D24] hover:text-[#FF5A5A] transition-colors mt-0.5 block">Buy more →</Link>
              </div>
            )}
          </div>
        </div>

        {/* OTP Form */}
        <div className="glass rounded-2xl overflow-hidden">
          <div className="accent-line" />
          <div className="p-6">
            <h2 className="text-lg font-bold text-white mb-1">Garena Resubscribe OTP</h2>
            <p className="text-xs text-white/40 mb-5">Enter your Garena details to receive a resubscribe OTP. Costs 1 credit — refunded on failure.</p>

            {credits === 0 && otpState === 'idle' && (
              <div className="mb-4 px-4 py-3 rounded-xl bg-amber-500/10 border border-amber-500/20 flex items-start gap-3">
                <AlertCircle className="w-4 h-4 text-amber-400 mt-0.5 shrink-0" />
                <div>
                  <p className="text-sm font-semibold text-amber-400">No Credits</p>
                  <p className="text-xs text-amber-400/70 mt-0.5">You need at least 1 credit.{' '}
                    <Link to="/buy-credits" className="underline hover:text-amber-300 transition-colors">Buy credits</Link>
                  </p>
                </div>
              </div>
            )}

            {otpState === 'idle' || otpState === 'loading' ? (
              <form onSubmit={sendOtp} className="space-y-4">
                <div className="space-y-1.5">
                  <label className="text-xs font-semibold text-white/60 uppercase tracking-wider">Garena Username</label>
                  <div className="relative">
                    <User className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-white/30 pointer-events-none" />
                    <input
                      type="text" placeholder="Your Garena username"
                      value={garenaUser} onChange={e => setGarenaUser(e.target.value)}
                      disabled={otpState === 'loading' || credits === 0}
                      className="input-dark w-full pl-10 pr-4 py-3 rounded-xl text-sm font-medium disabled:opacity-50"
                    />
                  </div>
                </div>
                <div className="space-y-1.5">
                  <label className="text-xs font-semibold text-white/60 uppercase tracking-wider">Garena Email</label>
                  <div className="relative">
                    <Mail className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-white/30 pointer-events-none" />
                    <input
                      type="email" placeholder="yourgarena@email.com"
                      value={email} onChange={e => setEmail(e.target.value)}
                      disabled={otpState === 'loading' || credits === 0}
                      className="input-dark w-full pl-10 pr-4 py-3 rounded-xl text-sm font-medium disabled:opacity-50"
                    />
                  </div>
                </div>
                <button
                  type="submit"
                  disabled={otpState === 'loading' || credits === 0 || !email.trim() || !garenaUser.trim()}
                  className="btn-red w-full py-3.5 rounded-xl font-bold text-white text-sm flex items-center justify-center gap-2 disabled:opacity-50"
                >
                  {otpState === 'loading'
                    ? <><Loader2 className="w-4 h-4 animate-spin" /> Sending OTP...</>
                    : 'Send OTP (1 Credit)'}
                </button>
              </form>
            ) : otpState === 'success' ? (
              <div className="text-center space-y-4">
                <div className="w-14 h-14 mx-auto rounded-full bg-green-500/20 flex items-center justify-center">
                  <CheckCircle className="w-7 h-7 text-green-400" />
                </div>
                <div>
                  <p className="text-base font-bold text-white">OTP Sent!</p>
                  <p className="text-xs text-white/50 mt-1">{otpMsg}</p>
                </div>
                <div className="flex items-center justify-between px-4 py-2.5 rounded-xl bg-white/5 border border-white/10">
                  <span className="text-xs text-white/40">Credits remaining</span>
                  <span className="text-sm font-bold text-white">{credits}</span>
                </div>
                <button onClick={reset} className="w-full py-3 rounded-xl border border-white/15 text-sm text-white/70 hover:bg-white/5 transition-colors flex items-center justify-center gap-2">
                  <RefreshCw className="w-4 h-4" /> Send Another
                </button>
              </div>
            ) : (
              <div className="text-center space-y-4">
                <div className="w-14 h-14 mx-auto rounded-full bg-red-500/20 flex items-center justify-center">
                  <XCircle className="w-7 h-7 text-red-400" />
                </div>
                <div>
                  <p className="text-base font-bold text-white">Failed</p>
                  <p className="text-xs text-white/50 mt-1">{otpMsg}</p>
                  <p className="text-xs text-green-400/70 mt-1">Your credit has been refunded.</p>
                </div>
                <button onClick={reset} className="w-full py-3 rounded-xl border border-white/15 text-sm text-white/70 hover:bg-white/5 transition-colors flex items-center justify-center gap-2">
                  <RefreshCw className="w-4 h-4" /> Try Again
                </button>
              </div>
            )}
          </div>
        </div>

        {/* Payment history */}
        <div className="glass rounded-2xl overflow-hidden">
          <div className="accent-line" />
          <div className="p-6">
            <h2 className="text-lg font-bold text-white mb-5">Payment History</h2>
            {histLoading ? (
              <div className="flex items-center justify-center py-8">
                <Loader2 className="w-5 h-5 text-white/30 animate-spin" />
              </div>
            ) : history.length === 0 ? (
              <div className="text-center py-8">
                <CreditCard className="w-8 h-8 text-white/15 mx-auto mb-2" />
                <p className="text-sm text-white/30">No payments yet</p>
                <Link to="/buy-credits" className="text-xs text-[#E51D24] hover:text-[#FF5A5A] mt-1 block transition-colors">
                  Buy your first credits →
                </Link>
              </div>
            ) : (
              <div className="space-y-2">
                {history.map(tx => (
                  <div key={tx.id} className="flex items-center justify-between px-4 py-3 rounded-xl bg-white/5 border border-white/8">
                    <div className="flex items-center gap-3 min-w-0">
                      {statusIcon(tx.status)}
                      <div className="min-w-0">
                        <p className="text-xs font-semibold text-white truncate font-mono">UTR: {tx.utr}</p>
                        <p className="text-[11px] text-white/40 mt-0.5">₹{tx.amount} · {tx.credits} credit{tx.credits !== 1 ? 's' : ''}</p>
                      </div>
                    </div>
                    <div className="text-right shrink-0 ml-3">
                      <p className={`text-xs font-bold capitalize ${statusColor(tx.status)}`}>{tx.status}</p>
                      <p className="text-[10px] text-white/30 mt-0.5">
                        {new Date(tx.created_at).toLocaleDateString('en-IN', { day: '2-digit', month: 'short' })}
                      </p>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

      </div>
    </Layout>
  );
};
