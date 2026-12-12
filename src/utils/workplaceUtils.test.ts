import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildRepoContextSource,
  createSavedChatRecord,
  createWorkplaceRecord,
  filterSavedChats,
  parseRepoSlug,
  suggestChatTitle,
} from './workplaceUtils';
import { isExpectedOriginMatch } from './oauthOrigin';
import type { AgentMessage } from '../types/agent';

test('suggestChatTitle extracts concise title from first user prompt', () => {
  const msgs: AgentMessage[] = [
    {
      id: 'm1',
      ownerId: 'u1',
      role: 'assistant',
      mode: 'auto',
      text: 'Ready.',
      createdAtMs: 1,
    },
    {
      id: 'm2',
      ownerId: 'u1',
      role: 'user',
      mode: 'auto',
      text: '  Refactor   the authentication   middleware for OAuth  ',
      createdAtMs: 2,
    },
  ];
  assert.equal(suggestChatTitle(msgs), 'Refactor the authentication middleware for OAuth');
  assert.equal(suggestChatTitle([]), 'Markov Session');
});

test('createWorkplaceRecord and createSavedChatRecord enforce clean IDs and bounds', () => {
  const wp = createWorkplaceRecord('u1', '  Core Architecture  ', 'System design & PR reviews', 'indigo', 1000);
  assert.ok(wp.id.startsWith('wp_1000_'));
  assert.equal(wp.name, 'Core Architecture');
  assert.equal(wp.accent, 'indigo');

  const chat = createSavedChatRecord({
    ownerId: 'u1',
    workplaceId: wp.id,
    messages: [
      { id: 'm1', ownerId: 'u1', role: 'user', mode: 'auto', text: 'Analyze server.ts', createdAtMs: 10 },
      { id: 'm2', ownerId: 'u1', role: 'assistant', mode: 'auto', text: 'Looks solid with trust proxy enabled.', createdAtMs: 20 },
    ],
    linkedRepo: 'octocat/Hello-World',
    now: 2000,
  });

  assert.equal(chat.workplaceId, wp.id);
  assert.equal(chat.title, 'Analyze server.ts');
  assert.equal(chat.messageCount, 2);
  assert.equal(chat.linkedRepo, 'octocat/Hello-World');
  assert.match(chat.summary || '', /trust proxy/);
});

test('filterSavedChats filters by workplace and search text', () => {
  const chats = [
    createSavedChatRecord({
      ownerId: 'u1',
      workplaceId: 'wp_a',
      title: 'Liquid Glass Shaders',
      messages: [{ id: '1', ownerId: 'u1', role: 'user', mode: 'auto', text: 'backdrop-filter tuning', createdAtMs: 1 }],
      linkedRepo: 'acme/ui',
    }),
    createSavedChatRecord({
      ownerId: 'u1',
      workplaceId: 'wp_b',
      title: 'Auth Flow Review',
      messages: [{ id: '2', ownerId: 'u1', role: 'user', mode: 'auto', text: 'GitHub OAuth state', createdAtMs: 2 }],
      linkedRepo: 'acme/api',
    }),
  ];

  assert.equal(filterSavedChats(chats, '', 'wp_a').length, 1);
  assert.equal(filterSavedChats(chats, 'oauth').length, 1);
  assert.equal(filterSavedChats(chats, 'acme/ui')[0].title, 'Liquid Glass Shaders');
});

test('parseRepoSlug validates owner/repo slugs and GitHub URLs safely', () => {
  assert.deepEqual(parseRepoSlug('facebook/react'), {
    owner: 'facebook',
    repo: 'react',
    fullName: 'facebook/react',
  });
  assert.deepEqual(parseRepoSlug('https://github.com/vercel/next.js.git'), {
    owner: 'vercel',
    repo: 'next.js',
    fullName: 'vercel/next.js',
  });
  assert.equal(parseRepoSlug('https://evil.com/facebook/react'), null);
  assert.equal(parseRepoSlug('../etc/passwd'), null);
  assert.equal(parseRepoSlug('singleword'), null);
});

test('buildRepoContextSource builds bounded DataSource for AI grounding', () => {
  const src = buildRepoContextSource('guest_local', 'acme/app', 'src/index.ts', 'export const x = 1;');
  assert.equal(src.kind, 'code');
  assert.equal(src.title, 'acme/app:src/index.ts');
  assert.match(src.id, /^gh_acme_app_src_index_ts$/);
});

test('isExpectedOriginMatch enforces exact same-origin check', () => {
  assert.equal(isExpectedOriginMatch('https://example.run.app', 'https://example.run.app'), true);
  assert.equal(isExpectedOriginMatch('https://evil.run.app', 'https://example.run.app'), false);
  assert.equal(isExpectedOriginMatch('', 'https://example.run.app'), false);
});
