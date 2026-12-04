import React, { useState, useEffect } from 'react';
import { Loader2, Users, CreditCard, Activity, CheckCircle, XCircle, Ban, Plus, Search, RefreshCw } from 'lucide-react';
import { Layout } from '../components/Layout';
import { api, AdminStats, AdminUser, AdminTransaction } from '../lib/api';

type Tab = 'overview' | 'users' | 'transactions';

export const AdminPanel: React.FC = () => {
  const [tab, setTab] = useState<Tab>('overview');
  const [stats, setStats] = useState<AdminStats | null>(null);
  const [users, setUsers] = useState<AdminUser[]>([]);
  const [txns, setTxns] = useState<AdminTransaction[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [creditsInput, setCreditsInput] = useState<Record<string, string>>({});
  const [actionMsg, setActionMsg] = useState('');

  const load = async () => {
    setLoading(true);
    const [sRes, uRes, tRes] = await Promise.all([
      api.adminStats(), api.adminUsers(), api.adminTransactions(),
    ]);
    if (sRes.ok) setStats(sRes);
    if (uRes.ok && uRes.users) setUsers(uRes.users);
    if (tRes.ok && tRes.transactions) setTxns(tRes.transactions);
    setLoading(false);
  };

  useEffect(() => { load(); }, []);

  const flash = (msg: string) => { setActionMsg(msg); setTimeout(() => setActionMsg(''), 3000); };

  const toggleBan = async (username: string, banned: boolean) => {
    const res = await api.adminBan(username, !banned);
    if (res.ok) { flash(`${username} ${!banned ? 'banned' : 'unbanned'}`); load(); }
    else flash(res.error || 'Action failed');
  };

  const addCredits = async (username: string) => {
    const n = parseInt(creditsInput[username] || '0', 10);
    if (!n || n < 1) { flash('Enter a valid number'); return; }
    const res = await api.adminAddCredits(username, n);
    if (res.ok) { flash(`Added ${n} credit(s) to ${username}`); setCreditsInput(p => ({ ...p, [username]: '' })); load(); }
    else flash(res.error || 'Failed');
  };

  const approveUtr = async (utr: string, approve: boolean) => {
    const res = await api.adminApproveUtr(utr, approve);
    if (res.ok) { flash(`UTR ${utr} ${approve ? 'approved' : 'rejected'}`); load(); }
    else flash(res.error || 'Failed');
  };

  const filteredUsers = users.filter(u =>
    u.username.toLowerCase().includes(search.toLowerCase()) ||
    u.email.toLowerCase().includes(search.toLowerCase())
  );
  const pendingTxns = txns.filter(t => t.status === 'pending');
  const doneTxns = txns.filter(t => t.status !== 'pending');

  return (
    <Layout>
      <div className="space-y-5">

        <div className="flex items-center justify-between flex-wrap gap-3">
          <div>
            <h1 className="text-2xl font-black text-white">Admin Panel</h1>
            <p className="text-xs text-white/40 mt-0.5">Manage users, credits & payment approvals</p>
          </div>
          <button onClick={load} className="flex items-center gap-2 px-3 py-2 rounded-lg border border-white/15 text-xs text-white/60 hover:bg-white/5 transition-colors">
            <RefreshCw className="w-3.5 h-3.5" /> Refresh
          </button>
        </div>

        {actionMsg && (
          <div className="px-4 py-2.5 rounded-xl bg-green-500/10 border border-green-500/25 text-sm text-green-400 font-medium">{actionMsg}</div>
        )}

        {/* Tabs */}
        <div className="flex gap-1 p-1 rounded-xl bg-white/5 border border-white/10">
          {(['overview', 'users', 'transactions'] as Tab[]).map(t => (
            <button
              key={t}
              onClick={() => setTab(t)}
              className={`flex-1 py-2 rounded-lg text-xs font-bold capitalize transition-all ${tab === t ? 'bg-[#E51D24] text-white shadow' : 'text-white/50 hover:text-white'}`}
            >
              {t}
              {t === 'transactions' && pendingTxns.length > 0 && (
                <span className="ml-1.5 inline-flex items-center justify-center w-4 h-4 rounded-full bg-amber-500 text-[10px] text-black font-black">{pendingTxns.length}</span>
              )}
            </button>
          ))}
        </div>

        {loading ? (
          <div className="flex items-center justify-center py-16">
            <Loader2 className="w-6 h-6 text-white/30 animate-spin" />
          </div>
        ) : tab === 'overview' ? (
          <div className="space-y-4">
            {/* Stat cards */}
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              {[
                { label: 'Total Users', value: stats?.total_users ?? 0, icon: Users, color: 'text-blue-400' },
                { label: 'Active Users', value: stats?.active_users ?? 0, icon: Activity, color: 'text-green-400' },
                { label: 'Total Revenue', value: `₹${stats?.total_revenue ?? 0}`, icon: CreditCard, color: 'text-[#E51D24]' },
                { label: 'OTPs Today', value: stats?.otps_today ?? 0, icon: Activity, color: 'text-amber-400' },
              ].map(({ label, value, icon: Icon, color }) => (
                <div key={label} className="glass rounded-xl p-4 space-y-2">
                  <Icon className={`w-5 h-5 ${color}`} />
                  <p className="text-2xl font-black text-white">{value}</p>
                  <p className="text-[11px] text-white/40">{label}</p>
                </div>
              ))}
            </div>

            {/* Pending approvals preview */}
            {pendingTxns.length > 0 && (
              <div className="glass rounded-2xl overflow-hidden">
                <div className="accent-line" />
                <div className="p-5">
                  <div className="flex items-center justify-between mb-4">
                    <h3 className="text-sm font-bold text-white">Pending Approvals</h3>
                    <span className="px-2 py-0.5 rounded-full bg-amber-500/20 text-amber-400 text-xs font-bold">{pendingTxns.length}</span>
                  </div>
                  <div className="space-y-2">
                    {pendingTxns.slice(0, 5).map(tx => (
                      <div key={tx.id} className="flex items-center gap-3 px-3 py-2.5 rounded-xl bg-white/5 border border-white/8">
                        <div className="flex-1 min-w-0">
                          <p className="text-xs font-semibold text-white truncate">{tx.username}</p>
                          <p className="text-[11px] text-white/40 mt-0.5">UTR: {tx.utr} · ₹{tx.amount} · {tx.credits} credit{tx.credits > 1 ? 's' : ''}</p>
                        </div>
                        <div className="flex gap-1.5 shrink-0">
                          <button onClick={() => approveUtr(tx.utr, true)} className="p-1.5 rounded-lg bg-green-500/20 hover:bg-green-500/40 transition-colors" title="Approve">
                            <CheckCircle className="w-4 h-4 text-green-400" />
                          </button>
                          <button onClick={() => approveUtr(tx.utr, false)} className="p-1.5 rounded-lg bg-red-500/20 hover:bg-red-500/40 transition-colors" title="Reject">
                            <XCircle className="w-4 h-4 text-red-400" />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                  {pendingTxns.length > 5 && (
                    <button onClick={() => setTab('transactions')} className="w-full mt-3 text-xs text-[#E51D24] hover:text-[#FF5A5A] transition-colors">
                      View all {pendingTxns.length} pending →
                    </button>
                  )}
                </div>
              </div>
            )}

            {/* Revenue breakdown */}
            <div className="glass rounded-xl p-4 space-y-3">
              <h3 className="text-sm font-bold text-white">Revenue Breakdown</h3>
              {[
                { label: 'Total Revenue', value: `₹${stats?.total_revenue ?? 0}` },
                { label: 'Pending Revenue', value: `₹${stats?.pending_revenue ?? 0}` },
                { label: 'Credits Issued', value: stats?.credits_issued ?? 0 },
                { label: 'Credits Used', value: stats?.credits_used ?? 0 },
              ].map(({ label, value }) => (
                <div key={label} className="flex justify-between text-xs">
                  <span className="text-white/40">{label}</span>
                  <span className="font-bold text-white">{value}</span>
                </div>
              ))}
            </div>
          </div>

        ) : tab === 'users' ? (
          <div className="space-y-4">
            {/* Search */}
            <div className="relative">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-white/30 pointer-events-none" />
              <input
                type="text" placeholder="Search by username or email…"
                value={search} onChange={e => setSearch(e.target.value)}
                className="input-dark w-full pl-10 pr-4 py-3 rounded-xl text-sm"
              />
            </div>

            <div className="space-y-2">
              {filteredUsers.map(u => (
                <div key={u.username} className="glass rounded-xl overflow-hidden">
                  <div className="p-4 space-y-3">
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <div className="flex items-center gap-2 flex-wrap">
                          <p className="text-sm font-bold text-white">{u.username}</p>
                          {u.is_banned && <span className="text-[10px] px-1.5 py-0.5 rounded bg-red-500/20 text-red-400 font-bold">BANNED</span>}
                          {u.is_admin && <span className="text-[10px] px-1.5 py-0.5 rounded bg-amber-500/20 text-amber-400 font-bold">ADMIN</span>}
                        </div>
                        <p className="text-[11px] text-white/40 mt-0.5">{u.email}</p>
                        <div className="flex items-center gap-3 mt-1 flex-wrap">
                          <span className="text-[11px] text-white/40">Credits: <span className="text-white font-semibold">{u.credits}</span></span>
                          <span className="text-[11px] text-white/40">OTPs: <span className="text-white font-semibold">{u.otp_count}</span></span>
                          <span className="text-[11px] text-white/40">Joined: <span className="text-white font-semibold">{new Date(u.created_at).toLocaleDateString('en-IN')}</span></span>
                        </div>
                      </div>
                      {!u.is_admin && (
                        <button
                          onClick={() => toggleBan(u.username, u.is_banned)}
                          className={`shrink-0 flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-bold transition-colors ${u.is_banned ? 'bg-green-500/15 text-green-400 hover:bg-green-500/30' : 'bg-red-500/15 text-red-400 hover:bg-red-500/30'}`}
                        >
                          <Ban className="w-3 h-3" />
                          {u.is_banned ? 'Unban' : 'Ban'}
                        </button>
                      )}
                    </div>
                    {/* Add credits */}
                    {!u.is_admin && (
                      <div className="flex gap-2">
                        <input
                          type="number" min="1" max="100" placeholder="Credits to add"
                          value={creditsInput[u.username] || ''}
                          onChange={e => setCreditsInput(p => ({ ...p, [u.username]: e.target.value }))}
                          className="input-dark flex-1 px-3 py-2 rounded-lg text-xs"
                        />
                        <button
                          onClick={() => addCredits(u.username)}
                          className="flex items-center gap-1.5 px-3 py-2 rounded-lg bg-[#E51D24]/20 hover:bg-[#E51D24]/40 text-[#E51D24] text-xs font-bold transition-colors whitespace-nowrap"
                        >
                          <Plus className="w-3 h-3" /> Add
                        </button>
                      </div>
                    )}
                  </div>
                </div>
              ))}
              {filteredUsers.length === 0 && (
                <div className="text-center py-8 text-sm text-white/30">No users found</div>
              )}
            </div>
          </div>

        ) : (
          <div className="space-y-4">
            {/* Pending */}
            {pendingTxns.length > 0 && (
              <div>
                <h3 className="text-xs font-bold text-amber-400 uppercase tracking-wider mb-2">Pending Approval ({pendingTxns.length})</h3>
                <div className="space-y-2">
                  {pendingTxns.map(tx => (
                    <div key={tx.id} className="glass rounded-xl p-4 border border-amber-500/20">
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0">
                          <p className="text-sm font-bold text-white">{tx.username}</p>
                          <p className="text-xs text-white/50 mt-0.5 font-mono">UTR: {tx.utr}</p>
                          <div className="flex items-center gap-3 mt-1">
                            <span className="text-xs text-white/40">₹{tx.amount}</span>
                            <span className="text-xs text-white/40">{tx.credits} credit{tx.credits > 1 ? 's' : ''}</span>
                            <span className="text-xs text-white/30">{new Date(tx.created_at).toLocaleString('en-IN')}</span>
                          </div>
                        </div>
                        <div className="flex gap-1.5 shrink-0">
                          <button onClick={() => approveUtr(tx.utr, true)} title="Approve" className="p-2 rounded-lg bg-green-500/20 hover:bg-green-500/40 transition-colors">
                            <CheckCircle className="w-4 h-4 text-green-400" />
                          </button>
                          <button onClick={() => approveUtr(tx.utr, false)} title="Reject" className="p-2 rounded-lg bg-red-500/20 hover:bg-red-500/40 transition-colors">
                            <XCircle className="w-4 h-4 text-red-400" />
                          </button>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Completed */}
            <div>
              <h3 className="text-xs font-bold text-white/40 uppercase tracking-wider mb-2">History ({doneTxns.length})</h3>
              <div className="space-y-2">
                {doneTxns.map(tx => (
                  <div key={tx.id} className="glass rounded-xl p-4">
                    <div className="flex items-center justify-between gap-3">
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <p className="text-sm font-bold text-white">{tx.username}</p>
                          <span className={`text-[10px] px-1.5 py-0.5 rounded font-bold ${tx.status === 'approved' ? 'bg-green-500/15 text-green-400' : 'bg-red-500/15 text-red-400'}`}>
                            {tx.status.toUpperCase()}
                          </span>
                        </div>
                        <p className="text-xs text-white/50 mt-0.5 font-mono">UTR: {tx.utr}</p>
                        <div className="flex gap-3 mt-0.5">
                          <span className="text-xs text-white/40">₹{tx.amount} · {tx.credits} credit{tx.credits > 1 ? 's' : ''}</span>
                        </div>
                      </div>
                      <span className="text-[11px] text-white/30 shrink-0">
                        {new Date(tx.created_at).toLocaleDateString('en-IN', { day: '2-digit', month: 'short' })}
                      </span>
                    </div>
                  </div>
                ))}
                {doneTxns.length === 0 && (
                  <div className="text-center py-6 text-sm text-white/30">No completed transactions</div>
                )}
              </div>
            </div>
          </div>
        )}

      </div>
    </Layout>
  );
};
