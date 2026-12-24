import { useState, type FormEvent } from 'react';
import { Eye, EyeOff, KeyRound, X, LogOut } from 'lucide-react';
import type { User } from '../lib/firebase';

interface ApiKeyModalProps {
  user: User;
  currentKey: string;
  isMandatory: boolean;
  onSave: (key: string) => void;
  onClose: () => void;
  onSwitchAccount: () => void;
}

export function ApiKeyModal({
  user,
  currentKey,
  isMandatory,
  onSave,
  onClose,
  onSwitchAccount,
}: ApiKeyModalProps) {
  const [inputKey, setInputKey] = useState(currentKey);
  const [showKey, setShowKey] = useState(false);
  const [error, setError] = useState<string | null>(null);

  function handleSubmit(e: FormEvent) {
    e.preventDefault();
    const trimmed = inputKey.trim();
    if (!trimmed) {
      setError('Please paste a valid Gemini API key for this Google account.');
      return;
    }
    setError(null);
    onSave(trimmed);
  }

  return (
    <div
      className="fixed inset-0 z-50 bg-black/75 backdrop-blur-xs flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="api-key-modal-title"
    >
      <div className="w-full max-w-lg bg-[#111827] border border-slate-800 rounded-xl p-6 space-y-5">
        <div className="flex items-start justify-between gap-4">
          <div className="space-y-1">
            <div className="flex items-center gap-2 text-blue-400 text-xs font-medium">
              <KeyRound className="w-4 h-4" />
              <span>Account Gemini API Key</span>
            </div>
            <h2 id="api-key-modal-title" className="font-display text-lg font-semibold text-white">
              {currentKey ? 'Update Gemini API Key' : 'Connect Gemini API Key'}
            </h2>
          </div>
          {!isMandatory && (
            <button
              type="button"
              onClick={onClose}
              aria-label="Close modal"
              className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition-colors cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>

        <div className="flex items-center justify-between gap-3 px-3.5 py-2.5 rounded-lg bg-[#0B0F17] border border-slate-800/90">
          <div className="min-w-0">
            <p className="text-xs font-medium text-white truncate">
              {user.displayName || 'Google User'}
            </p>
            <p className="text-xs text-slate-400 truncate">{user.email}</p>
          </div>
          <span className="text-[11px] font-mono text-slate-400 shrink-0">
            gemini_key_{user.uid.slice(0, 6)}&hellip;
          </span>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="space-y-1.5">
            <label htmlFor="gemini-api-key-input" className="block text-xs font-medium text-slate-300">
              Paste Gemini API Key for this account
            </label>
            <div className="relative">
              <input
                id="gemini-api-key-input"
                type={showKey ? 'text' : 'password'}
                value={inputKey}
                onChange={(e) => setInputKey(e.target.value)}
                placeholder="AIzaSy..."
                autoFocus
                className="w-full pl-3.5 pr-10 py-2.5 text-sm font-mono bg-[#0B0F17] border border-slate-700 rounded-lg text-white placeholder:text-slate-500 focus:outline-none focus:border-blue-500"
              />
              <button
                type="button"
                onClick={() => setShowKey((prev) => !prev)}
                aria-label={showKey ? 'Hide API key' : 'Show API key'}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-white cursor-pointer"
              >
                {showKey ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>
            <p className="text-xs text-slate-400">
              Stored in localStorage strictly under this Google UID. Switching accounts preserves your
              active story draft.
            </p>
          </div>

          {error && (
            <p className="text-xs text-red-400" role="alert">
              {error}
            </p>
          )}

          <div className="flex items-center justify-between gap-3 pt-2 border-t border-slate-800/80">
            <button
              type="button"
              onClick={onSwitchAccount}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-300 hover:text-white rounded-lg hover:bg-slate-800 transition-colors cursor-pointer whitespace-nowrap shrink-0"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span>Switch Account</span>
            </button>

            <div className="flex items-center gap-2">
              {!isMandatory && (
                <button
                  type="button"
                  onClick={onClose}
                  className="px-4 py-2 text-xs font-medium text-slate-300 hover:text-white rounded-lg hover:bg-slate-800 transition-colors cursor-pointer whitespace-nowrap shrink-0"
                >
                  Cancel
                </button>
              )}
              <button
                type="submit"
                className="px-4 py-2 text-xs font-semibold text-white bg-blue-600 hover:bg-blue-500 rounded-lg transition-colors cursor-pointer whitespace-nowrap shrink-0"
              >
                Save Key for Account
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
}
