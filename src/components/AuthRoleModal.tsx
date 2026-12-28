import React, { useState } from 'react';
import { X, Shield, KeyRound } from 'lucide-react';
import { loginScadaUser } from '../lib/api';
import { ROLE_LABELS, getRoleCapabilities } from '../../packages/shared/src/rbac';
import { SEED_USERS } from '../../packages/shared/src/seed-data';
import type { ScadaUser } from '../../packages/shared/src/types';

interface AuthRoleModalProps {
  open: boolean;
  currentUser: ScadaUser;
  onClose: () => void;
  onSelectUser: (user: ScadaUser) => void;
}

export const AuthRoleModal: React.FC<AuthRoleModalProps> = ({
  open,
  currentUser,
  onClose,
  onSelectUser,
}) => {
  const [email, setEmail] = useState('admin@example.com');
  const [password, setPassword] = useState('admin123');
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  if (!open) return null;

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError(null);
    try {
      const user = await loginScadaUser(email, password);
      onSelectUser(user);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Login failed.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="rbac-modal-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4"
    >
      <div className="w-full max-w-2xl rounded-lg border border-[#2D3848] bg-[#151B23] text-[#E8EEF5] shadow-2xl">
        <div className="flex items-center justify-between border-b border-[#25303E] px-5 py-4">
          <div className="flex items-center gap-2">
            <Shield className="h-4 w-4 text-blue-400" aria-hidden="true" />
            <h2 id="rbac-modal-title" className="text-base font-semibold text-white">
              SCADA Operator Sign-In & RBAC Role Matrix
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close role dialog"
            className="rounded p-1.5 text-slate-400 hover:bg-slate-800 hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 divide-y md:divide-y-0 md:divide-x divide-[#25303E]">
          {/* Credential Sign-In */}
          <form onSubmit={handleLogin} className="p-5 space-y-4">
            <div className="flex items-center gap-2 text-xs font-semibold text-slate-200">
              <KeyRound className="h-3.5 w-3.5 text-slate-400" aria-hidden="true" />
              Authenticate with Credentials
            </div>
            <div className="space-y-3 text-xs">
              <div>
                <label htmlFor="scada-email" className="block text-slate-400 mb-1">
                  Operator Email
                </label>
                <input
                  id="scada-email"
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="w-full rounded border border-[#2D3848] bg-[#0E1217] px-3 py-2 text-white focus:border-blue-500 focus:outline-none"
                />
              </div>
              <div>
                <label htmlFor="scada-password" className="block text-slate-400 mb-1">
                  Password
                </label>
                <input
                  id="scada-password"
                  type="password"
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="w-full rounded border border-[#2D3848] bg-[#0E1217] px-3 py-2 text-white focus:border-blue-500 focus:outline-none"
                />
              </div>
            </div>
            {error && <p className="text-xs text-red-400">{error}</p>}
            <button
              type="submit"
              disabled={loading}
              className="w-full rounded bg-blue-600 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-500 disabled:opacity-50"
            >
              {loading ? 'Verifying...' : 'Sign In'}
            </button>
            <p className="text-[11px] text-slate-500">
              Default seeded Admin: <span className="font-mono text-slate-300">admin@example.com</span> /{' '}
              <span className="font-mono text-slate-300">admin123</span>
            </p>
          </form>

          {/* Instant RBAC Role Switcher for Testing Permissions */}
          <div className="p-5 space-y-3">
            <div className="text-xs font-semibold text-slate-200">
              Quick Role Switch (Sandbox RBAC Verification)
            </div>
            <div className="space-y-2">
              {SEED_USERS.map((u) => {
                const caps = getRoleCapabilities(u.role);
                const active = currentUser.email === u.email;
                return (
                  <button
                    key={u.id}
                    type="button"
                    onClick={() => {
                      const { passwordPlain: _pwd, ...clean } = u;
                      onSelectUser(clean);
                      onClose();
                    }}
                    className={`w-full rounded border p-3 text-left transition-colors ${
                      active
                        ? 'border-blue-500 bg-blue-950/35'
                        : 'border-[#25303E] bg-[#0E1217] hover:border-[#3A4A5E]'
                    }`}
                  >
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-semibold text-white">{ROLE_LABELS[u.role]}</span>
                      <span className="font-mono text-[10px] text-blue-400">{u.role}</span>
                    </div>
                    <div className="mt-1 text-[11px] text-slate-400">
                      {u.name} · {u.email}
                    </div>
                    <div className="mt-1.5 text-[10px] font-mono text-slate-500">
                      Cmd:{caps.canWriteSetpointOrControl ? 'YES' : 'LOCK'} · Ack:
                      {caps.canAcknowledgeAlarm ? 'YES' : 'LOCK'} · TagCfg:
                      {caps.canConfigureTagsAndScaling ? 'YES' : 'LOCK'}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
