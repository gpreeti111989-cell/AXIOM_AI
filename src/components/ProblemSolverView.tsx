import { useState } from 'react';
import { CheckCircle2, Lightbulb } from 'lucide-react';
import type { AppConfig, ProblemSolveResult } from '../types/studio';

interface ProblemSolverViewProps {
  appConfig: AppConfig;
  canUseAi: boolean;
  blockReason: string | null;
  onTokensConsumed: (tokensUsed: number) => Promise<void>;
}

export function ProblemSolverView({
  appConfig,
  canUseAi,
  blockReason,
  onTokensConsumed,
}: ProblemSolverViewProps) {
  const [problem, setProblem] = useState('');
  const [context, setContext] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<ProblemSolveResult | null>(null);

  async function handleSolve(e: React.FormEvent) {
    e.preventDefault();
    if (!problem.trim() || loading) return;
    if (!canUseAi) {
      setError(blockReason || 'Token quota or trial limit reached.');
      return;
    }

    setLoading(true);
    setError(null);
    try {
      const res = await fetch('/api/ai/solve', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          problem,
          context,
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
        throw new Error(data.error || 'Could not solve problem.');
      }
      const solved = data.result as ProblemSolveResult;
      setResult(solved);
      await onTokensConsumed(solved.tokensUsed || 30);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to solve problem.');
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="grid grid-cols-1 lg:grid-cols-[400px_minmax(0,1fr)] gap-6 items-start">
      <form
        onSubmit={(e) => void handleSolve(e)}
        className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-2xl p-6 space-y-4"
      >
        <div className="flex items-center gap-2.5">
          <div className="w-8 h-8 rounded-lg bg-gradient-to-br from-indigo-600 to-rose-500 text-white flex items-center justify-center">
            <Lightbulb className="w-4 h-4" />
          </div>
          <div>
            <h1 className="text-base font-semibold text-slate-900 dark:text-slate-100">
              Smart Problem Solver
            </h1>
            <p className="text-xs text-slate-600 dark:text-slate-400">
              Clear root-cause diagnosis and step-by-step solutions.
            </p>
          </div>
        </div>

        <div>
          <label
            htmlFor="solver-question"
            className="block text-xs font-semibold text-slate-800 dark:text-slate-200 mb-1.5"
          >
            Describe Your Problem
          </label>
          <textarea
            id="solver-question"
            rows={5}
            value={problem}
            onChange={(e) => setProblem(e.target.value)}
            placeholder="e.g., How do I manage my exam study schedule for 5 subjects in 14 days without burning out?"
            className="w-full px-3.5 py-2.5 text-sm rounded-xl bg-slate-50 dark:bg-[#090D16] text-slate-900 dark:text-slate-100 border border-slate-200 dark:border-slate-800 focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
          />
        </div>

        <div>
          <label
            htmlFor="solver-context"
            className="block text-xs font-semibold text-slate-800 dark:text-slate-200 mb-1.5"
          >
            Extra Context or Constraints (optional)
          </label>
          <textarea
            id="solver-context"
            rows={3}
            value={context}
            onChange={(e) => setContext(e.target.value)}
            placeholder="Add any numbers, deadlines, or background details..."
            className="w-full px-3.5 py-2.5 text-xs rounded-xl bg-slate-50 dark:bg-[#090D16] text-slate-900 dark:text-slate-100 border border-slate-200 dark:border-slate-800 focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
          />
        </div>

        {error && (
          <p className="text-xs text-red-700 dark:text-red-300 bg-red-50 dark:bg-red-950/50 border border-red-200 dark:border-red-900 rounded-xl p-3">
            {error}
          </p>
        )}

        <button
          type="submit"
          disabled={loading || !problem.trim() || !canUseAi}
          className="w-full px-4 py-2.5 text-xs font-semibold rounded-xl bg-gradient-to-r from-indigo-600 via-blue-600 to-cyan-600 text-white hover:opacity-95 disabled:opacity-50"
        >
          {loading ? 'Analyzing & Solving...' : 'Solve Step by Step'}
        </button>
      </form>

      <section className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-2xl p-6 min-h-[500px] space-y-5">
        {!result ? (
          <div className="py-20 text-center max-w-md mx-auto space-y-2">
            <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
              Step-by-step solution appears here
            </h2>
            <p className="text-xs text-slate-600 dark:text-slate-400">
              Ask any math, study, planning, or troubleshooting question to get a clear, actionable breakdown.
            </p>
          </div>
        ) : (
          <>
            <div className="border-b border-slate-200 dark:border-slate-800 pb-4">
              <h2 className="text-lg font-semibold text-slate-900 dark:text-slate-100">
                {result.title}
              </h2>
              <p className="text-xs text-slate-600 dark:text-slate-400 mt-1">{result.summary}</p>
            </div>

            <div className="space-y-1.5">
              <h3 className="text-xs font-semibold text-blue-600 dark:text-cyan-400">
                Root Diagnosis
              </h3>
              <p className="text-sm leading-relaxed text-slate-800 dark:text-slate-200">
                {result.diagnosis}
              </p>
            </div>

            <div className="space-y-2.5">
              <h3 className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                Action Steps
              </h3>
              <ol className="space-y-2.5">
                {result.steps.map((step, idx) => (
                  <li
                    key={idx}
                    className="rounded-xl p-3.5 bg-slate-50 dark:bg-[#0D131F] border border-slate-200 dark:border-slate-800 text-xs sm:text-sm text-slate-800 dark:text-slate-200 flex items-start gap-3"
                  >
                    <span className="font-mono text-xs font-bold text-blue-600 dark:text-cyan-400 tabular-nums shrink-0 mt-0.5">
                      {String(idx + 1).padStart(2, '0')}
                    </span>
                    <span className="leading-relaxed">{step}</span>
                  </li>
                ))}
              </ol>
            </div>

            {result.keyTakeaways.length > 0 && (
              <div className="pt-4 border-t border-slate-200 dark:border-slate-800 space-y-2">
                <h3 className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                  Key Takeaways
                </h3>
                <ul className="space-y-1.5">
                  {result.keyTakeaways.map((tip, idx) => (
                    <li
                      key={idx}
                      className="flex items-start gap-2 text-xs text-slate-700 dark:text-slate-300"
                    >
                      <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" />
                      <span>{tip}</span>
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </>
        )}
      </section>
    </div>
  );
}
