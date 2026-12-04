import React, { useState } from 'react';
import { Loader2, CheckCircle, Copy, CreditCard, IndianRupee } from 'lucide-react';
import { Layout } from '../components/Layout';
import { api } from '../lib/api';
import { getCredits } from '../lib/auth';

type Plan = { id: 1 | 3; label: string; amount: number; credits: number; img: string };

const PLANS: Plan[] = [
  { id: 1, label: '1 Credit',  amount: 50,  credits: 1, img: '/qr_50.jpg'  },
  { id: 3, label: '3 Credits', amount: 100, credits: 3, img: '/qr_100.jpg' },
];

export const BuyCredits: React.FC = () => {
  const [selectedPlan, setSelectedPlan] = useState<Plan>(PLANS[0]);
  const [utr, setUtr] = useState('');
  const [loading, setLoading] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [error, setError] = useState('');
  const [copied, setCopied] = useState(false);
  const credits = getCredits();

  const UPI_ID = 'fazil6dec@fam';

  const copyUpi = () => {
    navigator.clipboard.writeText(UPI_ID).catch(() => {});
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = utr.trim().toUpperCase();
    if (!/^[A-Za-z0-9]{10,22}$/.test(trimmed)) {
      setError('UTR must be 10–22 alphanumeric characters'); return;
    }
    setError(''); setLoading(true);
    const res = await api.submitUtr(trimmed, selectedPlan.id, selectedPlan.amount);
    setLoading(false);
    if (res.ok) {
      setSubmitted(true);
    } else {
      setError(res.error || 'Submission failed');
    }
  };

  if (submitted) {
    return (
      <Layout credits={credits}>
        <div className="max-w-sm mx-auto text-center space-y-6 pt-10">
          <div className="w-16 h-16 mx-auto rounded-full bg-green-500/20 flex items-center justify-center">
            <CheckCircle className="w-8 h-8 text-green-400" />
          </div>
          <div>
            <h2 className="text-xl font-black text-white">UTR Submitted!</h2>
            <p className="text-sm text-white/50 mt-2">
              Your payment is under review. Credits will be added after admin approval — usually within a few minutes.
            </p>
          </div>
          <div className="glass rounded-xl p-4 text-left space-y-2">
            <div className="flex justify-between text-xs">
              <span className="text-white/40">Plan</span>
              <span className="text-white font-semibold">{selectedPlan.label}</span>
            </div>
            <div className="flex justify-between text-xs">
              <span className="text-white/40">Amount Paid</span>
              <span className="text-white font-semibold">₹{selectedPlan.amount}</span>
            </div>
            <div className="flex justify-between text-xs">
              <span className="text-white/40">Status</span>
              <span className="text-amber-400 font-semibold">Pending Approval</span>
            </div>
          </div>
          <button onClick={() => { setSubmitted(false); setUtr(''); }} className="w-full py-3 rounded-xl border border-white/15 text-sm text-white/70 hover:bg-white/5 transition-colors">
            Submit Another Payment
          </button>
        </div>
      </Layout>
    );
  }

  return (
    <Layout credits={credits}>
      <div className="max-w-lg mx-auto space-y-6">

        <div>
          <h1 className="text-2xl font-black text-white">Buy Credits</h1>
          <p className="text-sm text-white/40 mt-1">Pay via UPI → submit your UTR → credits added after approval.</p>
        </div>

        {/* Plan selector */}
        <div className="grid grid-cols-2 gap-3">
          {PLANS.map(plan => (
            <button
              key={plan.id}
              onClick={() => setSelectedPlan(plan)}
              className={`glass rounded-2xl overflow-hidden text-left transition-all ${selectedPlan.id === plan.id ? 'ring-2 ring-[#E51D24]' : 'hover:ring-1 hover:ring-white/20'}`}
            >
              {selectedPlan.id === plan.id && <div className="accent-line" />}
              <div className="p-4 space-y-1">
                <p className="text-xs text-white/40 font-medium uppercase tracking-wider">Plan</p>
                <p className="text-xl font-black text-white">{plan.label}</p>
                <p className="text-sm font-bold text-[#E51D24]">₹{plan.amount}</p>
              </div>
            </button>
          ))}
        </div>

        {/* QR code */}
        <div className="glass rounded-2xl overflow-hidden">
          <div className="accent-line" />
          <div className="p-5 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-bold text-white">Pay ₹{selectedPlan.amount} via UPI</h2>
              <span className="text-xs px-2.5 py-1 rounded-full bg-[#E51D24]/15 border border-[#E51D24]/30 text-[#E51D24] font-bold">{selectedPlan.label}</span>
            </div>

            {/* QR Image */}
            <div className="flex justify-center">
              <div className="relative">
                <img
                  src={selectedPlan.img}
                  alt={`QR code for ₹${selectedPlan.amount}`}
                  className="w-48 h-48 object-contain rounded-xl border border-white/10 bg-white p-1"
                />
                <div className="absolute -bottom-2 left-1/2 -translate-x-1/2 px-3 py-1 rounded-full bg-[#0a0205] border border-white/15 text-xs text-white/60 whitespace-nowrap">
                  Scan to pay ₹{selectedPlan.amount}
                </div>
              </div>
            </div>

            {/* UPI ID */}
            <div className="flex items-center gap-3 px-4 py-3 rounded-xl bg-white/5 border border-white/10 mt-4">
              <IndianRupee className="w-4 h-4 text-[#E51D24] shrink-0" />
              <div className="flex-1 min-w-0">
                <p className="text-[10px] text-white/40 uppercase tracking-wider">UPI ID</p>
                <p className="text-sm font-bold text-white font-mono">{UPI_ID}</p>
              </div>
              <button onClick={copyUpi} className="shrink-0 p-1.5 rounded-lg hover:bg-white/10 transition-colors" title="Copy UPI ID">
                {copied ? <CheckCircle className="w-4 h-4 text-green-400" /> : <Copy className="w-4 h-4 text-white/50" />}
              </button>
            </div>
          </div>
        </div>

        {/* UTR form */}
        <div className="glass rounded-2xl overflow-hidden">
          <div className="accent-line" />
          <div className="p-5 space-y-4">
            <div>
              <h2 className="text-sm font-bold text-white">Submit Your UTR Number</h2>
              <p className="text-xs text-white/40 mt-0.5">After paying, find the UTR/transaction reference in your UPI app and enter it below.</p>
            </div>

            {error && (
              <div className="px-3 py-2.5 rounded-xl bg-red-500/10 border border-red-500/25 text-xs text-red-400">{error}</div>
            )}

            <form onSubmit={submit} className="space-y-4">
              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-white/60 uppercase tracking-wider">UTR / Reference Number</label>
                <input
                  type="text" placeholder="e.g. 123456789012"
                  value={utr} onChange={e => setUtr(e.target.value.toUpperCase())}
                  disabled={loading}
                  maxLength={22}
                  className="input-dark w-full px-4 py-3 rounded-xl text-sm font-mono font-medium disabled:opacity-50 tracking-widest"
                />
                <p className="text-[10px] text-white/30 pl-1">10–22 alphanumeric characters</p>
              </div>

              {/* Plan summary */}
              <div className="flex items-center justify-between px-3 py-2.5 rounded-xl bg-white/5 border border-white/10">
                <div className="flex items-center gap-2">
                  <CreditCard className="w-3.5 h-3.5 text-[#E51D24]" />
                  <span className="text-xs text-white/60">{selectedPlan.label} for ₹{selectedPlan.amount}</span>
                </div>
                <span className="text-xs font-bold text-white">+{selectedPlan.credits} credit{selectedPlan.credits > 1 ? 's' : ''}</span>
              </div>

              <button
                type="submit"
                disabled={loading || !utr.trim()}
                className="btn-red w-full py-3.5 rounded-xl font-bold text-white text-sm flex items-center justify-center gap-2 disabled:opacity-60"
              >
                {loading ? <><Loader2 className="w-4 h-4 animate-spin" /> Submitting...</> : 'Submit for Approval'}
              </button>
            </form>

            <p className="text-[11px] text-white/25 text-center leading-relaxed">
              Credits are added manually after admin verifies your payment. Usually within 5–15 minutes.
            </p>
          </div>
        </div>

      </div>
    </Layout>
  );
};
