import { useState } from 'react';
import { Heart, X } from 'lucide-react';
import { LOVE_BONUS_TOKENS } from '../types/studio';

interface LoveBonusModalProps {
  open: boolean;
  bonusTokens?: number;
  onClose: () => void;
  onClaim: (feedback: string) => Promise<void>;
}

export function LoveBonusModal({
  open,
  bonusTokens = LOVE_BONUS_TOKENS,
  onClose,
  onClaim,
}: LoveBonusModalProps) {
  const [feedback, setFeedback] = useState('');
  const [submitting, setSubmitting] = useState(false);

  if (!open) return null;

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (submitting) return;
    setSubmitting(true);
    try {
      await onClaim(feedback);
      onClose();
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/60 backdrop-blur-sm">
      <div className="max-w-md w-full rounded-2xl bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 p-6 space-y-4">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-rose-500/15 text-rose-600 dark:text-rose-400 flex items-center justify-center">
              <Heart className="w-4 h-4 fill-current" />
            </div>
            <div>
              <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                Love AXIOM AI?
              </h2>
              <p className="text-xs text-slate-600 dark:text-slate-400">
                Unlock +{bonusTokens.toLocaleString()} extra tokens for free
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label
              htmlFor="love-feedback"
              className="block text-xs font-semibold text-slate-800 dark:text-slate-200 mb-1.5"
            >
              Tell Aniket what you enjoy most (optional)
            </label>
            <textarea
              id="love-feedback"
              rows={3}
              value={feedback}
              onChange={(e) => setFeedback(e.target.value)}
              placeholder="I love how fast and helpful the AI chat is!"
              className="w-full rounded-lg px-3.5 py-2.5 text-sm bg-slate-50 dark:bg-[#090D16] text-slate-900 dark:text-slate-100 border border-slate-200 dark:border-slate-800 focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
            />
          </div>

          <div className="flex items-center justify-end gap-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-xs font-semibold rounded-lg text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold rounded-lg bg-gradient-to-r from-blue-600 via-indigo-600 to-rose-500 text-white hover:opacity-95 disabled:opacity-50"
            >
              <Heart className="w-3.5 h-3.5 fill-current" />
              {submitting
                ? 'Adding Tokens...'
                : `Love It · Claim +${bonusTokens.toLocaleString()} Tokens`}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
