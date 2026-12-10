import 'dotenv/config';
import express from 'express';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { GoogleGenAI, Type } from '@google/genai';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT || 3000);
const MODEL_NAME = 'gemini-3.5-flash-lite';

function getAiClient(): GoogleGenAI | null {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    return null;
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

interface SourcePayload {
  id: string;
  title: string;
  kind: string;
  content: string;
}

interface MemoryPayload {
  category: string;
  fact: string;
  sourceId: string;
}

interface HistoryPayload {
  role: string;
  text: string;
}

function extractErrorInfo(err: unknown): { status: number; message: string } {
  const raw = err instanceof Error ? err.message : String(err);
  let status = 500;
  let message = raw || 'Unexpected server error.';

  try {
    const parsed = JSON.parse(raw) as { error?: { code?: number; message?: string } };
    if (parsed?.error?.code) status = parsed.error.code;
    if (parsed?.error?.message) message = parsed.error.message;
  } catch {
    if (raw.includes('503') || raw.includes('UNAVAILABLE')) status = 503;
    else if (raw.includes('429') || raw.includes('RESOURCE_EXHAUSTED')) status = 429;
  }

  return { status, message };
}

async function generateWithRetry<T>(fn: () => Promise<T>, maxAttempts = 3): Promise<T> {
  let lastErr: unknown;
  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    try {
      return await fn();
    } catch (err) {
      lastErr = err;
      const { status } = extractErrorInfo(err);
      const isTransient = status === 503 || status === 429;
      if (!isTransient || attempt === maxAttempts) {
        throw err;
      }
      await new Promise((r) => setTimeout(r, 400 * Math.pow(2, attempt - 1)));
    }
  }
  throw lastErr;
}

const app = express();
app.use(express.json({ limit: '2mb' }));

app.post('/api/agent/learn', async (req, res) => {
  try {
    const { title, kind, content } = req.body as {
      title?: string;
      kind?: string;
      content?: string;
    };

    if (!title || !content || typeof content !== 'string') {
      res.status(400).json({ error: 'Missing required fields: title and content.' });
      return;
    }

    const ai = getAiClient();
    if (!ai) {
      res.status(503).json({
        error: 'Gemini API key is not configured in Settings > Secrets.',
      });
      return;
    }

    const prompt = [
      `Analyze this user-collected data source titled "${title.slice(0, 160)}" (kind: ${kind ?? 'note'}).`,
      'Produce a concise 1-2 sentence summary and extract 2 to 5 durable, actionable memories that an AI agent can reuse when cooperating on code, spreadsheets, workflows, or animations.',
      'Data content:',
      content.slice(0, 24000),
    ].join('\n\n');

    const response = await generateWithRetry(() =>
      ai.models.generateContent({
        model: MODEL_NAME,
        contents: prompt,
        config: {
          systemInstruction:
            'You are Markov, a calm, precise cooperative AI agent. Distill structured, factual, high-signal memories from the user’s collected data without fabricating details.',
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              summary: {
                type: Type.STRING,
                description: 'A crisp 1-2 sentence synthesis of the data source.',
              },
              memories: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    category: {
                      type: Type.STRING,
                      description: 'One of: pattern, preference, schema, formula, workflow, principle',
                    },
                    fact: {
                      type: Type.STRING,
                      description: 'A single clear reusable insight or rule learned from the data.',
                    },
                    confidence: {
                      type: Type.NUMBER,
                      description: 'Confidence score from 0.5 to 1.0.',
                    },
                  },
                  required: ['category', 'fact', 'confidence'],
                },
              },
            },
            required: ['summary', 'memories'],
          },
        },
      })
    );

    const rawText = (response.text ?? '{}').trim();
    const parsed = JSON.parse(rawText) as {
      summary?: string;
      memories?: Array<{ category?: string; fact?: string; confidence?: number }>;
    };

    res.json({
      summary: parsed.summary ?? '',
      memories: Array.isArray(parsed.memories) ? parsed.memories.slice(0, 5) : [],
    });
  } catch (err) {
    const { status, message } = extractErrorInfo(err);
    res.status(status).json({ error: message });
  }
});

app.post('/api/agent/cooperate', async (req, res) => {
  try {
    const { prompt, mode, sources, memories, activeArtifact, history } = req.body as {
      prompt?: string;
      mode?: string;
      sources?: SourcePayload[];
      memories?: MemoryPayload[];
      activeArtifact?: Record<string, unknown> | null;
      history?: HistoryPayload[];
    };

    if (!prompt || typeof prompt !== 'string' || !prompt.trim()) {
      res.status(400).json({ error: 'Prompt is required.' });
      return;
    }

    const ai = getAiClient();
    if (!ai) {
      res.status(503).json({
        error: 'Gemini API key is not configured in Settings > Secrets.',
      });
      return;
    }

    const safeSources = Array.isArray(sources) ? sources.slice(0, 5) : [];
    const safeMemories = Array.isArray(memories) ? memories.slice(0, 12) : [];
    const safeHistory = Array.isArray(history) ? history.slice(-6) : [];

    const contextSections = [
      `Requested mode: ${mode ?? 'auto'}`,
      safeSources.length > 0
        ? `Collected Data Sources:\n${safeSources
            .map((s) => `- [${s.id}] ${s.title} (${s.kind}):\n${s.content.slice(0, 2500)}`)
            .join('\n\n')}`
        : 'Collected Data Sources: None provided yet.',
      safeMemories.length > 0
        ? `Learned Memories:\n${safeMemories
            .map((m) => `- (${m.category}, source ${m.sourceId}): ${m.fact}`)
            .join('\n')}`
        : 'Learned Memories: None distilled yet.',
      activeArtifact
        ? `Current Active Studio Artifact (collaborate on or evolve this when relevant):\n${JSON.stringify(activeArtifact).slice(0, 4000)}`
        : 'Current Active Studio Artifact: None.',
      safeHistory.length > 0
        ? `Recent Conversation:\n${safeHistory
            .map((h) => `${h.role.toUpperCase()}: ${h.text.slice(0, 600)}`)
            .join('\n')}`
        : '',
      `User Request:\n${prompt.trim()}`,
    ]
      .filter(Boolean)
      .join('\n\n---\n\n');

    const response = await generateWithRetry(() =>
      ai.models.generateContent({
        model: MODEL_NAME,
        contents: contextSections,
      config: {
        systemInstruction: [
          'You are Markov, a sleek, precise, deeply capable cooperative AI agent.',
          'Never begin responses with "Namaste" or refer to Chitprakriti.',
          'Provide direct, clear, highly competent cooperative assistance with electronic precision.',
          'Always ground your response in the user’s collected data and learned memories when relevant, and cite their source IDs in citedSourceIds.',
        ].join(' '),
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            reply: {
              type: Type.STRING,
              description: 'Clear, direct, cooperative response assisting the user with electronic precision.',
            },
            citedSourceIds: {
              type: Type.ARRAY,
              items: { type: Type.STRING },
              description: 'IDs of collected data sources referenced.',
            },
          },
          required: ['reply'],
        },
      },
    })
  );

    const rawText = (response.text ?? '{}').trim();
    const parsed = JSON.parse(rawText) as Record<string, unknown>;
    res.json(parsed);
  } catch (err) {
    const { status, message } = extractErrorInfo(err);
    res.status(status).json({ error: message });
  }
});

// Guard: any unhandled /api/* request must return JSON 404, never fall through to HTML
app.all('/api/*', (req, res) => {
  res.status(404).json({ error: `API route not found: ${req.method} ${req.originalUrl}` });
});

async function startServer() {
  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Markov server listening on http://localhost:${PORT}`);
  });
}

startServer();
