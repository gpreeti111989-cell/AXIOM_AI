import 'dotenv/config';
import express, { Request, Response } from 'express';
import path from 'path';
import { fileURLToPath } from 'url';
import { GoogleGenAI, ThinkingLevel, Type } from '@google/genai';
import type { ResponseStyle, StudioModelId, StudioThinkingLevel } from './src/types/studio.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT || 3000);

const ai = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
  httpOptions: {
    headers: {
      'User-Agent': 'aistudio-build',
    },
  },
});

function resolveModel(model?: string): StudioModelId {
  return model === 'gemini-3.5-flash-lite' ? 'gemini-3.5-flash-lite' : 'gemini-4-hydrogen';
}

function mapThinkingLevel(level?: string): ThinkingLevel {
  switch (level as StudioThinkingLevel) {
    case 'LOW':
      return ThinkingLevel.LOW;
    case 'HIGH':
      return ThinkingLevel.HIGH;
    case 'XHIGH':
      return ThinkingLevel.XHIGH;
    case 'MEDIUM':
    default:
      return ThinkingLevel.MEDIUM;
  }
}

function buildStyleDirectives(responseStyle?: ResponseStyle, customKnowledge?: string): string {
  const parts: string[] = [];
  switch (responseStyle) {
    case 'concise':
      parts.push('Response Style: Keep answers crisp, direct, and concise with minimal fluff.');
      break;
    case 'detailed':
      parts.push('Response Style: Provide thorough, step-by-step explanations with rich context and examples.');
      break;
    case 'creative':
      parts.push('Response Style: Use imaginative, engaging, vivid phrasing and fresh perspectives.');
      break;
    case 'balanced':
    default:
      parts.push('Response Style: Balance clarity, helpful depth, and readability.');
      break;
  }
  if (customKnowledge?.trim()) {
    parts.push(`Admin Shared Knowledge & Facts:\n${customKnowledge.trim().slice(0, 4000)}`);
  }
  return parts.join('\n\n');
}

function buildModelConfig(
  model: StudioModelId,
  thinkingLevel: string | undefined,
  systemInstruction: string
) {
  const cfg: Record<string, unknown> = {
    systemInstruction,
  };
  if (model === 'gemini-4-hydrogen') {
    cfg.thinkingConfig = {
      thinkingLevel: mapThinkingLevel(thinkingLevel),
    };
  }
  return cfg;
}

function estimateTokenUsage(inputText: string, outputText: string): number {
  const totalChars = inputText.length + outputText.length;
  return Math.min(500, Math.max(12, Math.ceil(totalChars / 18)));
}

function formatGeminiError(err: unknown): { status: number; message: string } {
  const raw = err instanceof Error ? err.message : String(err);
  const lower = raw.toLowerCase();
  if (!process.env.GEMINI_API_KEY) {
    return {
      status: 500,
      message: 'GEMINI_API_KEY is not configured. Please add it in Settings > Secrets.',
    };
  }
  if (lower.includes('api_key_invalid') || lower.includes('permission_denied') || lower.includes('403')) {
    return {
      status: 403,
      message: 'Gemini API authentication failed. Please check your API key in Settings > Secrets.',
    };
  }
  if (lower.includes('resource_exhausted') || lower.includes('429') || lower.includes('quota')) {
    return {
      status: 429,
      message: 'Gemini API rate limit or quota reached. Please wait a moment or check Settings > Secrets.',
    };
  }
  if (lower.includes('not_found') || lower.includes('404')) {
    return {
      status: 404,
      message: 'Requested Gemini model was not found. Please switch to gemini-4-hydrogen.',
    };
  }
  return {
    status: 500,
    message: raw || 'Gemini request failed.',
  };
}

async function withRetry<T>(fn: () => Promise<T>, retries = 1): Promise<T> {
  let lastErr: unknown;
  for (let attempt = 0; attempt <= retries; attempt++) {
    try {
      return await fn();
    } catch (err) {
      lastErr = err;
      const msg = (err instanceof Error ? err.message : String(err)).toLowerCase();
      if (
        attempt === retries ||
        msg.includes('400') ||
        msg.includes('403') ||
        msg.includes('api_key_invalid') ||
        msg.includes('permission_denied')
      ) {
        throw err;
      }
      await new Promise((r) => setTimeout(r, 600 * (attempt + 1)));
    }
  }
  throw lastErr;
}

async function createServer() {
  const app = express();
  app.use(express.json({ limit: '10mb' }));

  app.get('/api/health', (_req: Request, res: Response) => {
    res.json({
      ok: true,
      apiConfigured: Boolean(process.env.GEMINI_API_KEY),
    });
  });

  // 1. Streaming Chat AI
  app.post('/api/ai/chat/stream', async (req: Request, res: Response) => {
    const {
      messages,
      model,
      thinkingLevel,
      useSearch,
      systemInstruction,
      writingGuidelines,
      responseStyle,
      customKnowledge,
    } = req.body as {
      messages: Array<{ role: 'user' | 'assistant'; content: string }>;
      model?: StudioModelId;
      thinkingLevel?: StudioThinkingLevel;
      useSearch?: boolean;
      systemInstruction?: string;
      writingGuidelines?: string;
      responseStyle?: ResponseStyle;
      customKnowledge?: string;
    };

    if (!Array.isArray(messages) || messages.length === 0) {
      res.status(400).json({ error: 'messages array is required.' });
      return;
    }

    const activeModel = resolveModel(model);
    const combinedInstruction = [
      systemInstruction ||
        'You are AXIOM AI, a warm, brilliant, and helpful AI assistant powered by Gemini.',
      writingGuidelines ||
        'Respond in crisp, well-structured prose. Do NOT output raw programming source code unless explicitly unavoidable; explain ideas clearly in human language.',
      buildStyleDirectives(responseStyle, customKnowledge),
    ]
      .filter(Boolean)
      .join('\n\n');

    const contents = messages.map((m) => ({
      role: m.role === 'assistant' ? 'model' : 'user',
      parts: [{ text: String(m.content || '').slice(0, 12000) }],
    }));

    const inputText = messages.map((m) => m.content).join(' ');

    res.setHeader('Content-Type', 'text/event-stream');
    res.setHeader('Cache-Control', 'no-cache');
    res.setHeader('Connection', 'keep-alive');

    try {
      const config: Record<string, unknown> = buildModelConfig(
        activeModel,
        thinkingLevel || 'HIGH',
        combinedInstruction
      );
      if (useSearch) {
        config.tools = [{ googleSearch: {} }];
      }

      const stream = await ai.models.generateContentStream({
        model: activeModel,
        contents,
        config,
      });

      const collectedSources = new Map<string, { title: string; uri: string }>();
      let outputText = '';

      for await (const chunk of stream) {
        const textChunk = chunk.text;
        if (textChunk) {
          outputText += textChunk;
          res.write(`data: ${JSON.stringify({ type: 'chunk', text: textChunk })}\n\n`);
        }
        const chunksMeta = chunk.candidates?.[0]?.groundingMetadata?.groundingChunks;
        if (Array.isArray(chunksMeta)) {
          for (const g of chunksMeta) {
            if (g.web?.uri && !collectedSources.has(g.web.uri)) {
              collectedSources.set(g.web.uri, {
                title: g.web.title || g.web.uri,
                uri: g.web.uri,
              });
            }
          }
        }
      }

      if (collectedSources.size > 0) {
        res.write(
          `data: ${JSON.stringify({
            type: 'sources',
            sources: Array.from(collectedSources.values()),
          })}\n\n`
        );
      }

      const tokensUsed = estimateTokenUsage(inputText, outputText);
      res.write(`data: ${JSON.stringify({ type: 'usage', tokensUsed })}\n\n`);
      res.write(`data: ${JSON.stringify({ type: 'done' })}\n\n`);
      res.end();
    } catch (err) {
      const formatted = formatGeminiError(err);
      res.write(`data: ${JSON.stringify({ type: 'error', error: formatted.message })}\n\n`);
      res.end();
    }
  });

  // 2. Idea & Writing Studio (No source code output)
  app.post('/api/ai/studio', async (req: Request, res: Response) => {
    const {
      category,
      prompt,
      tone,
      model,
      thinkingLevel,
      systemInstruction,
      writingGuidelines,
      responseStyle,
      customKnowledge,
    } = req.body as {
      category: string;
      prompt: string;
      tone?: string;
      model?: StudioModelId;
      thinkingLevel?: StudioThinkingLevel;
      systemInstruction?: string;
      writingGuidelines?: string;
      responseStyle?: ResponseStyle;
      customKnowledge?: string;
    };

    if (!prompt?.trim()) {
      res.status(400).json({ error: 'Prompt is required.' });
      return;
    }

    const activeModel = resolveModel(model);
    const fullInstruction = [
      systemInstruction || 'You are AXIOM AI Idea Studio.',
      writingGuidelines || '',
      buildStyleDirectives(responseStyle, customKnowledge),
      'Produce polished, human-readable writing, study material, plans, or creative work. Never include raw source code.',
    ]
      .filter(Boolean)
      .join('\n\n');

    const userPrompt = `Category: ${category || 'Creative Writing'}
Tone / Style: ${tone || 'Clear, insightful, engaging'}
Request:
${prompt.trim()}`;

    try {
      const response = await withRetry(() =>
        ai.models.generateContent({
          model: activeModel,
          contents: userPrompt,
          config: {
            ...buildModelConfig(activeModel, thinkingLevel || 'HIGH', fullInstruction),
            responseMimeType: 'application/json',
            responseSchema: {
              type: Type.OBJECT,
              properties: {
                title: { type: Type.STRING },
                category: { type: Type.STRING },
                summary: { type: Type.STRING },
                content: { type: Type.STRING, description: 'Full polished text output' },
                highlights: { type: Type.ARRAY, items: { type: Type.STRING } },
                nextIdeas: { type: Type.ARRAY, items: { type: Type.STRING } },
              },
              required: ['title', 'category', 'summary', 'content', 'highlights', 'nextIdeas'],
            },
          },
        })
      );

      const rawText = (response.text || '{}').trim();
      const parsed = JSON.parse(rawText);
      const tokensUsed = estimateTokenUsage(userPrompt, rawText);
      res.json({ result: { ...parsed, tokensUsed } });
    } catch (err) {
      const formatted = formatGeminiError(err);
      res.status(formatted.status).json({ error: formatted.message });
    }
  });

  // 3. Smart Problem Solver (Human-readable step-by-step solutions, no source code)
  app.post('/api/ai/solve', async (req: Request, res: Response) => {
    const {
      problem,
      context,
      model,
      thinkingLevel,
      systemInstruction,
      writingGuidelines,
      responseStyle,
      customKnowledge,
    } = req.body as {
      problem: string;
      context?: string;
      model?: StudioModelId;
      thinkingLevel?: StudioThinkingLevel;
      systemInstruction?: string;
      writingGuidelines?: string;
      responseStyle?: ResponseStyle;
      customKnowledge?: string;
    };

    if (!problem?.trim()) {
      res.status(400).json({ error: 'Please describe a problem to solve.' });
      return;
    }

    const activeModel = resolveModel(model);
    const fullInstruction = [
      systemInstruction || 'You are an expert problem solver.',
      writingGuidelines || '',
      buildStyleDirectives(responseStyle, customKnowledge),
      'Break down complex math, logic, business, study, or everyday technical challenges into clear diagnosis, numbered action steps, and key takeaways. Do NOT output raw source code.',
    ]
      .filter(Boolean)
      .join('\n\n');

    const userPrompt = `Problem:\n${problem.trim()}\n${
      context?.trim() ? `\nExtra Details:\n${context.trim()}` : ''
    }`;

    try {
      const response = await withRetry(() =>
        ai.models.generateContent({
          model: activeModel,
          contents: userPrompt,
          config: {
            ...buildModelConfig(activeModel, thinkingLevel || 'HIGH', fullInstruction),
            responseMimeType: 'application/json',
            responseSchema: {
              type: Type.OBJECT,
              properties: {
                title: { type: Type.STRING },
                summary: { type: Type.STRING },
                diagnosis: { type: Type.STRING },
                steps: { type: Type.ARRAY, items: { type: Type.STRING } },
                keyTakeaways: { type: Type.ARRAY, items: { type: Type.STRING } },
              },
              required: ['title', 'summary', 'diagnosis', 'steps', 'keyTakeaways'],
            },
          },
        })
      );

      const rawText = (response.text || '{}').trim();
      const parsed = JSON.parse(rawText);
      const tokensUsed = estimateTokenUsage(userPrompt, rawText);
      res.json({ result: { ...parsed, tokensUsed } });
    } catch (err) {
      const formatted = formatGeminiError(err);
      res.status(formatted.status).json({ error: formatted.message });
    }
  });

  // 4. Interactive Experience Preview (Renders visual app directly; UI never exposes source code)
  app.post('/api/ai/preview', async (req: Request, res: Response) => {
    const {
      prompt,
      currentPreviewHtml,
      themeMode,
      model,
      thinkingLevel,
      systemInstruction: adminSystemInstruction,
      writingGuidelines,
      responseStyle,
      customKnowledge,
    } = req.body as {
      prompt: string;
      currentPreviewHtml?: string;
      themeMode?: 'light' | 'dark';
      model?: StudioModelId;
      thinkingLevel?: StudioThinkingLevel;
      systemInstruction?: string;
      writingGuidelines?: string;
      responseStyle?: ResponseStyle;
      customKnowledge?: string;
    };

    if (!prompt?.trim()) {
      res.status(400).json({ error: 'Please describe what interactive experience to create.' });
      return;
    }

    const activeModel = resolveModel(model);
    const systemInstruction = [
      `You design vibrant, self-contained interactive visual web experiences (calculators, quizzes, interactive planners, study flashcards, visual dashboards, or landing previews).
Rules:
1. Return a complete standalone HTML5 document in 'previewHtml' with inline CSS/JS and crisp light/dark contrast.
2. Favor ${themeMode === 'light' ? 'light background with dark readable text' : 'deep dark background with bright readable text'} and Gemini-inspired blue/cyan/indigo/coral accents.
3. Never use window.alert(), window.confirm(), or external stock image URLs (use SVG or Canvas).`,
      adminSystemInstruction ? `Brand & AI Persona:\n${adminSystemInstruction}` : '',
      writingGuidelines ? `Writing Guidelines:\n${writingGuidelines}` : '',
      buildStyleDirectives(responseStyle, customKnowledge),
    ]
      .filter(Boolean)
      .join('\n\n');

    const userPrompt = currentPreviewHtml?.trim()
      ? `Upgrade or modify the current interactive preview:\n${prompt.trim()}\n\nExisting Preview Reference:\n${currentPreviewHtml.slice(0, 12000)}`
      : `Create this interactive visual experience:\n${prompt.trim()}`;

    try {
      const response = await withRetry(() =>
        ai.models.generateContent({
          model: activeModel,
          contents: userPrompt,
          config: {
            ...buildModelConfig(activeModel, thinkingLevel || 'HIGH', systemInstruction),
            responseMimeType: 'application/json',
            responseSchema: {
              type: Type.OBJECT,
              properties: {
                title: { type: Type.STRING },
                summary: { type: Type.STRING },
                previewHtml: { type: Type.STRING },
                features: { type: Type.ARRAY, items: { type: Type.STRING } },
                nextIdeas: { type: Type.ARRAY, items: { type: Type.STRING } },
              },
              required: ['title', 'summary', 'previewHtml', 'features', 'nextIdeas'],
            },
          },
        })
      );

      const rawText = (response.text || '{}').trim();
      const parsed = JSON.parse(rawText);
      const tokensUsed = estimateTokenUsage(userPrompt, rawText);
      res.json({ result: { ...parsed, tokensUsed } });
    } catch (err) {
      const formatted = formatGeminiError(err);
      res.status(formatted.status).json({ error: formatted.message });
    }
  });

  // 5. Admin Gemini Writing Sandbox
  app.post('/api/ai/admin-test', async (req: Request, res: Response) => {
    const {
      systemInstruction,
      writingGuidelines,
      responseStyle,
      customKnowledge,
      prompt,
      model,
      thinkingLevel,
    } = req.body as {
      systemInstruction?: string;
      writingGuidelines?: string;
      responseStyle?: ResponseStyle;
      customKnowledge?: string;
      prompt: string;
      model?: StudioModelId;
      thinkingLevel?: StudioThinkingLevel;
    };

    if (!prompt?.trim()) {
      res.status(400).json({ error: 'Test prompt is required.' });
      return;
    }

    const activeModel = resolveModel(model);
    const fullInstruction = [
      systemInstruction || 'You are a helpful Gemini assistant.',
      writingGuidelines || '',
      buildStyleDirectives(responseStyle, customKnowledge),
    ]
      .filter(Boolean)
      .join('\n\n');

    try {
      const response = await withRetry(() =>
        ai.models.generateContent({
          model: activeModel,
          contents: prompt.trim(),
          config: buildModelConfig(activeModel, thinkingLevel || 'HIGH', fullInstruction),
        })
      );
      res.json({ text: response.text || '' });
    } catch (err) {
      const formatted = formatGeminiError(err);
      res.status(formatted.status).json({ error: formatted.message });
    }
  });

  // Vite / Static serving
  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req: Request, res: Response) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`AXIOM AI server listening on http://0.0.0.0:${PORT}`);
  });
}

createServer();
