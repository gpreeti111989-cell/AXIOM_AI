import { useCallback, useEffect, useMemo, useState } from 'react';
import { onAuthStateChanged, signOut, type User } from 'firebase/auth';
import { doc, getDoc } from 'firebase/firestore';
import { Heart, Infinity as InfinityIcon, LogOut, Moon, Sun } from 'lucide-react';
import {
  ADMIN_EMAIL,
  type AdminEmailGrant,
  type AppConfig,
  type UserProfile,
  type WorkspaceTab,
} from './types/studio';
import {
  auth,
  claimLoveBonus,
  db,
  DEFAULT_APP_CONFIG,
  ensureUserProfile,
  isAdminEmail,
  loadGlobalConfig,
  recordTokenUsage,
  saveGlobalConfig,
  subscribeToGlobalConfig,
} from './lib/firebase';
import { GeminiLogo } from './components/GeminiLogo';
import { AuthGate } from './components/AuthGate';
import { ChatWorkspace } from './components/ChatWorkspace';
import { IdeaStudioWorkspace } from './components/IdeaStudioWorkspace';
import { ProblemSolverView } from './components/ProblemSolverView';
import { InteractivePreviewView } from './components/InteractivePreviewView';
import { AdminPanel } from './components/AdminPanel';
import { LoveBonusModal } from './components/LoveBonusModal';

const STORAGE_THEME_KEY = 'aurachat_theme_v1';

export default function App() {
  const [hasExplicitTheme, setHasExplicitTheme] = useState<boolean>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_THEME_KEY);
      return saved === 'light' || saved === 'dark';
    } catch {
      return false;
    }
  });

  const [theme, setTheme] = useState<'light' | 'dark'>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_THEME_KEY);
      if (saved === 'light' || saved === 'dark') return saved;
    } catch {
      // ignore
    }
    return 'dark';
  });

  const [authReady, setAuthReady] = useState(false);
  const [firebaseUser, setFirebaseUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [adminGrant, setAdminGrant] = useState<AdminEmailGrant | null>(null);
  const [appConfig, setAppConfig] = useState<AppConfig>(DEFAULT_APP_CONFIG);
  const [activeTab, setActiveTab] = useState<WorkspaceTab>('chat');
  const [loveModalOpen, setLoveModalOpen] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [bootError, setBootError] = useState<string | null>(null);

  useEffect(() => {
    const root = document.documentElement;
    if (theme === 'dark') {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
    if (hasExplicitTheme) {
      try {
        localStorage.setItem(STORAGE_THEME_KEY, theme);
      } catch {
        // ignore
      }
    }
  }, [theme, hasExplicitTheme]);

  const selectTheme = useCallback((nextTheme: 'light' | 'dark') => {
    setHasExplicitTheme(true);
    setTheme(nextTheme);
  }, []);

  const hydrateUserSession = useCallback(
    async (user: User | null) => {
      if (!user) {
        setProfile(null);
        setAdminGrant(null);
        setAuthReady(true);
        return;
      }
      if (!user.emailVerified) {
        setProfile(null);
        setAdminGrant(null);
        setAuthReady(true);
        return;
      }

      try {
        setBootError(null);
        let cfg = DEFAULT_APP_CONFIG;
        try {
          cfg = await loadGlobalConfig();
        } catch {
          cfg = DEFAULT_APP_CONFIG;
        }

        const { profile: userProfile, adminGrant: grant } = await ensureUserProfile(user, cfg);
        setProfile(userProfile);
        setAdminGrant(grant);

        if (isAdminEmail(user.email) && user.emailVerified) {
          const cfgSnap = await getDoc(doc(db, 'app_config', 'global'));
          if (!cfgSnap.exists() || cfgSnap.data()?.appName === 'AuraChat AI') {
            await saveGlobalConfig(cfg, user.email || ADMIN_EMAIL);
          }
        }
        setAppConfig(cfg);
        if (!hasExplicitTheme && (cfg.defaultTheme === 'light' || cfg.defaultTheme === 'dark')) {
          setTheme(cfg.defaultTheme);
        }
      } catch (err) {
        setBootError(err instanceof Error ? err.message : 'Unable to load workspace profile.');
      } finally {
        setAuthReady(true);
      }
    },
    [hasExplicitTheme]
  );

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (user) => {
      setFirebaseUser(user);
      void hydrateUserSession(user);
    });
    return unsubscribe;
  }, [hydrateUserSession]);

  // Live-sync global Admin config across all signed-in user emails
  useEffect(() => {
    if (!firebaseUser || !firebaseUser.emailVerified) return;
    const unsubscribe = subscribeToGlobalConfig(
      (nextCfg) => {
        setAppConfig(nextCfg);
        if (
          !hasExplicitTheme &&
          (nextCfg.defaultTheme === 'light' || nextCfg.defaultTheme === 'dark')
        ) {
          setTheme(nextCfg.defaultTheme);
        }
      },
      () => {
        // Keep current config if transient listener error occurs
      }
    );
    return unsubscribe;
  }, [firebaseUser, hasExplicitTheme]);

  const isAdmin = useMemo(
    () =>
      Boolean(
        profile &&
          profile.role === 'admin' &&
          (isAdminEmail(profile.email) || adminGrant?.canAccessAdminPanel)
      ),
    [profile, adminGrant]
  );

  useEffect(() => {
    if (activeTab === 'admin' && !isAdmin) {
      setActiveTab('chat');
    } else if (activeTab === 'studio' && !appConfig.enableIdeaStudio) {
      setActiveTab('chat');
    } else if (activeTab === 'solver' && !appConfig.enableProblemSolver) {
      setActiveTab('chat');
    } else if (activeTab === 'preview' && !appConfig.enableInteractivePreview) {
      setActiveTab('chat');
    }
  }, [
    activeTab,
    isAdmin,
    appConfig.enableIdeaStudio,
    appConfig.enableProblemSolver,
    appConfig.enableInteractivePreview,
  ]);

  const trialDaysLeft = useMemo(() => {
    if (!profile) return 0;
    if (profile.isUnlimited) return 9999;
    return Math.max(
      0,
      Math.ceil((new Date(profile.trialEndsAt).getTime() - Date.now()) / 86400000)
    );
  }, [profile]);

  const tokensRemaining = useMemo(() => {
    if (!profile) return 0;
    if (profile.isUnlimited) return Number.POSITIVE_INFINITY;
    return Math.max(0, profile.tokenLimit - profile.tokensUsed);
  }, [profile]);

  const quotaStatus = useMemo(() => {
    if (!profile) return { canUse: false, reason: 'Please sign in to continue.' };
    if (profile.isUnlimited) return { canUse: true, reason: null };
    if (trialDaysLeft <= 0) {
      return {
        canUse: false,
        reason: `Your ${profile.trialDays}-day trial period has ended. Contact the admin to extend access.`,
      };
    }
    if (tokensRemaining <= 0) {
      return {
        canUse: false,
        reason: profile.lovedAppBonusClaimed
          ? 'You have used all available tokens.'
          : `You used your starter tokens! Claim +${appConfig.loveBonusTokens.toLocaleString()} bonus tokens if you love the app.`,
      };
    }
    return { canUse: true, reason: null };
  }, [profile, trialDaysLeft, tokensRemaining, appConfig.loveBonusTokens]);

  async function handleTokensConsumed(delta: number) {
    if (!profile || profile.isUnlimited) return;
    const nextUsed = await recordTokenUsage(profile, delta);
    setProfile((prev) => (prev ? { ...prev, tokensUsed: nextUsed } : prev));
  }

  async function handleClaimLoveBonus(feedback: string) {
    if (!profile) return;
    const bonus = appConfig.loveBonusTokens;
    const nextLimit = await claimLoveBonus(profile, feedback, bonus);
    setProfile((prev) =>
      prev
        ? {
            ...prev,
            lovedAppBonusClaimed: true,
            loveFeedback: feedback,
            tokenLimit: nextLimit,
          }
        : prev
    );
    setNotice(`Thank you! +${bonus.toLocaleString()} bonus tokens have been added to your account.`);
    setTimeout(() => setNotice(null), 4000);
  }

  if (!authReady) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center gap-3 bg-slate-50 dark:bg-[#090D16] text-slate-900 dark:text-slate-100">
        <GeminiLogo size={36} />
        <p className="text-xs font-medium text-slate-600 dark:text-slate-400">
          Loading {appConfig.appName}...
        </p>
      </div>
    );
  }

  if (!firebaseUser || !firebaseUser.emailVerified || !profile) {
    return (
      <AuthGate
        unverifiedUser={firebaseUser && !firebaseUser.emailVerified ? firebaseUser : null}
        theme={theme}
        onToggleTheme={() => selectTheme(theme === 'dark' ? 'light' : 'dark')}
        onVerificationRefreshed={() => hydrateUserSession(auth.currentUser)}
      />
    );
  }

  const navItems: Array<{ id: WorkspaceTab; label: string; enabled: boolean }> = [
    { id: 'chat', label: 'Chat AI', enabled: true },
    { id: 'studio', label: 'Idea Studio', enabled: appConfig.enableIdeaStudio },
    { id: 'solver', label: 'Problem Solver', enabled: appConfig.enableProblemSolver },
    { id: 'preview', label: 'Live Apps', enabled: appConfig.enableInteractivePreview },
    { id: 'admin', label: 'Admin Panel', enabled: isAdmin },
  ];

  const visibleNav = navItems.filter((item) => item.enabled);

  return (
    <div className="min-h-screen flex flex-col bg-slate-50 text-slate-900 dark:bg-[#090D16] dark:text-slate-100 transition-colors duration-200">
      {/* Top Bar Contract: 3 Clean Zones */}
      <header className="sticky top-0 z-30 bg-white/95 dark:bg-[#090D16]/95 backdrop-blur border-b border-slate-200 dark:border-slate-800">
        <div className="max-w-[1440px] mx-auto px-4 sm:px-6 h-14 flex items-center justify-between gap-8">
          {/* Zone 1: Brand Wordmark + Logo */}
          <button
            type="button"
            onClick={() => setActiveTab('chat')}
            className="flex items-center gap-2.5 shrink-0 whitespace-nowrap"
          >
            <GeminiLogo size={24} />
            <span className="font-display text-lg font-bold tracking-tight text-slate-900 dark:text-slate-100">
              {appConfig.appName}
            </span>
          </button>

          {/* Zone 2: Single-Line Navigation Links */}
          <nav
            aria-label="Primary navigation"
            className="flex items-center gap-5 sm:gap-7 overflow-x-auto"
          >
            {visibleNav.map((item) => {
              const isActive = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setActiveTab(item.id)}
                  className={`py-4 text-xs sm:text-sm font-medium border-b-2 transition-colors whitespace-nowrap shrink-0 ${
                    isActive
                      ? 'border-blue-600 text-blue-600 dark:border-cyan-400 dark:text-cyan-400'
                      : 'border-transparent text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
                  }`}
                >
                  {item.label}
                </button>
              );
            })}
          </nav>

          {/* Zone 3: 1 Primary Action */}
          <div className="shrink-0">
            <button
              type="button"
              onClick={() => void signOut(auth)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-lg bg-slate-900 text-white hover:bg-slate-800 dark:bg-slate-100 dark:text-slate-950 dark:hover:bg-white transition-colors whitespace-nowrap shrink-0"
            >
              <LogOut className="w-3.5 h-3.5" />
              Sign Out
            </button>
          </div>
        </div>
      </header>

      {/* Workspace Status & Theme Bar */}
      <div className="border-b border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0E1420]">
        <div className="max-w-[1440px] mx-auto px-4 sm:px-6 py-2.5 flex flex-wrap items-center justify-between gap-3 text-xs">
          <div className="flex flex-wrap items-center gap-3 text-slate-700 dark:text-slate-300">
            <span className="font-semibold text-slate-900 dark:text-slate-100">
              {profile.email}
            </span>
            <span className="text-slate-400" aria-hidden="true">
              ·
            </span>
            {profile.isUnlimited ? (
              <span className="inline-flex items-center gap-1.5 font-semibold text-blue-600 dark:text-cyan-400">
                <InfinityIcon className="w-4 h-4" />
                Infinite Tokens · {isAdmin ? 'Admin Access' : 'Unlimited Plan'}
              </span>
            ) : (
              <span className="font-mono tabular-nums">
                {tokensRemaining.toLocaleString()} / {profile.tokenLimit.toLocaleString()} tokens left ·{' '}
                {trialDaysLeft}d trial remaining{isAdmin ? ' · Admin Access' : ''}
              </span>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            {!profile.isUnlimited && !profile.lovedAppBonusClaimed && (
              <button
                type="button"
                onClick={() => setLoveModalOpen(true)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg bg-gradient-to-r from-blue-600 via-indigo-600 to-rose-500 text-white hover:opacity-95 whitespace-nowrap"
              >
                <Heart className="w-3.5 h-3.5 fill-current" />
                Love App? +{appConfig.loveBonusTokens.toLocaleString()} Tokens
              </button>
            )}

            <div
              role="group"
              aria-label="Color theme"
              className="flex items-center p-0.5 rounded-lg bg-slate-100 dark:bg-[#1A2233] border border-slate-200 dark:border-slate-700"
            >
              <button
                type="button"
                onClick={() => selectTheme('light')}
                className={`inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-semibold rounded-md transition-colors whitespace-nowrap ${
                  theme === 'light'
                    ? 'bg-slate-900 text-white'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
                }`}
              >
                <Sun className="w-3.5 h-3.5" />
                Light
              </button>
              <button
                type="button"
                onClick={() => selectTheme('dark')}
                className={`inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-semibold rounded-md transition-colors whitespace-nowrap ${
                  theme === 'dark'
                    ? 'bg-slate-100 text-slate-950'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
                }`}
              >
                <Moon className="w-3.5 h-3.5" />
                Dark
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Main Content */}
      <main className="flex-1 max-w-[1440px] w-full mx-auto px-4 sm:px-6 py-6 space-y-5">
        {appConfig.announcement && (
          <div className="px-4 py-2.5 rounded-xl bg-gradient-to-r from-blue-600/10 via-indigo-600/10 to-cyan-600/10 border border-blue-500/30 text-xs font-medium text-slate-900 dark:text-slate-100">
            {appConfig.announcement}
          </div>
        )}

        {bootError && (
          <div className="px-4 py-3 rounded-xl bg-red-50 dark:bg-red-950/50 border border-red-200 dark:border-red-900 text-xs text-red-900 dark:text-red-100">
            {bootError}
          </div>
        )}

        {notice && (
          <div className="px-4 py-3 rounded-xl bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-200 dark:border-emerald-900 text-xs font-medium text-emerald-900 dark:text-emerald-100">
            {notice}
          </div>
        )}

        {activeTab === 'chat' && (
          <ChatWorkspace
            profile={profile}
            appConfig={appConfig}
            canUseAi={quotaStatus.canUse}
            blockReason={quotaStatus.reason}
            onTokensConsumed={handleTokensConsumed}
            onOpenLoveModal={() => setLoveModalOpen(true)}
          />
        )}

        {activeTab === 'studio' && appConfig.enableIdeaStudio && (
          <IdeaStudioWorkspace
            profile={profile}
            appConfig={appConfig}
            canUseAi={quotaStatus.canUse}
            blockReason={quotaStatus.reason}
            onTokensConsumed={handleTokensConsumed}
          />
        )}

        {activeTab === 'solver' && appConfig.enableProblemSolver && (
          <ProblemSolverView
            appConfig={appConfig}
            canUseAi={quotaStatus.canUse}
            blockReason={quotaStatus.reason}
            onTokensConsumed={handleTokensConsumed}
          />
        )}

        {activeTab === 'preview' && appConfig.enableInteractivePreview && (
          <InteractivePreviewView
            appConfig={appConfig}
            theme={theme}
            canUseAi={quotaStatus.canUse}
            blockReason={quotaStatus.reason}
            onTokensConsumed={handleTokensConsumed}
          />
        )}

        {activeTab === 'admin' && isAdmin && (
          <AdminPanel
            profile={profile}
            adminGrant={adminGrant}
            appConfig={appConfig}
            onConfigSaved={(next) => setAppConfig(next)}
          />
        )}
      </main>

      {/* Footer Attribution */}
      <footer className="border-t border-slate-200 dark:border-slate-800 bg-white dark:bg-[#090D16] py-4 px-4 sm:px-6">
        <div className="max-w-[1440px] mx-auto flex flex-wrap items-center justify-between gap-3 text-xs text-slate-600 dark:text-slate-400">
          <div className="flex items-center gap-2">
            <GeminiLogo size={16} />
            <span>{appConfig.appName}</span>
          </div>
          <p className="font-semibold text-slate-900 dark:text-slate-100">
            {appConfig.footerText || 'Made by Aniket'}
          </p>
        </div>
      </footer>

      <LoveBonusModal
        open={loveModalOpen}
        bonusTokens={appConfig.loveBonusTokens}
        onClose={() => setLoveModalOpen(false)}
        onClaim={handleClaimLoveBonus}
      />
    </div>
  );
}
