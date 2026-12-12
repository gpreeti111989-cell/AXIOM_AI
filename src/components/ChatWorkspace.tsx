import { useEffect, useRef, useState } from 'react';
import { Check, Copy, Globe, MessageSquare, Plus, Send } from 'lucide-react';
import type {
  AppConfig,
  ChatMessageItem,
  Conversation,
  GroundingSource,
  UserProfile,
} from '../types/studio';
import {
  createConversationRecord,
  loadConversationMessages,
  loadUserConversations,
  saveConversationMessage,
} from '../lib/firebase';
import { GeminiLogo } from './GeminiLogo';

interface ChatWorkspaceProps {
  profile: UserProfile;
  appConfig: AppConfig;
  canUseAi: boolean;
  blockReason: string | null;
  onTokensConsumed: (tokensUsed: number) => Promise<void>;
  onOpenLoveModal: () => void;
}

const QUICK_STARTERS = [
  'Explain quantum computing to me in simple everyday language',
  'Create a 7-day productive morning routine and study plan',
  'Give me 5 creative startup ideas that solve real daily problems',
  'Help me write a thoughtful, confident email for a job application',
];

export function ChatWorkspace({
  profile,
  appConfig,
  canUseAi,
  blockReason,
  onTokensConsumed,
  onOpenLoveModal,
}: ChatWorkspaceProps) {
  const [conversations, setConversations] = useState<Conversation[]>([]);
  const [activeConvId, setActiveConvId] = useState<string | null>(null);
  const [messages, setMessages] = useState<ChatMessageItem[]>([]);
  const [input, setInput] = useState('');
  const [useSearch, setUseSearch] = useState(appConfig.enableWebSearch);
  const [streaming, setStreaming] = useState(false);
  const [loadingHistory, setLoadingHistory] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const bottomRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    let active = true;
    async function init() {
      setLoadingHistory(true);
      try {
        const list = await loadUserConversations(profile.uid);
        if (!active) return;
        const chatConvs = list.filter((c) => c.mode === 'chat');
        setConversations(chatConvs);
        if (chatConvs.length > 0) {
          setActiveConvId(chatConvs[0].id);
        }
      } catch (err) {
        if (active) {
          setError(err instanceof Error ? err.message : 'Unable to load conversations.');
        }
      } finally {
        if (active) setLoadingHistory(false);
      }
    }
    void init();
    return () => {
      active = false;
    };
  }, [profile.uid]);

  useEffect(() => {
    let active = true;
    if (!activeConvId) {
      setMessages([]);
      return;
    }
    async function fetchMsgs() {
      try {
        const list = await loadConversationMessages(profile.uid, activeConvId!);
        if (active) setMessages(list);
      } catch (err) {
        if (active) {
          setError(err instanceof Error ? err.message : 'Unable to load messages.');
        }
      }
    }
    void fetchMsgs();
    return () => {
      active = false;
    };
  }, [profile.uid, activeConvId]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages.length, streaming]);

  function handleStartNewChat() {
    setActiveConvId(null);
    setMessages([]);
    setError(null);
  }

  async function handleSend(e?: React.FormEvent, overridePrompt?: string) {
    if (e) e.preventDefault();
    const promptText = (overridePrompt ?? input).trim();
    if (!promptText || streaming) return;

    if (!canUseAi) {
      setError(blockReason || 'Token quota or trial limit reached.');
      return;
    }

    setError(null);
    if (!overridePrompt) setInput('');
    setStreaming(true);

    let convId = activeConvId;
    const isFirstMessageInConv = !convId;
    if (!convId) {
      convId = `conv-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
      const title = promptText.slice(0, 64);
      try {
        await createConversationRecord(profile.uid, convId, title, 'chat');
        const newConv: Conversation = {
          id: convId,
          ownerId: profile.uid,
          title,
          mode: 'chat',
          tokensSpent: 0,
          createdAt: new Date().toISOString(),
          updatedAt: new Date().toISOString(),
        };
        setConversations((prev) => [newConv, ...prev]);
        setActiveConvId(convId);
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Could not start conversation.');
        setStreaming(false);
        return;
      }
    }

    const userMsg: ChatMessageItem = {
      id: `msg-${Date.now()}`,
      ownerId: profile.uid,
      role: 'user',
      content: promptText,
      tokensUsed: 0,
      createdAt: new Date().toISOString(),
    };

    const assistantId = `msg-${Date.now() + 1}`;
    const assistantPlaceholder: ChatMessageItem = {
      id: assistantId,
      ownerId: profile.uid,
      role: 'assistant',
      content: '',
      tokensUsed: 0,
      createdAt: new Date().toISOString(),
    };

    const historyForApi = [...messages, userMsg].map((m) => ({
      role: m.role,
      content: m.content,
    }));

    setMessages((prev) => [...prev, userMsg, assistantPlaceholder]);

    let finalReply = '';
    let collectedSources: GroundingSource[] = [];
    let tokensUsed = 20;

    try {
      await saveConversationMessage(
        profile.uid,
        convId,
        userMsg,
        undefined,
        isFirstMessageInConv ? promptText.slice(0, 64) : undefined
      );

      const response = await fetch('/api/ai/chat/stream', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          messages: historyForApi,
          model: appConfig.activeModel,
          thinkingLevel: appConfig.thinkingLevel,
          useSearch: useSearch && appConfig.enableWebSearch,
          systemInstruction: appConfig.geminiSystemInstruction,
          writingGuidelines: appConfig.geminiWritingGuidelines,
          responseStyle: appConfig.responseStyle,
          customKnowledge: appConfig.customKnowledge,
        }),
      });

      if (!response.ok || !response.body) {
        throw new Error('Could not connect to AI chat stream.');
      }

      const reader = response.body.getReader();
      const decoder = new TextDecoder();
      let buffer = '';

      while (true) {
        const { value, done } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });
        const events = buffer.split('\n\n');
        buffer = events.pop() || '';

        for (const rawEvent of events) {
          const line = rawEvent.trim();
          if (!line.startsWith('data:')) continue;
          const payload = JSON.parse(line.slice(5).trim()) as {
            type: 'chunk' | 'sources' | 'usage' | 'error' | 'done';
            text?: string;
            sources?: GroundingSource[];
            tokensUsed?: number;
            error?: string;
          };

          if (payload.type === 'chunk' && payload.text) {
            finalReply += payload.text;
            setMessages((prev) =>
              prev.map((m) => (m.id === assistantId ? { ...m, content: finalReply } : m))
            );
          } else if (payload.type === 'sources' && payload.sources) {
            collectedSources = payload.sources;
            setMessages((prev) =>
              prev.map((m) => (m.id === assistantId ? { ...m, sources: collectedSources } : m))
            );
          } else if (payload.type === 'usage' && typeof payload.tokensUsed === 'number') {
            tokensUsed = payload.tokensUsed;
          } else if (payload.type === 'error') {
            throw new Error(payload.error || 'Chat response failed.');
          }
        }
      }

      if (finalReply.trim()) {
        const finalAssistantMsg: ChatMessageItem = {
          id: assistantId,
          ownerId: profile.uid,
          role: 'assistant',
          content: finalReply,
          sources: collectedSources,
          tokensUsed,
          createdAt: new Date().toISOString(),
        };
        const currentConv = conversations.find((c) => c.id === convId);
        const totalConvSpent = (currentConv?.tokensSpent || 0) + tokensUsed;
        await saveConversationMessage(profile.uid, convId, finalAssistantMsg, totalConvSpent);
        await onTokensConsumed(tokensUsed);
        setConversations((prev) =>
          prev.map((c) =>
            c.id === convId ? { ...c, tokensSpent: totalConvSpent, updatedAt: new Date().toISOString() } : c
          )
        );
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to complete chat response.');
      setMessages((prev) => prev.filter((m) => m.id !== assistantId || m.content.trim().length > 0));
    } finally {
      setStreaming(false);
    }
  }

  return (
    <div className="grid grid-cols-1 lg:grid-cols-[260px_minmax(0,1fr)] gap-6 items-start">
      {/* Left Conversation History */}
      <aside className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-2xl p-4 space-y-4">
        <button
          type="button"
          onClick={handleStartNewChat}
          className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 text-xs font-semibold rounded-xl bg-gradient-to-r from-blue-600 via-indigo-600 to-cyan-600 text-white hover:opacity-95 transition-opacity"
        >
          <Plus className="w-4 h-4" />
          New Chat
        </button>

        <div className="space-y-1.5">
          <p className="text-xs font-semibold text-slate-500 dark:text-slate-400 px-1">
            Recent Chats
          </p>
          {loadingHistory ? (
            <p className="text-xs text-slate-400 px-2 py-3">Loading chats...</p>
          ) : conversations.length === 0 ? (
            <p className="text-xs text-slate-500 dark:text-slate-400 px-2 py-3">
              Your saved chats will appear here.
            </p>
          ) : (
            <div className="space-y-1 max-h-[460px] overflow-y-auto pr-1">
              {conversations.map((conv) => {
                const isSelected = conv.id === activeConvId;
                return (
                  <button
                    key={conv.id}
                    type="button"
                    onClick={() => setActiveConvId(conv.id)}
                    className={`w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-left transition-colors ${
                      isSelected
                        ? 'bg-blue-600/10 text-blue-700 dark:bg-cyan-500/15 dark:text-cyan-300 font-semibold'
                        : 'text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800/70'
                    }`}
                  >
                    <MessageSquare className="w-3.5 h-3.5 shrink-0 opacity-70" />
                    <span className="text-xs truncate">{conv.title}</span>
                  </button>
                );
              })}
            </div>
          )}
        </div>
      </aside>

      {/* Main Vibrant Chat Window */}
      <section className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-2xl flex flex-col h-[680px] overflow-hidden">
        {/* Chat Subheader */}
        <div className="flex flex-wrap items-center justify-between gap-3 px-5 py-3.5 border-b border-slate-200 dark:border-slate-800 bg-slate-50/80 dark:bg-[#0E1420]">
          <div className="flex items-center gap-2.5">
            <GeminiLogo size={22} />
            <span className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              Chat AI
            </span>
            <span className="text-slate-400" aria-hidden="true">
              ·
            </span>
            <span className="text-xs text-slate-600 dark:text-slate-400">
              {appConfig.activeModel === 'gemini-4-hydrogen' ? 'Gemini 4 Hydrogen' : 'Gemini 3.5 Flash Lite'}
            </span>
          </div>

          {appConfig.enableWebSearch && (
            <button
              type="button"
              onClick={() => setUseSearch((v) => !v)}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border transition-colors ${
                useSearch
                  ? 'bg-blue-600 text-white border-blue-600 dark:bg-cyan-500 dark:text-slate-950 dark:border-cyan-500'
                  : 'bg-white dark:bg-[#161F30] text-slate-700 dark:text-slate-300 border-slate-300 dark:border-slate-700'
              }`}
            >
              <Globe className="w-3.5 h-3.5" />
              Live Web Search: {useSearch ? 'On' : 'Off'}
            </button>
          )}
        </div>

        {/* Messages Area */}
        <div className="flex-1 overflow-y-auto p-5 space-y-5">
          {messages.length === 0 ? (
            <div className="h-full flex flex-col items-center justify-center text-center max-w-xl mx-auto space-y-5">
              <GeminiLogo size={80} variant="full" />
              <div className="space-y-2">
                <h1 className="font-display text-2xl font-bold text-slate-900 dark:text-slate-100 text-balance">
                  {appConfig.welcomeHeadline}
                </h1>
                <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
                  {appConfig.welcomeSubtitle}
                </p>
              </div>
              {appConfig.enableQuickStarters && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 w-full pt-2">
                  {QUICK_STARTERS.map((starter) => (
                    <button
                      key={starter}
                      type="button"
                      disabled={streaming}
                      onClick={() => void handleSend(undefined, starter)}
                      className="p-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#0D131F] text-left text-xs text-slate-800 dark:text-slate-200 hover:border-blue-500 dark:hover:border-cyan-400 transition-colors"
                    >
                      {starter}
                    </button>
                  ))}
                </div>
              )}
            </div>
          ) : (
            messages.map((msg) => {
              const isUser = msg.role === 'user';
              return (
                <div key={msg.id} className={`flex ${isUser ? 'justify-end' : 'justify-start'}`}>
                  <div
                    className={`max-w-3xl rounded-2xl px-4 py-3.5 ${
                      isUser
                        ? 'bg-gradient-to-r from-blue-600 via-indigo-600 to-cyan-600 text-white'
                        : 'bg-slate-50 dark:bg-[#0D131F] text-slate-900 dark:text-slate-100 border border-slate-200 dark:border-slate-800 w-full'
                    }`}
                  >
                    {!isUser && (
                      <div className="flex items-center justify-between gap-3 mb-2">
                        <div className="flex items-center gap-2">
                          <GeminiLogo size={16} />
                          <span className="text-xs font-semibold text-slate-800 dark:text-slate-200">
                            {appConfig.appName}
                          </span>
                        </div>
                        {msg.content && (
                          <button
                            type="button"
                            onClick={() => {
                              navigator.clipboard.writeText(msg.content);
                              setCopiedId(msg.id);
                              setTimeout(() => setCopiedId(null), 1500);
                            }}
                            className="inline-flex items-center gap-1 text-[11px] font-medium text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100"
                          >
                            {copiedId === msg.id ? (
                              <Check className="w-3 h-3" />
                            ) : (
                              <Copy className="w-3 h-3" />
                            )}
                            {copiedId === msg.id ? 'Copied' : 'Copy'}
                          </button>
                        )}
                      </div>
                    )}

                    <div className="whitespace-pre-wrap text-sm leading-relaxed">
                      {msg.content || (streaming && !isUser ? 'Thinking...' : '')}
                    </div>

                    {msg.sources && msg.sources.length > 0 && (
                      <div className="mt-3 pt-2.5 border-t border-slate-200 dark:border-slate-800 flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-slate-500 dark:text-slate-400">
                        <span className="font-semibold text-slate-700 dark:text-slate-300">
                          Sources:
                        </span>
                        {msg.sources.map((src, i) => (
                          <a
                            key={i}
                            href={src.uri}
                            target="_blank"
                            rel="noreferrer"
                            className="underline hover:text-blue-600 dark:hover:text-cyan-400 truncate max-w-[220px]"
                          >
                            {src.title}
                          </a>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              );
            })
          )}
          <div ref={bottomRef} />
        </div>

        {/* Quota or API Error Bar */}
        {(error || !canUseAi) && (
          <div className="mx-5 mb-3 px-4 py-2.5 rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-900/70 text-xs text-amber-950 dark:text-amber-100 flex flex-wrap items-center justify-between gap-2">
            <span>{error || blockReason}</span>
            {!profile.isUnlimited && !profile.lovedAppBonusClaimed && (
              <button
                type="button"
                onClick={onOpenLoveModal}
                className="px-3 py-1 rounded-lg bg-gradient-to-r from-blue-600 to-rose-500 text-white font-semibold"
              >
                Unlock +{appConfig.loveBonusTokens.toLocaleString()} Bonus Tokens
              </button>
            )}
          </div>
        )}

        {/* Composer */}
        <form
          onSubmit={(e) => void handleSend(e)}
          className="p-4 border-t border-slate-200 dark:border-slate-800 bg-slate-50/80 dark:bg-[#0E1420] flex items-end gap-3"
        >
          <textarea
            rows={2}
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !e.shiftKey) {
                e.preventDefault();
                void handleSend();
              }
            }}
            placeholder="Ask anything..."
            className="flex-1 rounded-xl px-4 py-2.5 text-sm bg-white dark:bg-[#090D16] text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 border border-slate-200 dark:border-slate-800 focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 resize-none"
          />
          <button
            type="submit"
            disabled={streaming || !input.trim() || !canUseAi}
            className="inline-flex items-center gap-2 px-5 py-3 text-xs font-semibold rounded-xl bg-gradient-to-r from-blue-600 via-indigo-600 to-cyan-600 text-white hover:opacity-95 disabled:opacity-50 transition-opacity whitespace-nowrap shrink-0"
          >
            <Send className="w-3.5 h-3.5" />
            {streaming ? 'Sending...' : 'Send'}
          </button>
        </form>
      </section>
    </div>
  );
}
