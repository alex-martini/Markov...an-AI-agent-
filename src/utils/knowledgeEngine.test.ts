import test from 'node:test';
import assert from 'node:assert/strict';
import {
  advanceWorkflowStep,
  detectDataKind,
  extractLocalPatterns,
  rankRelevantKnowledge,
  sanitizeId,
} from './knowledgeEngine';
import type { DataSource, LearnedMemory, WorkflowStep } from '../types/agent';

test('sanitizeId strips disallowed Firestore ID characters', () => {
  assert.equal(sanitizeId('my source/123!'), 'my_source_123_');
  assert.ok(sanitizeId('').startsWith('id_'));
});

test('detectDataKind identifies csv, json, code, markdown, and notes', () => {
  assert.equal(detectDataKind('metrics.csv', 'a,b\n1,2'), 'csv');
  assert.equal(detectDataKind('notes.txt', '{"a": 1}'), 'json');
  assert.equal(detectDataKind('helper.ts', 'export function run() {}'), 'code');
  assert.equal(detectDataKind('guide.md', '# Principles'), 'markdown');
  assert.equal(detectDataKind('journal.txt', 'Observe soil moisture daily.'), 'note');
});

test('extractLocalPatterns derives structural schema and preference insights', () => {
  const csvInsights = extractLocalPatterns({
    title: 'Watershed Log',
    kind: 'csv',
    content: 'Zone,Moisture,SolarKW\nNorth,42,6.4\nSouth,38,5.9',
  });
  assert.equal(csvInsights[0].category, 'schema');
  assert.match(csvInsights[0].fact, /3 tabular columns/);

  const prefInsights = extractLocalPatterns({
    title: 'Engineering Conventions',
    kind: 'note',
    content: '- Always prefer pure TypeScript modules over side-effect heavy classes.\n- Keep mobile touch targets >= 44px.',
  });
  assert.equal(prefInsights.length, 2);
  assert.equal(prefInsights[0].category, 'preference');
});

test('rankRelevantKnowledge prioritizes sources and memories matching query terms', () => {
  const sources: DataSource[] = [
    {
      id: 's1',
      ownerId: 'u1',
      title: 'Garden Budget',
      kind: 'csv',
      content: 'Item,Cost\nSeeds,20',
      learnedCount: 1,
      createdAtMs: 1,
      updatedAtMs: 1,
    },
    {
      id: 's2',
      ownerId: 'u1',
      title: 'Phyllotaxis Python Script',
      kind: 'code',
      content: 'def golden_angle(): return 137.5',
      learnedCount: 1,
      createdAtMs: 2,
      updatedAtMs: 2,
    },
  ];
  const memories: LearnedMemory[] = [
    {
      id: 'm1',
      ownerId: 'u1',
      sourceId: 's1',
      category: 'formula',
      fact: 'Sum quarterly seed expenses.',
      confidence: 0.9,
      createdAtMs: 1,
      updatedAtMs: 1,
    },
    {
      id: 'm2',
      ownerId: 'u1',
      sourceId: 's2',
      category: 'pattern',
      fact: 'Use golden angle 137.5 degrees for spiral botanical layouts.',
      confidence: 0.95,
      createdAtMs: 2,
      updatedAtMs: 2,
    },
  ];

  const ranked = rankRelevantKnowledge('animate spiral golden angle', sources, memories, 1, 1);
  assert.equal(ranked.sources[0].id, 's2');
  assert.equal(ranked.memories[0].id, 'm2');
});

test('advanceWorkflowStep transitions step state cleanly', () => {
  const steps: WorkflowStep[] = [
    {
      id: 'step_1',
      title: 'Ingest CSV',
      description: 'Read rows',
      operation: 'ingest',
      status: 'ready',
      requiresApproval: false,
    },
  ];
  const completed = advanceWorkflowStep(steps, 'step_1', 'complete');
  assert.equal(completed[0].status, 'completed');
  assert.ok(completed[0].outputPreview);
  const reset = advanceWorkflowStep(completed, 'step_1', 'reset');
  assert.equal(reset[0].status, 'ready');
});
