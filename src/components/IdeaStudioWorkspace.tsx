import { useState } from 'react';
import { Check, Copy, PenTool, Sparkles } from 'lucide-react';
import type { AppConfig, StudioToolResult, UserProfile } from '../types/studio';

interface IdeaStudioWorkspaceProps {
  profile: UserProfile;
  appConfig: AppConfig;
  canUseAi: boolean;
  blockReason: string | null;
  onTokensConsumed: (tokensUsed: number) => Promise<void>;
}

const CATEGORIES = [
  'Study Notes & Summary',
  'Professional Email',
  'Creative Story',
  'Business & Action Plan',
  'Presentation Outline',
  'Language & Translation',
];

export function IdeaStudioWorkspace({
  appConfig,
  canUseAi,
  blockReason,
  onTokensConsumed,
}: IdeaStudioWorkspaceProps) {
  const [category, setCategory] = useState(CATEGORIES[0]);
  const [tone, setTone] = useState('Clear, inspiring, structured');
  const [prompt, setPrompt] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<StudioToolResult | null>(null);
  const [copied, setCopied] = useState(false);

  async function handleGenerate(e?: React.FormEvent, customPrompt?: string) {
    if (e) e.preventDefault();
    const text = (customPrompt ?? prompt).trim();
    if (!text || loading) return;
    if (!canUseAi) {
      setError(blockReason || 'Token quota or trial limit reached.');
      return;
    }

    setLoading(true);
    setError(null);
    try {
      const res = await fetch('/api/ai/studio', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          category,
          tone,
          prompt: text,
          model: appConfig.activeModel,
          thinkingLevel: appConfig.thinkingLevel,
          systemInstruction: appConfig.geminiSystemInstruction,
          writingGuidelines: appConfig.geminiWritingGuidelines,
          responseStyle: appConfig.responseStyle,
          customKnowledge: appConfig.customKnowledge,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Could not generate studio output.');
      }
      const studioRes = data.result as StudioToolResult;
      setResult(studioRes);
      await onTokensConsumed(studioRes.tokensUsed || 30);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Generation failed.');
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="grid grid-cols-1 lg:grid-cols-[380px_minmax(0,1fr)] gap-6 items-start">
      {/* Controls */}
      <form
        onSubmit={(e) => void handleGenerate(e)}
        className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-2xl p-6 space-y-4"
      >
        <div className="flex items-center gap-2.5">
          <div className="w-8 h-8 rounded-lg bg-gradient-to-br from-blue-600 to-cyan-500 text-white flex items-center justify-center">
            <PenTool className="w-4 h-4" />
          </div>
          <div>
            <h1 className="text-base font-semibold text-slate-900 dark:text-slate-100">
              Idea &amp; Writing Studio
            </h1>
            <p className="text-xs text-slate-600 dark:text-slate-400">
              Create polished notes, emails, plans, and stories.
            </p>
          </div>
        </div>

        <div>
          <label
            htmlFor="studio-category"
            className="block text-xs font-semibold text-slate-800 dark:text-slate-200 mb-1.5"
          >
            Creation Mode
          </label>
          <select
            id="studio-category"
            value={category}
            onChange={(e) => setCategory(e.target.value)}
            className="w-full px-3 py-2 text-xs font-medium rounded-xl bg-slate-50 dark:bg-[#090D16] text-slate-900 dark:text-slate-100 border border-slate-200 dark:border-slate-800"
          >
            {CATEGORIES.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label
            htmlFor="studio-tone"
            className="block text-xs font-semibold text-slate-800 dark:text-slate-200 mb-1.5"
          >
            Style &amp; Tone
          </label>
          <input
            id="studio-tone"
            type="text"
            value={tone}
            onChange={(e) => setTone(e.target.value)}
            className="w-full px-3.5 py-2 text-xs rounded-xl bg-slate-50 dark:bg-[#090D16] text-slate-900 dark:text-slate-100 border border-slate-200 dark:border-slate-800"
          />
        </div>

        <div>
          <label
            htmlFor="studio-prompt"
            className="block text-xs font-semibold text-slate-800 dark:text-slate-200 mb-1.5"
          >
            What should Gemini write or plan?
          </label>
          <textarea
            id="studio-prompt"
            rows={5}
            value={prompt}
            onChange={(e) => setPrompt(e.target.value)}
            placeholder="e.g., Summarize how photosynthesis works with memory tricks and 5 quiz questions..."
            className="w-full px-3.5 py-2.5 text-sm rounded-xl bg-slate-50 dark:bg-[#090D16] text-slate-900 dark:text-slate-100 border border-slate-200 dark:border-slate-800 focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
          />
        </div>

        {error && (
          <p className="text-xs text-red-700 dark:text-red-300 bg-red-50 dark:bg-red-950/50 border border-red-200 dark:border-red-900 rounded-xl p-3">
            {error}
          </p>
        )}

        <button
          type="submit"
          disabled={loading || !prompt.trim() || !canUseAi}
          className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 text-xs font-semibold rounded-xl bg-gradient-to-r from-blue-600 via-indigo-600 to-cyan-600 text-white hover:opacity-95 disabled:opacity-50"
        >
          <Sparkles className="w-3.5 h-3.5" />
          {loading ? 'Creating...' : 'Create with Gemini'}
        </button>
      </form>

      {/* Output Canvas */}
      <section className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-2xl p-6 min-h-[520px] space-y-5">
        {!result ? (
          <div className="py-20 text-center max-w-md mx-auto space-y-2">
            <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
              Your creation appears here
            </h2>
            <p className="text-xs text-slate-600 dark:text-slate-400">
              Pick a mode on the left and describe your topic to generate structured notes, drafts, or study guides.
            </p>
          </div>
        ) : (
          <>
            <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-200 dark:border-slate-800 pb-4">
              <div>
                <p className="text-xs font-medium text-blue-600 dark:text-cyan-400">
                  {result.category}
                </p>
                <h2 className="text-lg font-semibold text-slate-900 dark:text-slate-100 mt-0.5">
                  {result.title}
                </h2>
                <p className="text-xs text-slate-600 dark:text-slate-400 mt-1">{result.summary}</p>
              </div>
              <button
                type="button"
                onClick={() => {
                  navigator.clipboard.writeText(result.content);
                  setCopied(true);
                  setTimeout(() => setCopied(false), 1500);
                }}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg border border-slate-300 dark:border-slate-700 text-slate-800 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                {copied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                {copied ? 'Copied' : 'Copy Text'}
              </button>
            </div>

            <div className="whitespace-pre-wrap text-sm leading-relaxed text-slate-800 dark:text-slate-200">
              {result.content}
            </div>

            {result.highlights.length > 0 && (
              <div className="pt-4 border-t border-slate-200 dark:border-slate-800 space-y-2">
                <h3 className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                  Key Highlights
                </h3>
                <ul className="space-y-1.5 text-xs text-slate-700 dark:text-slate-300">
                  {result.highlights.map((h, i) => (
                    <li key={i}>• {h}</li>
                  ))}
                </ul>
              </div>
            )}

            {result.nextIdeas.length > 0 && (
              <div className="pt-4 border-t border-slate-200 dark:border-slate-800 space-y-2">
                <h3 className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                  Explore Next
                </h3>
                <div className="flex flex-wrap gap-2">
                  {result.nextIdeas.map((idea, idx) => (
                    <button
                      key={idx}
                      type="button"
                      disabled={loading || !canUseAi}
                      onClick={() => {
                        setPrompt(idea);
                        void handleGenerate(undefined, idea);
                      }}
                      className="px-3 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#0D131F] text-slate-800 dark:text-slate-200 hover:border-blue-500 dark:hover:border-cyan-400 transition-colors text-left"
                    >
                      {idea}
                    </button>
                  ))}
                </div>
              </div>
            )}
          </>
        )}
      </section>
    </div>
  );
}
