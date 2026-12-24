import { useState } from 'react';
import { Clapperboard, AlertCircle, ShieldCheck, Layers, KeyRound } from 'lucide-react';
import { signInWithGoogle } from '../lib/firebase';

export function LoginGate() {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleSignIn() {
    setLoading(true);
    setError(null);
    try {
      await signInWithGoogle();
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Google Sign-In failed.';
      setError(message);
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="min-h-screen bg-[#0B0F17] text-slate-100 flex flex-col justify-between px-6 py-8">
      <header className="max-w-6xl w-full mx-auto flex items-center justify-between border-b border-slate-800/80 pb-5">
        <span className="font-display text-lg font-bold tracking-tight text-white whitespace-nowrap shrink-0">
          StoryFrame Studio
        </span>
        <span className="text-xs text-slate-400">Multi-Page Video &amp; Comic Workspace</span>
      </header>

      <main className="max-w-5xl w-full mx-auto my-auto py-12 grid grid-cols-1 lg:grid-cols-12 gap-12 items-center">
        <div className="lg:col-span-7 space-y-6">
          <div className="inline-flex items-center gap-2 text-xs font-medium text-blue-400 tracking-wide">
            <Clapperboard className="w-4 h-4" />
            <span>Stepwise Production Pipeline</span>
          </div>

          <h1
            className="font-display text-3xl sm:text-5xl font-bold tracking-tight text-white leading-[1.12]"
            style={{ textWrap: 'balance' }}
          >
            Build multi-page vertical videos and 6-panel comics without losing your draft.
          </h1>

          <p className="text-base text-slate-300 leading-relaxed max-w-2xl">
            Sign in with your Google account to bind a dedicated Gemini API key per account, run
            the 4-step story-to-scene generator, and switch accounts smoothly whenever you hit rate
            limits—while keeping every scene and preset intact.
          </p>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-6 pt-4 border-t border-slate-800/80">
            <div className="space-y-1.5">
              <div className="flex items-center gap-2 text-sm font-semibold text-white">
                <KeyRound className="w-4 h-4 text-blue-400 shrink-0" />
                <span>Per-Account Keys</span>
              </div>
              <p className="text-xs text-slate-400 leading-relaxed">
                Each Google login stores its own Gemini API key locally for clean quota rotation.
              </p>
            </div>
            <div className="space-y-1.5">
              <div className="flex items-center gap-2 text-sm font-semibold text-white">
                <Layers className="w-4 h-4 text-blue-400 shrink-0" />
                <span>Page Presets</span>
              </div>
              <p className="text-xs text-slate-400 leading-relaxed">
                Pre-configured watermarks, styles, and tones for FB HIDEKI TAKERU and custom pages.
              </p>
            </div>
            <div className="space-y-1.5">
              <div className="flex items-center gap-2 text-sm font-semibold text-white">
                <ShieldCheck className="w-4 h-4 text-blue-400 shrink-0" />
                <span>Persistent Drafts</span>
              </div>
              <p className="text-xs text-slate-400 leading-relaxed">
                Active story outlines and scene breakdowns stay saved when switching accounts.
              </p>
            </div>
          </div>
        </div>

        <div className="lg:col-span-5">
          <div className="bg-[#111827] border border-slate-800 rounded-xl p-8 space-y-6">
            <div className="space-y-2">
              <h2 className="font-display text-xl font-semibold text-white">
                Sign in to enter studio
              </h2>
              <p className="text-sm text-slate-400">
                Authenticate with Google to unlock your workspace and configure your account API key.
              </p>
            </div>

            {error && (
              <div
                role="alert"
                className="flex items-start gap-2.5 p-3.5 rounded-lg bg-red-500/10 border border-red-500/30 text-xs text-red-200"
              >
                <AlertCircle className="w-4 h-4 text-red-400 shrink-0 mt-0.5" />
                <span>{error}</span>
              </div>
            )}

            <button
              type="button"
              onClick={handleSignIn}
              disabled={loading}
              className="w-full flex items-center justify-center gap-3 px-5 py-3 rounded-lg bg-white text-slate-900 font-semibold text-sm hover:bg-slate-100 active:bg-slate-200 transition-colors cursor-pointer disabled:opacity-60 disabled:cursor-wait focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
            >
              <svg className="w-4 h-4 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
                <path
                  fill="#4285F4"
                  d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17Z"
                />
                <path
                  fill="#34A853"
                  d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.11-6.72-4.96H1.29v3.14C3.26 21.3 7.31 24 12 24Z"
                />
                <path
                  fill="#FBBC05"
                  d="M5.28 14.24c-.24-.72-.38-1.49-.38-2.24s.14-1.52.38-2.24V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.99-3.14Z"
                />
                <path
                  fill="#EA4335"
                  d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.99 3.14c.95-2.85 3.6-4.96 6.72-4.96Z"
                />
              </svg>
              <span>{loading ? 'Signing in...' : 'Sign in with Google'}</span>
            </button>

            <p className="text-xs text-slate-400 leading-relaxed">
              Your Gemini API key and page presets are stored locally in your browser keyed to your
              Google user ID.
            </p>
          </div>
        </div>
      </main>

      <footer className="max-w-6xl w-full mx-auto border-t border-slate-800/80 pt-4 flex items-center justify-between text-xs text-slate-500">
        <span>StoryFrame Studio</span>
        <span>Firebase Auth &middot; Local Draft Persistence</span>
      </footer>
    </div>
  );
}
