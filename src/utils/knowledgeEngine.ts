import type {
  DataSource,
  DataSourceKind,
  LearnedMemory,
  MemoryCategory,
  WorkflowStep,
} from '../types/agent';

export function sanitizeId(raw: string): string {
  const cleaned = raw.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 128);
  return cleaned.length > 0 ? cleaned : `id_${Date.now()}`;
}

export function detectDataKind(filename: string, content: string): DataSourceKind {
  const lower = filename.toLowerCase();
  if (lower.endsWith('.csv')) return 'csv';
  if (lower.endsWith('.json')) return 'json';
  if (
    lower.endsWith('.ts') ||
    lower.endsWith('.tsx') ||
    lower.endsWith('.js') ||
    lower.endsWith('.py') ||
    lower.endsWith('.html') ||
    lower.endsWith('.css')
  ) {
    return 'code';
  }
  if (lower.endsWith('.md')) return 'markdown';

  const trimmed = content.trim();
  if ((trimmed.startsWith('{') && trimmed.endsWith('}')) || (trimmed.startsWith('[') && trimmed.endsWith(']'))) {
    try {
      JSON.parse(trimmed);
      return 'json';
    } catch {
      // fall through
    }
  }
  const lines = trimmed.split('\n').filter((l) => l.trim().length > 0);
  if (lines.length >= 2 && lines[0].includes(',') && lines[1].includes(',')) {
    return 'csv';
  }
  if (/^(import |export |function |const |def |class )/m.test(trimmed)) {
    return 'code';
  }
  if (/^#{1,3} /m.test(trimmed)) {
    return 'markdown';
  }
  return 'note';
}

export interface ExtractedInsightDraft {
  category: MemoryCategory;
  fact: string;
  confidence: number;
}

export function extractLocalPatterns(source: {
  title: string;
  kind: DataSourceKind;
  content: string;
}): ExtractedInsightDraft[] {
  const insights: ExtractedInsightDraft[] = [];
  const trimmed = source.content.trim();

  if (source.kind === 'csv') {
    const lines = trimmed.split(/\r?\n/).filter((l) => l.trim().length > 0);
    if (lines.length > 0) {
      const headers = lines[0].split(',').map((h) => h.trim()).filter(Boolean);
      insights.push({
        category: 'schema',
        fact: `${source.title} defines ${headers.length} tabular columns (${headers.slice(0, 6).join(', ')}) across ${Math.max(0, lines.length - 1)} records.`,
        confidence: 0.94,
      });
    }
  } else if (source.kind === 'json') {
    try {
      const parsed = JSON.parse(trimmed) as unknown;
      if (Array.isArray(parsed) && parsed.length > 0 && typeof parsed[0] === 'object' && parsed[0] !== null) {
        const keys = Object.keys(parsed[0] as Record<string, unknown>);
        insights.push({
          category: 'schema',
          fact: `${source.title} contains ${parsed.length} JSON records keyed by ${keys.slice(0, 6).join(', ')}.`,
          confidence: 0.93,
        });
      } else if (parsed && typeof parsed === 'object') {
        const keys = Object.keys(parsed as Record<string, unknown>);
        insights.push({
          category: 'schema',
          fact: `${source.title} exposes structured configuration keys: ${keys.slice(0, 6).join(', ')}.`,
          confidence: 0.91,
        });
      }
    } catch {
      // ignore invalid JSON
    }
  } else if (source.kind === 'code') {
    const symbols: string[] = [];
    const fnRegex = /(?:export\s+)?(?:async\s+)?(?:function|const|class|def)\s+([a-zA-Z_][a-zA-Z0-9_]*)/g;
    let match: RegExpExecArray | null;
    while ((match = fnRegex.exec(trimmed)) !== null && symbols.length < 6) {
      symbols.push(match[1]);
    }
    if (symbols.length > 0) {
      insights.push({
        category: 'pattern',
        fact: `${source.title} implements reusable symbols: ${symbols.join(', ')}.`,
        confidence: 0.9,
      });
    }
  }

  const lines = trimmed.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
  for (const line of lines) {
    if (insights.length >= 4) break;
    if (/^(prefer|always|never|rule|convention|principle|goal|use ):?/i.test(line) || line.startsWith('- ')) {
      const clean = line.replace(/^-\s*/, '').slice(0, 260);
      if (clean.length >= 12) {
        insights.push({
          category: 'preference',
          fact: clean,
          confidence: 0.88,
        });
      }
    }
  }

  if (insights.length === 0 && trimmed.length > 0) {
    insights.push({
      category: 'principle',
      fact: `Indexed "${source.title}" (${trimmed.length} chars) for cooperative reasoning.`,
      confidence: 0.82,
    });
  }

  return insights.slice(0, 5);
}

export function rankRelevantKnowledge(
  query: string,
  sources: DataSource[],
  memories: LearnedMemory[],
  maxSources = 4,
  maxMemories = 10
): { sources: DataSource[]; memories: LearnedMemory[] } {
  const terms = query
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter((t) => t.length >= 3);

  const scoreText = (text: string): number => {
    if (terms.length === 0) return 1;
    const lower = text.toLowerCase();
    let score = 0;
    for (const term of terms) {
      if (lower.includes(term)) score += 2;
    }
    return score;
  };

  const rankedSources = [...sources]
    .map((s) => ({
      item: s,
      score: scoreText(`${s.title} ${s.summary ?? ''} ${s.content.slice(0, 600)}`) + (s.updatedAtMs / 1e14),
    }))
    .sort((a, b) => b.score - a.score)
    .slice(0, maxSources)
    .map((x) => x.item);

  const rankedMemories = [...memories]
    .map((m) => ({
      item: m,
      score: scoreText(`${m.category} ${m.fact}`) + m.confidence,
    }))
    .sort((a, b) => b.score - a.score)
    .slice(0, maxMemories)
    .map((x) => x.item);

  return { sources: rankedSources, memories: rankedMemories };
}

export function advanceWorkflowStep(
  steps: WorkflowStep[],
  stepId: string,
  action: 'complete' | 'pause' | 'reset'
): WorkflowStep[] {
  return steps.map((step) => {
    if (step.id !== stepId) return step;
    if (action === 'complete') {
      return {
        ...step,
        status: 'completed',
        outputPreview: step.outputPreview ?? `Completed ${step.operation} step cooperatively.`,
      };
    }
    if (action === 'pause') {
      return { ...step, status: 'paused' };
    }
    return { ...step, status: 'ready' };
  });
}

export function resetAllWorkflowSteps(steps: WorkflowStep[]): WorkflowStep[] {
  return steps.map((step) => ({
    ...step,
    status: 'ready',
  }));
}
