import type {
  AgentMessage,
  DataSource,
  SavedChat,
  SavedChatMessage,
  Workplace,
  WorkplaceAccent,
} from '../types/agent';
import { detectDataKind, sanitizeId } from './knowledgeEngine';

export function suggestChatTitle(messages: Array<Pick<AgentMessage, 'role' | 'text'>>): string {
  const firstUser = messages.find((m) => m.role === 'user' && m.text.trim().length > 0);
  if (!firstUser) return 'Markov Session';
  const normalized = firstUser.text.replace(/\s+/g, ' ').trim();
  if (normalized.length <= 64) return normalized;
  return `${normalized.slice(0, 61).trimEnd()}...`;
}

export function createWorkplaceRecord(
  ownerId: string,
  name: string,
  description = '',
  accent: WorkplaceAccent = 'ocean',
  now = Date.now()
): Workplace {
  const cleanName = name.replace(/\s+/g, ' ').trim().slice(0, 120) || 'Untitled Workplace';
  const cleanDesc = description.trim().slice(0, 500);
  const id = sanitizeId(`wp_${now}_${Math.random().toString(36).slice(2, 6)}`);
  return {
    id,
    ownerId,
    name: cleanName,
    description: cleanDesc || undefined,
    accent,
    linkedRepos: [],
    chatCount: 0,
    createdAtMs: now,
    updatedAtMs: now,
  };
}

export function createSavedChatRecord(params: {
  ownerId: string;
  workplaceId: string;
  title?: string;
  messages: AgentMessage[];
  linkedRepo?: string;
  now?: number;
}): SavedChat {
  const now = params.now ?? Date.now();
  const cleanMsgs: SavedChatMessage[] = params.messages
    .filter((m) => m.text.trim().length > 0)
    .slice(-50)
    .map((m) => ({
      id: sanitizeId(m.id),
      role: m.role,
      text: m.text.slice(0, 12000),
      createdAtMs: m.createdAtMs,
    }));

  const title =
    (params.title ?? '').replace(/\s+/g, ' ').trim().slice(0, 160) ||
    suggestChatTitle(params.messages);

  const lastAssistant = [...cleanMsgs].reverse().find((m) => m.role === 'assistant');
  const summarySource = lastAssistant?.text || cleanMsgs[0]?.text || '';
  const summary = summarySource.replace(/\s+/g, ' ').trim().slice(0, 220);

  return {
    id: sanitizeId(`chat_${now}_${Math.random().toString(36).slice(2, 6)}`),
    ownerId: params.ownerId,
    workplaceId: sanitizeId(params.workplaceId),
    title,
    summary: summary || undefined,
    linkedRepo: params.linkedRepo?.trim().slice(0, 160) || undefined,
    messages: cleanMsgs,
    messageCount: cleanMsgs.length,
    createdAtMs: now,
    updatedAtMs: now,
  };
}

export function filterSavedChats(
  chats: SavedChat[],
  queryText: string,
  workplaceId?: string | null
): SavedChat[] {
  const q = queryText.trim().toLowerCase();
  return chats.filter((chat) => {
    if (workplaceId && chat.workplaceId !== workplaceId) return false;
    if (!q) return true;
    if (chat.title.toLowerCase().includes(q)) return true;
    if (chat.summary && chat.summary.toLowerCase().includes(q)) return true;
    if (chat.linkedRepo && chat.linkedRepo.toLowerCase().includes(q)) return true;
    return chat.messages.some((m) => m.text.toLowerCase().includes(q));
  });
}

export function parseRepoSlug(
  input: string
): { owner: string; repo: string; fullName: string } | null {
  const trimmed = input.trim();
  if (!trimmed) return null;

  let slug = trimmed;
  if (/^https?:\/\//i.test(trimmed)) {
    try {
      const parsed = new URL(trimmed);
      if (parsed.hostname !== 'github.com' && parsed.hostname !== 'www.github.com') {
        return null;
      }
      const segments = parsed.pathname.split('/').filter(Boolean);
      if (segments.length < 2) return null;
      slug = `${segments[0]}/${segments[1].replace(/\.git$/i, '')}`;
    } catch {
      return null;
    }
  }

  const parts = slug.replace(/^\/+|\/+$/g, '').split('/');
  if (parts.length !== 2) return null;
  const [owner, rawRepo] = parts;
  const repo = rawRepo.replace(/\.git$/i, '');
  const validSeg = /^[a-zA-Z0-9._-]+$/;
  if (!validSeg.test(owner) || !validSeg.test(repo)) return null;
  if (owner === '.' || owner === '..' || repo === '.' || repo === '..') return null;
  return { owner, repo, fullName: `${owner}/${repo}` };
}

export function buildRepoContextSource(
  ownerId: string,
  repoFullName: string,
  filePath: string,
  content: string,
  now = Date.now()
): DataSource {
  const kind = detectDataKind(filePath, content);
  const title = `${repoFullName}:${filePath}`.slice(0, 160);
  return {
    id: sanitizeId(`gh_${repoFullName}_${filePath}`),
    ownerId,
    title,
    kind,
    summary: `GitHub file ${filePath} from ${repoFullName}`,
    content: content.slice(0, 24000),
    learnedCount: 0,
    createdAtMs: now,
    updatedAtMs: now,
  };
}
