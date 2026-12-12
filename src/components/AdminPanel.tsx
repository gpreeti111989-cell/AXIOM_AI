import { useEffect, useState } from 'react';
import {
  Check,
  Infinity as InfinityIcon,
  MailPlus,
  Play,
  RefreshCw,
  Save,
  Settings2,
  ShieldCheck,
  Sliders,
  Trash2,
  UserPlus,
  Users,
} from 'lucide-react';
import {
  ADMIN_EMAIL,
  type AdminEmailGrant,
  type AppConfig,
  type ResponseStyle,
  type StudioModelId,
  type StudioThinkingLevel,
  type UserProfile,
} from '../types/studio';
import {
  adminUpdateUserQuota,
  isAdminEmail,
  listAdminEmailGrants,
  listAllUsersForAdmin,
  revokeAdminEmailGrant,
  saveGlobalConfig,
  upsertAdminEmailGrant,
} from '../lib/firebase';

interface AdminPanelProps {
  profile: UserProfile;
  adminGrant: AdminEmailGrant | null;
  appConfig: AppConfig;
  onConfigSaved: (next: AppConfig) => void;
}

type AdminSection = 'gemini' | 'site' | 'admins' | 'users';

export function AdminPanel({
  profile,
  adminGrant,
  appConfig,
  onConfigSaved,
}: AdminPanelProps) {
  const isOwner = isAdminEmail(profile.email);
  const canEditGemini = isOwner || Boolean(adminGrant?.canEditGemini);
  const canManageUsers = isOwner || Boolean(adminGrant?.canManageUsers);

  const [section, setSection] = useState<AdminSection>('gemini');
  const [draft, setDraft] = useState<AppConfig>(appConfig);
  const [saving, setSaving] = useState(false);
  const [saveMessage, setSaveMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  // Live Gemini Writing Playground state
  const [testPrompt, setTestPrompt] = useState('');
  const [testOutput, setTestOutput] = useState('');
  const [testingGemini, setTestingGemini] = useState(false);

  // Users directory state
  const [users, setUsers] = useState<UserProfile[]>([]);
  const [loadingUsers, setLoadingUsers] = useState(false);
  const [updatingUid, setUpdatingUid] = useState<string | null>(null);

  // Gmail Admin Access state
  const [grants, setGrants] = useState<AdminEmailGrant[]>([]);
  const [loadingGrants, setLoadingGrants] = useState(false);
  const [savingGrant, setSavingGrant] = useState(false);
  const [grantEmail, setGrantEmail] = useState('');
  const [grantNote, setGrantNote] = useState('');
  const [grantAdminPanel, setGrantAdminPanel] = useState(true);
  const [grantEditGemini, setGrantEditGemini] = useState(true);
  const [grantManageUsers, setGrantManageUsers] = useState(true);
  const [grantInfiniteTokens, setGrantInfiniteTokens] = useState(true);

  useEffect(() => {
    setDraft(appConfig);
  }, [appConfig]);

  async function fetchUsers() {
    setLoadingUsers(true);
    setError(null);
    try {
      const list = await listAllUsersForAdmin();
      setUsers(list);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load users.');
    } finally {
      setLoadingUsers(false);
    }
  }

  async function fetchGrants() {
    setLoadingGrants(true);
    setError(null);
    try {
      const list = await listAdminEmailGrants();
      setGrants(list);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load admin email list.');
    } finally {
      setLoadingGrants(false);
    }
  }

  useEffect(() => {
    if (section === 'users') {
      void fetchUsers();
    } else if (section === 'admins') {
      void fetchGrants();
    }
  }, [section]);

  async function handleSaveConfig(e?: React.FormEvent) {
    if (e) e.preventDefault();
    if (!canEditGemini) {
      setError('Your admin role is view-only for global AI & site settings.');
      return;
    }
    setSaving(true);
    setSaveMessage(null);
    setError(null);
    try {
      await saveGlobalConfig(draft, profile.email);
      onConfigSaved(draft);
      setSaveMessage('Saved! Live across the entire website for every signed-in email.');
      setTimeout(() => setSaveMessage(null), 4000);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save configuration.');
    } finally {
      setSaving(false);
    }
  }

  async function handleRunGeminiTest(e: React.FormEvent) {
    e.preventDefault();
    if (!testPrompt.trim() || testingGemini) return;
    setTestingGemini(true);
    setError(null);
    try {
      const res = await fetch('/api/ai/admin-test', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          systemInstruction: draft.geminiSystemInstruction,
          writingGuidelines: draft.geminiWritingGuidelines,
          responseStyle: draft.responseStyle,
          customKnowledge: draft.customKnowledge,
          prompt: testPrompt,
          model: draft.activeModel,
          thinkingLevel: draft.thinkingLevel,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Gemini test failed.');
      }
      setTestOutput(data.text || '');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gemini test failed.');
    } finally {
      setTestingGemini(false);
    }
  }

  async function handleQuotaUpdate(
    target: UserProfile,
    updates: {
      tokenLimit?: number;
      tokensUsed?: number;
      isUnlimited?: boolean;
      trialDays?: number;
      role?: 'admin' | 'user';
    }
  ) {
    if (!canManageUsers) return;
    setUpdatingUid(target.uid);
    setError(null);
    try {
      await adminUpdateUserQuota(target, updates);
      await fetchUsers();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update user quota.');
    } finally {
      setUpdatingUid(null);
    }
  }

  async function handleAddGmailAdmin(e: React.FormEvent) {
    e.preventDefault();
    if (!canManageUsers) {
      setError('You do not have permission to manage admin emails.');
      return;
    }
    const cleanEmail = grantEmail.trim().toLowerCase();
    const emailPattern = /^[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}$/;
    if (!emailPattern.test(cleanEmail)) {
      setError('Please enter a valid Gmail or email address (e.g., name@gmail.com).');
      return;
    }
    if (cleanEmail === ADMIN_EMAIL) {
      setError(`${ADMIN_EMAIL} is already the permanent primary owner.`);
      return;
    }

    setSavingGrant(true);
    setError(null);
    setSaveMessage(null);
    try {
      await upsertAdminEmailGrant(
        {
          email: cleanEmail,
          canAccessAdminPanel: grantAdminPanel,
          canEditGemini: grantEditGemini,
          canManageUsers: grantManageUsers,
          infiniteTokens: grantInfiniteTokens,
          note: grantNote.trim(),
        },
        profile.email
      );
      setGrantEmail('');
      setGrantNote('');
      await fetchGrants();
      setSaveMessage(`Admin access saved for ${cleanEmail}. Applies immediately when they sign in.`);
      setTimeout(() => setSaveMessage(null), 4000);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save Gmail admin access.');
    } finally {
      setSavingGrant(false);
    }
  }

  async function handleQuickGrantUserAdmin(target: UserProfile) {
    if (!canManageUsers || isAdminEmail(target.email)) return;
    setUpdatingUid(target.uid);
    setError(null);
    try {
      await upsertAdminEmailGrant(
        {
          email: target.email,
          canAccessAdminPanel: true,
          canEditGemini: true,
          canManageUsers: true,
          infiniteTokens: true,
          note: 'Promoted from Users table',
        },
        profile.email
      );
      await fetchUsers();
      setSaveMessage(`Granted Admin Panel + Infinite Tokens to ${target.email}.`);
      setTimeout(() => setSaveMessage(null), 4000);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to promote user to admin.');
    } finally {
      setUpdatingUid(null);
    }
  }

  async function handleRevokeGrant(email: string) {
    if (!canManageUsers || email.toLowerCase() === ADMIN_EMAIL) return;
    setError(null);
    try {
      await revokeAdminEmailGrant(email);
      await fetchGrants();
      setSaveMessage(`Revoked admin access for ${email}.`);
      setTimeout(() => setSaveMessage(null), 3500);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to revoke admin access.');
    }
  }

  return (
    <div className="space-y-6">
      {/* Admin Top Card */}
      <section className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-2xl p-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-blue-600 via-indigo-600 to-rose-500 text-white flex items-center justify-center">
              <ShieldCheck className="w-5 h-5" />
            </div>
            <div>
              <h1 className="text-lg font-semibold text-slate-900 dark:text-slate-100">
                Admin Control Center
              </h1>
              <p className="text-xs text-slate-600 dark:text-slate-400">
                Signed in as {profile.email} · Global changes apply live to every user email
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {(
              [
                { id: 'gemini', label: 'Gemini API Writing', icon: Settings2 },
                { id: 'site', label: 'Site & Trial Rules', icon: Sliders },
                { id: 'admins', label: 'Gmail Admin Access', icon: MailPlus },
                { id: 'users', label: 'Users & Tokens', icon: Users },
              ] as const
            ).map((tab) => {
              const Icon = tab.icon;
              const active = section === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setSection(tab.id)}
                  className={`inline-flex items-center gap-2 px-3.5 py-2 text-xs font-semibold rounded-xl border transition-colors ${
                    active
                      ? 'bg-slate-900 text-white border-slate-900 dark:bg-slate-100 dark:text-slate-950 dark:border-slate-100'
                      : 'bg-slate-50 dark:bg-[#0D131F] text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-800 hover:border-blue-500'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5" />
                  {tab.label}
                </button>
              );
            })}
          </div>
        </div>

        {error && (
          <p className="mt-4 text-xs text-red-700 dark:text-red-300 bg-red-50 dark:bg-red-950/50 border border-red-200 dark:border-red-900 rounded-xl p-3">
            {error}
          </p>
        )}
        {saveMessage && (
          <p className="mt-4 text-xs text-emerald-700 dark:text-emerald-300 bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-200 dark:border-emerald-900 rounded-xl p-3 flex items-center gap-2">
            <Check className="w-4 h-4 shrink-0" />
            {saveMessage}
          </p>
        )}
      </section>

      {/* Section 1: Gemini API Writing & Live Playground */}
      {section === 'gemini' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 items-start">
          <form
            onSubmit={(e) => void handleSaveConfig(e)}
            className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-2xl p-6 space-y-4"
          >
            <div>
              <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                Gemini API Writing &amp; Behavior
              </h2>
              <p className="text-xs text-slate-600 dark:text-slate-400 mt-0.5">
                Every rule saved here updates Chat AI, Idea Studio, Problem Solver, and Live Apps for all signed-in user accounts. Your Gemini API key stays safely stored server-side in Settings &gt; Secrets.
              </p>
            </div>

            {!canEditGemini && (
              <p className="text-xs text-amber-800 dark:text-amber-200 bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-900 rounded-xl p-3">
                View-only mode: your Gmail admin permissions do not allow editing Gemini settings.
              </p>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label
                  htmlFor="admin-model"
                  className="block text-xs font-semibold text-slate-800 dark:text-slate-200 mb-1"
                >
                  Active Model
                </label>
                <select
                  id="admin-model"
                  disabled={!canEditGemini}
                  value={draft.activeModel}
                  onChange={(e) =>
                    setDraft((d) => ({ ...d, activeModel: e.target.value as StudioModelId }))
                  }
                  className="w-full px-3 py-2 text-xs font-medium rounded-xl bg-slate-50 dark:bg-[#090D16] text-slate-900 dark:text-slate-100 border border-slate-200 dark:border-slate-800"
                >
                  <option value="gemini-4-hydrogen">Gemini 4 Hydrogen</option>
                  <option value="gemini-3.5-flash-lite">Gemini 3.5 Flash Lite</option>
                </select>
              </div>

              <div>
                <label
                  htmlFor="admin-thinking"
                  className="block text-xs font-semibold text-slate-800 dark:text-slate-200 mb-1"
                >
                  Reasoning Depth
                </label>
                <select
                  id="admin-thinking"
                  disabled={!canEditGemini}
                  value={draft.thinkingLevel}
                  onChange={(e) =>
                    setDraft((d) => ({
                      ...d,
                      thinkingLevel: e.target.value as StudioThinkingLevel,
                    }))
                  }
                  className="w-full px-3 py-2 text-xs font-medium rounded-xl bg-slate-50 dark:bg-[#090D16] text-slate-900 dark:text-slate-100 border border-slate-200 dark:border-slate-800"
                >
                  <option value="LOW">Low (Fastest)</option>
                  <option value="MEDIUM">Medium</option>
                  <option value="HIGH">High (Recommended)</option>
                  <option value="XHIGH">Deepest Reasoning</option>
                </select>
              </div>

              <div>
                <label
                  htmlFor="admin-style"
                  className="block text-xs font-semibold text-slate-800 dark:text-slate-200 mb-1"
                >
                  Response Style
                </label>
                <select
                  id="admin-style"
                  disabled={!canEditGemini}
                  value={draft.responseStyle}
                  onChange={(e) =>
                    setDraft((d) => ({
                      ...d,
                      responseStyle: e.target.value as ResponseStyle,
                    }))
                  }
                  className="w-full px-3 py-2 text-xs font-medium rounded-xl bg-slate-50 dark:bg-[#090D16] text-slate-900 dark:text-slate-100 border border-slate-200 dark:border-slate-800"
                >
                  <option value="balanced">Balanced</option>
                  <option value="concise">Concise &amp; Direct</option>
                  <option value="detailed">Detailed &amp; Thorough</option>
                  <option value="creative">Creative &amp; Expressive</option>
                </select>
              </div>
            </div>

            <div>
              <label
                htmlFor="admin-sys-inst"
                className="block text-xs font-semibold text-slate-800 dark:text-slate-200 mb-1"
              >
                Gemini System Instruction Space
              </label>
              <textarea
                id="admin-sys-inst"
                rows={4}
                disabled={!canEditGemini}
                value={draft.geminiSystemInstruction}
                onChange={(e) =>
                  setDraft((d) => ({ ...d, geminiSystemInstruction: e.target.value }))
                }
                placeholder="Define the AI personality, expertise, and core rules..."
                className="w-full px-3.5 py-2.5 text-xs leading-relaxed rounded-xl bg-slate-50 dark:bg-[#090D16] text-slate-900 dark:text-slate-100 border border-slate-200 dark:border-slate-800 focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
              />
            </div>

            <div>
              <label
                htmlFor="admin-writing-guide"
                className="block text-xs font-semibold text-slate-800 dark:text-slate-200 mb-1"
              >
                Gemini Writing Style &amp; Output Rules
              </label>
              <textarea
                id="admin-writing-guide"
                rows={3}
                disabled={!canEditGemini}
                value={draft.geminiWritingGuidelines}
                onChange={(e) =>
                  setDraft((d) => ({ ...d, geminiWritingGuidelines: e.target.value }))
                }
                placeholder="Write tone, clarity, language, and formatting preferences..."
                className="w-full px-3.5 py-2.5 text-xs leading-relaxed rounded-xl bg-slate-50 dark:bg-[#090D16] text-slate-900 dark:text-slate-100 border border-slate-200 dark:border-slate-800 focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
              />
            </div>

            <div>
              <label
                htmlFor="admin-custom-knowledge"
                className="block text-xs font-semibold text-slate-800 dark:text-slate-200 mb-1"
              >
                Shared Custom Knowledge &amp; Brand Facts (Global)
              </label>
              <textarea
                id="admin-custom-knowledge"
                rows={3}
                disabled={!canEditGemini}
                value={draft.customKnowledge}
                onChange={(e) =>
                  setDraft((d) => ({ ...d, customKnowledge: e.target.value }))
                }
                placeholder="Add custom facts, product details, or rules that Gemini should know for every user..."
                className="w-full px-3.5 py-2.5 text-xs leading-relaxed rounded-xl bg-slate-50 dark:bg-[#090D16] text-slate-900 dark:text-slate-100 border border-slate-200 dark:border-slate-800 focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
              />
            </div>

            <button
              type="submit"
              disabled={saving || !canEditGemini}
              className="inline-flex items-center gap-2 px-5 py-2.5 text-xs font-semibold rounded-xl bg-gradient-to-r from-blue-600 via-indigo-600 to-cyan-600 text-white hover:opacity-95 disabled:opacity-50"
            >
              <Save className="w-3.5 h-3.5" />
              {saving ? 'Saving Globally...' : 'Save & Apply to All Accounts'}
            </button>
          </form>

          {/* Live Gemini Writing Playground */}
          <div className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-2xl p-6 space-y-4">
            <div>
              <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                Gemini Writing Playground
              </h2>
              <p className="text-xs text-slate-600 dark:text-slate-400 mt-0.5">
                Test your Gemini writing rules, response style, and shared knowledge live before saving globally.
              </p>
            </div>

            <form onSubmit={(e) => void handleRunGeminiTest(e)} className="space-y-3">
              <textarea
                rows={4}
                value={testPrompt}
                onChange={(e) => setTestPrompt(e.target.value)}
                placeholder="Write any test prompt for Gemini..."
                className="w-full px-3.5 py-2.5 text-sm rounded-xl bg-slate-50 dark:bg-[#090D16] text-slate-900 dark:text-slate-100 border border-slate-200 dark:border-slate-800 focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
              />
              <button
                type="submit"
                disabled={testingGemini || !testPrompt.trim()}
                className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold rounded-xl bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-950 hover:opacity-90 disabled:opacity-50"
              >
                <Play className="w-3.5 h-3.5" />
                {testingGemini ? 'Running Gemini...' : 'Run Gemini Test'}
              </button>
            </form>

            <div className="rounded-xl p-4 min-h-[260px] bg-slate-50 dark:bg-[#090D16] border border-slate-200 dark:border-slate-800">
              {testOutput ? (
                <div className="whitespace-pre-wrap text-xs sm:text-sm leading-relaxed text-slate-800 dark:text-slate-200">
                  {testOutput}
                </div>
              ) : (
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Test response output will appear here.
                </p>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Section 2: Site Design, Branding, Features & Trial Configuration */}
      {section === 'site' && (
        <form
          onSubmit={(e) => void handleSaveConfig(e)}
          className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-2xl p-6 space-y-6"
        >
          <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
            <div>
              <label
                htmlFor="cfg-app-name"
                className="block text-xs font-semibold text-slate-800 dark:text-slate-200 mb-1"
              >
                Website / Brand Name
              </label>
              <input
                id="cfg-app-name"
                type="text"
                disabled={!canEditGemini}
                value={draft.appName}
                onChange={(e) => setDraft((d) => ({ ...d, appName: e.target.value }))}
                className="w-full px-3.5 py-2 text-sm rounded-xl bg-slate-50 dark:bg-[#090D16] text-slate-900 dark:text-slate-100 border border-slate-200 dark:border-slate-800"
              />
            </div>

            <div>
              <label
                htmlFor="cfg-footer"
                className="block text-xs font-semibold text-slate-800 dark:text-slate-200 mb-1"
              >
                Footer Credit
              </label>
              <input
                id="cfg-footer"
                type="text"
                disabled={!canEditGemini}
                value={draft.footerText}
                onChange={(e) => setDraft((d) => ({ ...d, footerText: e.target.value }))}
                className="w-full px-3.5 py-2 text-sm rounded-xl bg-slate-50 dark:bg-[#090D16] text-slate-900 dark:text-slate-100 border border-slate-200 dark:border-slate-800"
              />
            </div>

            <div>
              <label
                htmlFor="cfg-default-theme"
                className="block text-xs font-semibold text-slate-800 dark:text-slate-200 mb-1"
              >
                Default Visitor Theme
              </label>
              <select
                id="cfg-default-theme"
                disabled={!canEditGemini}
                value={draft.defaultTheme}
                onChange={(e) =>
                  setDraft((d) => ({
                    ...d,
                    defaultTheme: e.target.value === 'light' ? 'light' : 'dark',
                  }))
                }
                className="w-full px-3.5 py-2 text-sm rounded-xl bg-slate-50 dark:bg-[#090D16] text-slate-900 dark:text-slate-100 border border-slate-200 dark:border-slate-800"
              >
                <option value="dark">Dark Mode</option>
                <option value="light">Light Mode</option>
              </select>
            </div>

            <div className="md:col-span-3">
              <label
                htmlFor="cfg-headline"
                className="block text-xs font-semibold text-slate-800 dark:text-slate-200 mb-1"
              >
                Welcome Headline
              </label>
              <input
                id="cfg-headline"
                type="text"
                disabled={!canEditGemini}
                value={draft.welcomeHeadline}
                onChange={(e) => setDraft((d) => ({ ...d, welcomeHeadline: e.target.value }))}
                className="w-full px-3.5 py-2 text-sm rounded-xl bg-slate-50 dark:bg-[#090D16] text-slate-900 dark:text-slate-100 border border-slate-200 dark:border-slate-800"
              />
            </div>

            <div className="md:col-span-3">
              <label
                htmlFor="cfg-subtitle"
                className="block text-xs font-semibold text-slate-800 dark:text-slate-200 mb-1"
              >
                Welcome Subtitle
              </label>
              <textarea
                id="cfg-subtitle"
                rows={2}
                disabled={!canEditGemini}
                value={draft.welcomeSubtitle}
                onChange={(e) => setDraft((d) => ({ ...d, welcomeSubtitle: e.target.value }))}
                className="w-full px-3.5 py-2 text-sm rounded-xl bg-slate-50 dark:bg-[#090D16] text-slate-900 dark:text-slate-100 border border-slate-200 dark:border-slate-800"
              />
            </div>

            <div className="md:col-span-3">
              <label
                htmlFor="cfg-announcement"
                className="block text-xs font-semibold text-slate-800 dark:text-slate-200 mb-1"
              >
                Announcement Banner (shown across all accounts, optional)
              </label>
              <input
                id="cfg-announcement"
                type="text"
                disabled={!canEditGemini}
                value={draft.announcement}
                onChange={(e) => setDraft((d) => ({ ...d, announcement: e.target.value }))}
                placeholder="Leave blank to hide banner..."
                className="w-full px-3.5 py-2 text-sm rounded-xl bg-slate-50 dark:bg-[#090D16] text-slate-900 dark:text-slate-100 border border-slate-200 dark:border-slate-800"
              />
            </div>
          </div>

          <div className="pt-4 border-t border-slate-200 dark:border-slate-800 grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label
                htmlFor="cfg-trial-tokens"
                className="block text-xs font-semibold text-slate-800 dark:text-slate-200 mb-1"
              >
                Starter Trial Tokens
              </label>
              <input
                id="cfg-trial-tokens"
                type="number"
                min={0}
                disabled={!canEditGemini}
                value={draft.defaultTrialTokens}
                onChange={(e) =>
                  setDraft((d) => ({ ...d, defaultTrialTokens: Number(e.target.value) }))
                }
                className="w-full px-3.5 py-2 text-sm font-mono tabular-nums rounded-xl bg-slate-50 dark:bg-[#090D16] text-slate-900 dark:text-slate-100 border border-slate-200 dark:border-slate-800"
              />
            </div>

            <div>
              <label
                htmlFor="cfg-trial-days"
                className="block text-xs font-semibold text-slate-800 dark:text-slate-200 mb-1"
              >
                Trial Length (Days)
              </label>
              <input
                id="cfg-trial-days"
                type="number"
                min={1}
                disabled={!canEditGemini}
                value={draft.defaultTrialDays}
                onChange={(e) =>
                  setDraft((d) => ({ ...d, defaultTrialDays: Number(e.target.value) }))
                }
                className="w-full px-3.5 py-2 text-sm font-mono tabular-nums rounded-xl bg-slate-50 dark:bg-[#090D16] text-slate-900 dark:text-slate-100 border border-slate-200 dark:border-slate-800"
              />
            </div>

            <div>
              <label
                htmlFor="cfg-love-bonus"
                className="block text-xs font-semibold text-slate-800 dark:text-slate-200 mb-1"
              >
                Love Bonus Tokens
              </label>
              <input
                id="cfg-love-bonus"
                type="number"
                min={0}
                disabled={!canEditGemini}
                value={draft.loveBonusTokens}
                onChange={(e) =>
                  setDraft((d) => ({ ...d, loveBonusTokens: Number(e.target.value) }))
                }
                className="w-full px-3.5 py-2 text-sm font-mono tabular-nums rounded-xl bg-slate-50 dark:bg-[#090D16] text-slate-900 dark:text-slate-100 border border-slate-200 dark:border-slate-800"
              />
            </div>
          </div>

          <div className="pt-4 border-t border-slate-200 dark:border-slate-800 space-y-3">
            <h3 className="text-xs font-semibold text-slate-900 dark:text-slate-100">
              Enabled App Features (All Accounts)
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
              {(
                [
                  { key: 'enableWebSearch', label: 'Live Web Search' },
                  { key: 'enableIdeaStudio', label: 'Idea & Writing Studio' },
                  { key: 'enableProblemSolver', label: 'Problem Solver' },
                  { key: 'enableInteractivePreview', label: 'Interactive Live Apps' },
                  { key: 'enableQuickStarters', label: 'Chat Quick Starters' },
                ] as const
              ).map((item) => (
                <label
                  key={item.key}
                  className="flex items-center justify-between gap-2 px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-[#090D16] border border-slate-200 dark:border-slate-800 text-xs font-medium text-slate-800 dark:text-slate-200 cursor-pointer"
                >
                  <span>{item.label}</span>
                  <input
                    type="checkbox"
                    disabled={!canEditGemini}
                    checked={draft[item.key]}
                    onChange={(e) =>
                      setDraft((d) => ({ ...d, [item.key]: e.target.checked }))
                    }
                    className="w-4 h-4 accent-blue-600"
                  />
                </label>
              ))}
            </div>
          </div>

          <button
            type="submit"
            disabled={saving || !canEditGemini}
            className="inline-flex items-center gap-2 px-5 py-2.5 text-xs font-semibold rounded-xl bg-gradient-to-r from-blue-600 via-indigo-600 to-cyan-600 text-white hover:opacity-95 disabled:opacity-50"
          >
            <Save className="w-3.5 h-3.5" />
            {saving ? 'Saving Globally...' : 'Save Site & Feature Settings'}
          </button>
        </form>
      )}

      {/* Section 3: Gmail Admin Access Manager */}
      {section === 'admins' && (
        <div className="grid grid-cols-1 lg:grid-cols-[400px_minmax(0,1fr)] gap-6 items-start">
          <form
            onSubmit={(e) => void handleAddGmailAdmin(e)}
            className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-2xl p-6 space-y-4"
          >
            <div>
              <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                Add Gmail ID for Admin Access
              </h2>
              <p className="text-xs text-slate-600 dark:text-slate-400 mt-0.5">
                Grant any verified Google / email account access to the Admin Panel, global AI controls, user quotas, or infinite tokens.
              </p>
            </div>

            <div>
              <label
                htmlFor="grant-email"
                className="block text-xs font-semibold text-slate-800 dark:text-slate-200 mb-1"
              >
                Gmail / Email ID
              </label>
              <input
                id="grant-email"
                type="email"
                required
                disabled={!canManageUsers}
                value={grantEmail}
                onChange={(e) => setGrantEmail(e.target.value)}
                placeholder="teammate@gmail.com"
                className="w-full px-3.5 py-2 text-sm rounded-xl bg-slate-50 dark:bg-[#090D16] text-slate-900 dark:text-slate-100 border border-slate-200 dark:border-slate-800 focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
              />
            </div>

            <div>
              <label
                htmlFor="grant-note"
                className="block text-xs font-semibold text-slate-800 dark:text-slate-200 mb-1"
              >
                Role Label / Note (optional)
              </label>
              <input
                id="grant-note"
                type="text"
                disabled={!canManageUsers}
                value={grantNote}
                onChange={(e) => setGrantNote(e.target.value)}
                placeholder="e.g., Co-Admin, Editor, VIP"
                className="w-full px-3.5 py-2 text-xs rounded-xl bg-slate-50 dark:bg-[#090D16] text-slate-900 dark:text-slate-100 border border-slate-200 dark:border-slate-800"
              />
            </div>

            <div className="space-y-2 pt-1">
              <p className="text-xs font-semibold text-slate-800 dark:text-slate-200">
                Granted Features &amp; Permissions
              </p>
              {(
                [
                  {
                    label: 'Admin Panel Access',
                    checked: grantAdminPanel,
                    onChange: setGrantAdminPanel,
                  },
                  {
                    label: 'Edit Gemini AI & Site Settings',
                    checked: grantEditGemini,
                    onChange: setGrantEditGemini,
                  },
                  {
                    label: 'Manage Users & Admin Gmail List',
                    checked: grantManageUsers,
                    onChange: setGrantManageUsers,
                  },
                  {
                    label: 'Infinite Tokens (No Limit)',
                    checked: grantInfiniteTokens,
                    onChange: setGrantInfiniteTokens,
                  },
                ] as const
              ).map((perm) => (
                <label
                  key={perm.label}
                  className="flex items-center justify-between gap-2 px-3 py-2 rounded-xl bg-slate-50 dark:bg-[#090D16] border border-slate-200 dark:border-slate-800 text-xs font-medium text-slate-800 dark:text-slate-200 cursor-pointer"
                >
                  <span>{perm.label}</span>
                  <input
                    type="checkbox"
                    disabled={!canManageUsers}
                    checked={perm.checked}
                    onChange={(e) => perm.onChange(e.target.checked)}
                    className="w-4 h-4 accent-blue-600"
                  />
                </label>
              ))}
            </div>

            <button
              type="submit"
              disabled={savingGrant || !canManageUsers || !grantEmail.trim()}
              className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 text-xs font-semibold rounded-xl bg-gradient-to-r from-blue-600 via-indigo-600 to-cyan-600 text-white hover:opacity-95 disabled:opacity-50"
            >
              <UserPlus className="w-3.5 h-3.5" />
              {savingGrant ? 'Granting Access...' : 'Grant Admin Access'}
            </button>
          </form>

          <section className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-2xl p-6 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                  Authorized Admin Gmail IDs
                </h2>
                <p className="text-xs text-slate-600 dark:text-slate-400">
                  Any Gmail ID listed here gets Admin Panel access and extra features automatically on sign-in.
                </p>
              </div>
              <button
                type="button"
                onClick={() => void fetchGrants()}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg border border-slate-300 dark:border-slate-700 text-slate-800 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                Refresh List
              </button>
            </div>

            <div className="space-y-2.5">
              {/* Protected Primary Owner Card */}
              <div className="flex flex-wrap items-center justify-between gap-3 p-3.5 rounded-xl bg-blue-50/70 dark:bg-cyan-950/25 border border-blue-200 dark:border-cyan-800/60">
                <div className="space-y-0.5">
                  <div className="flex items-center gap-2">
                    <span className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                      {ADMIN_EMAIL}
                    </span>
                    <span className="text-[11px] font-semibold text-blue-600 dark:text-cyan-400">
                      Primary Owner (Protected)
                    </span>
                  </div>
                  <p className="text-[11px] text-slate-600 dark:text-slate-400">
                    Full Admin Panel · Edit Gemini &amp; Site · Manage Users · Infinite Tokens
                  </p>
                </div>
                <span className="inline-flex items-center gap-1 text-xs font-semibold text-blue-600 dark:text-cyan-400">
                  <InfinityIcon className="w-4 h-4" />
                  Infinite
                </span>
              </div>

              {loadingGrants ? (
                <p className="text-xs text-slate-500 py-6 text-center">
                  Loading authorized Gmail admins...
                </p>
              ) : grants.length === 0 ? (
                <p className="text-xs text-slate-500 dark:text-slate-400 py-6 text-center">
                  No additional Gmail IDs have been granted admin access yet. Add one on the left.
                </p>
              ) : (
                grants.map((g) => (
                  <div
                    key={g.email}
                    className="flex flex-wrap items-center justify-between gap-3 p-3.5 rounded-xl bg-slate-50 dark:bg-[#0D131F] border border-slate-200 dark:border-slate-800"
                  >
                    <div className="space-y-0.5">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                          {g.email}
                        </span>
                        {g.note && (
                          <span className="text-[11px] text-slate-500 dark:text-slate-400">
                            · {g.note}
                          </span>
                        )}
                      </div>
                      <p className="text-[11px] text-slate-600 dark:text-slate-400">
                        {[
                          g.canAccessAdminPanel ? 'Admin Panel' : 'No Panel',
                          g.canEditGemini ? 'Edit Gemini & Site' : 'View Only AI',
                          g.canManageUsers ? 'Manage Users' : 'No User Edits',
                          g.infiniteTokens ? 'Infinite Tokens' : 'Standard Tokens',
                        ].join(' · ')}
                      </p>
                    </div>

                    {canManageUsers && g.email.toLowerCase() !== ADMIN_EMAIL && (
                      <button
                        type="button"
                        onClick={() => void handleRevokeGrant(g.email)}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg border border-red-300 dark:border-red-900 text-red-700 dark:text-red-300 hover:bg-red-50 dark:hover:bg-red-950/50"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        Revoke
                      </button>
                    )}
                  </div>
                ))
              )}
            </div>
          </section>
        </div>
      )}

      {/* Section 4: Users & Token Quota Manager */}
      {section === 'users' && (
        <section className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-2xl p-6 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                Registered Accounts &amp; Token Quotas
              </h2>
              <p className="text-xs text-slate-600 dark:text-slate-400">
                Grant bonus tokens, extend trials, enable unlimited access, or promote a signed-in user to Admin.
              </p>
            </div>
            <button
              type="button"
              onClick={() => void fetchUsers()}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg border border-slate-300 dark:border-slate-700 text-slate-800 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              Refresh Users
            </button>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500 dark:text-slate-400">
                  <th className="py-2.5 pr-4 font-semibold">User</th>
                  <th className="py-2.5 pr-4 font-semibold">Role</th>
                  <th className="py-2.5 pr-4 font-semibold text-right">Used / Limit</th>
                  <th className="py-2.5 pr-4 font-semibold text-right">Trial</th>
                  <th className="py-2.5 pr-4 font-semibold">Love Bonus</th>
                  <th className="py-2.5 font-semibold text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                {loadingUsers ? (
                  <tr>
                    <td colSpan={6} className="py-8 text-center text-slate-500">
                      Loading accounts...
                    </td>
                  </tr>
                ) : (
                  users.map((u) => {
                    const daysLeft = Math.max(
                      0,
                      Math.ceil((new Date(u.trialEndsAt).getTime() - Date.now()) / 86400000)
                    );
                    const busy = updatingUid === u.uid;
                    const ownerRow = isAdminEmail(u.email);
                    return (
                      <tr key={u.uid} className="hover:bg-slate-50 dark:hover:bg-[#0D131F]">
                        <td className="py-3 pr-4">
                          <p className="font-semibold text-slate-900 dark:text-slate-100">
                            {u.displayName}
                          </p>
                          <p className="text-slate-500 dark:text-slate-400">{u.email}</p>
                        </td>
                        <td className="py-3 pr-4 font-medium">
                          {u.role === 'admin' ? 'Admin' : 'Member'}
                        </td>
                        <td className="py-3 pr-4 text-right font-mono tabular-nums">
                          {u.isUnlimited ? (
                            <span className="inline-flex items-center gap-1 font-semibold text-blue-600 dark:text-cyan-400">
                              <InfinityIcon className="w-3.5 h-3.5" /> Infinite
                            </span>
                          ) : (
                            `${u.tokensUsed.toLocaleString()} / ${u.tokenLimit.toLocaleString()}`
                          )}
                        </td>
                        <td className="py-3 pr-4 text-right font-mono tabular-nums">
                          {u.isUnlimited ? 'Unlimited' : `${daysLeft}d left`}
                        </td>
                        <td className="py-3 pr-4">
                          {u.lovedAppBonusClaimed ? 'Claimed' : 'Available'}
                        </td>
                        <td className="py-3 text-right">
                          {!ownerRow && canManageUsers && (
                            <div className="inline-flex flex-wrap items-center justify-end gap-1.5">
                              <button
                                type="button"
                                disabled={busy}
                                onClick={() =>
                                  void handleQuotaUpdate(u, { tokenLimit: u.tokenLimit + 5000 })
                                }
                                className="px-2.5 py-1 rounded-md border border-slate-300 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 font-medium"
                              >
                                +5,000
                              </button>
                              <button
                                type="button"
                                disabled={busy}
                                onClick={() =>
                                  void handleQuotaUpdate(u, { trialDays: u.trialDays + 100 })
                                }
                                className="px-2.5 py-1 rounded-md border border-slate-300 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 font-medium"
                              >
                                +100d
                              </button>
                              <button
                                type="button"
                                disabled={busy}
                                onClick={() =>
                                  void handleQuotaUpdate(u, { isUnlimited: !u.isUnlimited })
                                }
                                className="px-2.5 py-1 rounded-md bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-950 font-medium"
                              >
                                {u.isUnlimited ? 'Set Limited' : 'Make Infinite'}
                              </button>
                              {u.role !== 'admin' && (
                                <button
                                  type="button"
                                  disabled={busy}
                                  onClick={() => void handleQuickGrantUserAdmin(u)}
                                  className="px-2.5 py-1 rounded-md border border-blue-500/40 text-blue-700 dark:text-cyan-300 hover:bg-blue-50 dark:hover:bg-cyan-950/30 font-medium"
                                >
                                  Grant Admin
                                </button>
                              )}
                            </div>
                          )}
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </section>
      )}
    </div>
  );
}
