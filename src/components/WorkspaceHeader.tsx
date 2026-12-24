import { KeyRound, LogOut } from 'lucide-react';
import type { User } from '../lib/firebase';

export type WorkspaceTab = 'builder' | 'presets';

interface WorkspaceHeaderProps {
  user: User;
  hasApiKey: boolean;
  activeTab: WorkspaceTab;
  onSelectTab: (tab: WorkspaceTab) => void;
  onOpenApiKeyModal: () => void;
  onSwitchAccount: () => void;
}

export function WorkspaceHeader({
  user,
  hasApiKey,
  activeTab,
  onSelectTab,
  onOpenApiKeyModal,
  onSwitchAccount,
}: WorkspaceHeaderProps) {
  const initials = (user.displayName || user.email || 'U')
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() || '')
    .join('');

  return (
    <header className="sticky top-0 z-30 bg-[#0B0F17]/95 backdrop-blur-sm border-b border-slate-800/90">
      <div className="max-w-[1440px] mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-6">
        <span className="font-display text-lg font-bold tracking-tight text-white whitespace-nowrap shrink-0">
          StoryFrame Studio
        </span>

        <nav className="flex items-center gap-6" aria-label="Primary">
          <button
            type="button"
            onClick={() => onSelectTab('builder')}
            className={`text-sm font-medium py-1 border-b-2 transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
              activeTab === 'builder'
                ? 'border-blue-500 text-white'
                : 'border-transparent text-slate-400 hover:text-slate-200'
            }`}
          >
            Video &amp; Comic Builder
          </button>
          <button
            type="button"
            onClick={() => onSelectTab('presets')}
            className={`text-sm font-medium py-1 border-b-2 transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
              activeTab === 'presets'
                ? 'border-blue-500 text-white'
                : 'border-transparent text-slate-400 hover:text-slate-200'
            }`}
          >
            Page Presets
          </button>
        </nav>

        <div className="flex items-center gap-3 shrink-0">
          <div className="hidden md:flex items-center gap-2.5 pr-3 border-r border-slate-800">
            {user.photoURL ? (
              <img
                src={user.photoURL}
                alt={user.displayName || 'Google avatar'}
                referrerPolicy="no-referrer"
                className="w-7 h-7 rounded-full object-cover border border-slate-700"
              />
            ) : (
              <div className="w-7 h-7 rounded-full bg-slate-800 border border-slate-700 flex items-center justify-center text-xs font-semibold text-slate-200">
                {initials}
              </div>
            )}
            <div className="text-left leading-tight max-w-[180px]">
              <p className="text-xs font-medium text-white truncate">
                {user.displayName || 'Google Account'}
              </p>
              <p className="text-[11px] text-slate-400 truncate">{user.email}</p>
            </div>
          </div>

          <button
            type="button"
            onClick={onOpenApiKeyModal}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
              hasApiKey
                ? 'bg-slate-800/80 border-slate-700 text-slate-200 hover:bg-slate-700/80 hover:text-white'
                : 'bg-amber-500/15 border-amber-500/40 text-amber-300 hover:bg-amber-500/25'
            }`}
          >
            <KeyRound className="w-3.5 h-3.5" />
            <span>{hasApiKey ? 'API Key' : 'Set API Key'}</span>
          </button>

          <button
            type="button"
            onClick={onSwitchAccount}
            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold text-white bg-blue-600 hover:bg-blue-500 rounded-lg transition-colors cursor-pointer whitespace-nowrap shrink-0"
          >
            <LogOut className="w-3.5 h-3.5" />
            <span>Switch Account</span>
          </button>
        </div>
      </div>
    </header>
  );
}
