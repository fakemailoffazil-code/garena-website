import React from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { LogOut, CreditCard, Home, Shield } from 'lucide-react';
import { clearAuth, getUsername, getCredits, isAdmin } from '../lib/auth';

interface LayoutProps { children: React.ReactNode; credits?: number; }

export const Layout: React.FC<LayoutProps> = ({ children, credits }) => {
  const nav = useNavigate();
  const username = getUsername();
  const bal = credits ?? getCredits();
  const admin = isAdmin();

  const logout = () => { clearAuth(); nav('/login'); };

  return (
    <div className="min-h-screen" style={{ background: 'linear-gradient(135deg, #0a0205 0%, #150307 50%, #0a0205 100%)' }}>
      {/* BG glow */}
      <div className="fixed inset-0 pointer-events-none" style={{ background: 'radial-gradient(ellipse 80% 50% at 50% 0%, rgba(229,29,36,0.07) 0%, transparent 65%)' }} />

      {/* Navbar */}
      <nav className="relative z-20 border-b border-white/10" style={{ background: 'rgba(10,2,5,0.8)', backdropFilter: 'blur(20px)' }}>
        <div className="max-w-5xl mx-auto px-4 h-14 flex items-center justify-between">
          {/* Logo */}
          <Link to="/dashboard" className="flex items-center gap-2 group">
            <div className="relative w-7 h-7">
              <div className="absolute inset-0 rounded-full bg-[#E51D24]/20 blur-sm group-hover:bg-[#E51D24]/40 transition-all" />
              <svg viewBox="0 0 200 200" fill="none" className="relative w-7 h-7">
                <path d="M178.6 86.4C175.2 60.1 155.8 38.6 131.2 30.5c-4.8-1.6-9.8-2.6-14.9-3.2-6.5-.8-13.1-.7-19.5.4-23.7 4-44.2 18-56.1 38.4-1.2 2-2.2 4.1-3.1 6.3-10.4 24.3-6.2 53.2 10.9 73.1 19.3 22.4 49.3 31.6 77.8 23.9 12.8-3.5 24.5-10.5 33.6-20.1 16.5-17.6 23.3-42.3 18.7-62.9z" fill="#E51D24"/>
              </svg>
            </div>
            <span className="font-display font-black text-white text-lg tracking-tight">Garena</span>
          </Link>

          {/* Right */}
          <div className="flex items-center gap-2">
            {/* Credits badge */}
            <div className="flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-[#E51D24]/15 border border-[#E51D24]/30">
              <CreditCard className="w-3 h-3 text-[#E51D24]" />
              <span className="text-xs font-bold text-white">{bal}</span>
            </div>

            {admin && (
              <Link to="/admin" className="p-2 rounded-lg hover:bg-white/10 text-amber-400 transition-colors" title="Admin Panel">
                <Shield className="w-4 h-4" />
              </Link>
            )}

            <Link to="/dashboard" className="p-2 rounded-lg hover:bg-white/10 text-white/60 hover:text-white transition-colors">
              <Home className="w-4 h-4" />
            </Link>

            <div className="hidden sm:block text-xs text-white/40 font-medium px-1">{username}</div>

            <button onClick={logout} className="p-2 rounded-lg hover:bg-white/10 text-white/50 hover:text-red-400 transition-colors" title="Logout">
              <LogOut className="w-4 h-4" />
            </button>
          </div>
        </div>
      </nav>

      {/* Page content */}
      <main className="relative z-10 max-w-5xl mx-auto px-4 py-8 animate-fade-in">
        {children}
      </main>
    </div>
  );
};
