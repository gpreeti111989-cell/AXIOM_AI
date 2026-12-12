import { useState } from 'react';
import { LayoutGrid, RefreshCw, Sparkles } from 'lucide-react';
import type { AppConfig, InteractivePreviewResult } from '../types/studio';

interface InteractivePreviewViewProps {
  appConfig: AppConfig;
  theme: 'light' | 'dark';
  canUseAi: boolean;
  blockReason: string | null;
  onTokensConsumed: (tokensUsed: number) => Promise<void>;
}

const DEFAULT_PREVIEW_HTML = `<!doctype html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <style>
    * { box-sizing: border-box; margin: 0; padding: 0; }
    body {
      font-family: system-ui, -apple-system, sans-serif;
      background: #0b1120;
      color: #f8fafc;
      min-height: 100vh;
      display: flex;
      align-items: center;
      justify-content: center;
      padding: 24px;
    }
    .card {
      max-width: 440px;
      width: 100%;
      background: #111827;
      border: 1px solid #1e293b;
      border-radius: 18px;
      padding: 28px;
      text-align: center;
    }
    h1 { font-size: 20px; margin-bottom: 8px; }
    p { font-size: 13px; color: #94a3b8; margin-bottom: 20px; }
    .timer { font-size: 46px; font-weight: 700; font-variant-numeric: tabular-nums; margin-bottom: 20px; color: #38bdf8; }
    .row { display: flex; gap: 10px; justify-content: center; }
    button {
      border: none; border-radius: 10px; padding: 10px 18px; font-size: 13px; font-weight: 600; cursor: pointer;
    }
    .primary { background: linear-gradient(90deg, #2563eb, #06b6d4); color: white; }
    .ghost { background: #1e293b; color: #f8fafc; }
  </style>
</head>
<body>
  <div class="card">
    <h1>Focus Timer</h1>
    <p>Try this live interactive experience or ask Gemini above to create any tool, quiz, or visual app.</p>
    <div id="clock" class="timer">25:00</div>
    <div class="row">
      <button id="toggleBtn" class="primary" type="button">Start Focus</button>
      <button id="resetBtn" class="ghost" type="button">Reset</button>
    </div>
  </div>
  <script>
    let seconds = 1500;
    let timer = null;
    const clock = document.getElementById('clock');
    const toggleBtn = document.getElementById('toggleBtn');
    const resetBtn = document.getElementById('resetBtn');
    function render() {
      const m = String(Math.floor(seconds / 60)).padStart(2, '0');
      const s = String(seconds % 60).padStart(2, '0');
      if (clock) clock.textContent = m + ':' + s;
    }
    if (toggleBtn) {
      toggleBtn.addEventListener('click', () => {
        if (timer) {
          clearInterval(timer);
          timer = null;
          toggleBtn.textContent = 'Start Focus';
        } else {
          toggleBtn.textContent = 'Pause';
          timer = setInterval(() => {
            if (seconds > 0) { seconds--; render(); }
            else { clearInterval(timer); timer = null; toggleBtn.textContent = 'Done'; }
          }, 1000);
        }
      });
    }
    if (resetBtn) {
      resetBtn.addEventListener('click', () => {
        if (timer) { clearInterval(timer); timer = null; }
        seconds = 1500;
        if (toggleBtn) toggleBtn.textContent = 'Start Focus';
        render();
      });
    }
  </script>
</body>
</html>`;

const QUICK_IDEAS = [
  'Interactive science trivia quiz with instant score and explanations',
  'Monthly budget & savings goal calculator with visual bars',
  'Interactive space & planets explorer card deck',
  'Daily habit tracker with streak counter',
];

export function InteractivePreviewView({
  appConfig,
  theme,
  canUseAi,
  blockReason,
  onTokensConsumed,
}: InteractivePreviewViewProps) {
  const [prompt, setPrompt] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [refreshSeed, setRefreshSeed] = useState(0);
  const [result, setResult] = useState<InteractivePreviewResult>({
    title: 'Focus Timer',
    summary: 'Live interactive experience ready to use—no source code shown.',
    previewHtml: DEFAULT_PREVIEW_HTML,
    features: ['Live interactive controls', 'Zero source code clutter'],
    nextIdeas: QUICK_IDEAS,
    tokensUsed: 0,
  });

  async function handleCreate(e?: React.FormEvent, customPrompt?: string) {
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
      const res = await fetch('/api/ai/preview', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          prompt: text,
          currentPreviewHtml: result.previewHtml,
          themeMode: theme,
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
        throw new Error(data.error || 'Could not create interactive experience.');
      }
      const next = data.result as InteractivePreviewResult;
      setResult(next);
      setPrompt('');
      setRefreshSeed((s) => s + 1);
      await onTokensConsumed(next.tokensUsed || 40);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Creation failed.');
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="space-y-5">
      <form
        onSubmit={(e) => void handleCreate(e)}
        className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-2xl p-5 space-y-4"
      >
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-gradient-to-br from-cyan-500 to-blue-600 text-white flex items-center justify-center">
              <LayoutGrid className="w-4 h-4" />
            </div>
            <div>
              <h1 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                Interactive Live Apps
              </h1>
              <p className="text-xs text-slate-600 dark:text-slate-400">
                Describe any interactive tool, quiz, or visual experience and use it immediately.
              </p>
            </div>
          </div>
        </div>

        <div className="flex flex-col sm:flex-row gap-3">
          <input
            type="text"
            value={prompt}
            onChange={(e) => setPrompt(e.target.value)}
            placeholder="e.g., Create a colorful flashcard quiz for learning Spanish basics..."
            className="flex-1 px-4 py-2.5 text-sm rounded-xl bg-slate-50 dark:bg-[#090D16] text-slate-900 dark:text-slate-100 border border-slate-200 dark:border-slate-800 focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
          />
          <button
            type="submit"
            disabled={loading || !prompt.trim() || !canUseAi}
            className="inline-flex items-center justify-center gap-2 px-5 py-2.5 text-xs font-semibold rounded-xl bg-gradient-to-r from-blue-600 via-indigo-600 to-cyan-600 text-white hover:opacity-95 disabled:opacity-50 whitespace-nowrap"
          >
            <Sparkles className="w-3.5 h-3.5" />
            {loading ? 'Creating...' : 'Create Experience'}
          </button>
        </div>

        {error && (
          <p className="text-xs text-red-700 dark:text-red-300 bg-red-50 dark:bg-red-950/50 border border-red-200 dark:border-red-900 rounded-xl p-3">
            {error}
          </p>
        )}

        <div className="flex flex-wrap gap-2">
          {QUICK_IDEAS.map((idea) => (
            <button
              key={idea}
              type="button"
              disabled={loading || !canUseAi}
              onClick={() => void handleCreate(undefined, idea)}
              className="px-3 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#0D131F] text-slate-700 dark:text-slate-300 hover:border-blue-500 dark:hover:border-cyan-400 transition-colors"
            >
              {idea}
            </button>
          ))}
        </div>
      </form>

      {/* Pure Visual Live Preview (Zero Source Code Displayed) */}
      <section className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-2xl overflow-hidden">
        <div className="flex items-center justify-between gap-3 px-5 py-3 border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#0E1420]">
          <div>
            <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              {result.title}
            </h2>
            <p className="text-xs text-slate-600 dark:text-slate-400">{result.summary}</p>
          </div>
          <button
            type="button"
            onClick={() => setRefreshSeed((s) => s + 1)}
            aria-label="Restart experience"
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-200/60 dark:hover:bg-slate-800"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            Restart
          </button>
        </div>

        <iframe
          key={`${refreshSeed}-${result.title}`}
          title={result.title}
          srcDoc={result.previewHtml}
          sandbox="allow-scripts allow-forms"
          className="w-full h-[520px] bg-white dark:bg-[#090D16]"
        />
      </section>
    </div>
  );
}
