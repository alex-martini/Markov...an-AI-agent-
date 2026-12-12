import test from 'node:test';
import assert from 'node:assert/strict';
import {
  getActiveWordIndex,
  getExtensionForLanguage,
  normalizeAspectRatio,
  parseImageDataUrl,
  parseMessageSegments,
  prepareTextForSpeech,
  resolveVoiceConfig,
  tokenizeSpeechWords,
} from './messageFormatting';

test('parseMessageSegments separates prose and fenced code blocks cleanly', () => {
  const sample = [
    'Here is a helper:',
    '```tsx',
    'export const Hello = () => <p>Hi</p>;',
    '```',
    'And an HTML preview:',
    '```html',
    '<div>Demo</div>',
    '```',
  ].join('\n');

  const segments = parseMessageSegments(sample);
  assert.equal(segments.length, 4);
  assert.equal(segments[0].type, 'text');
  assert.equal(segments[1].type, 'code');
  if (segments[1].type === 'code') {
    assert.equal(segments[1].language, 'tsx');
    assert.equal(segments[1].previewable, false);
    assert.equal(segments[1].lineCount, 1);
  }
  if (segments[3].type === 'code') {
    assert.equal(segments[3].language, 'html');
    assert.equal(segments[3].previewable, true);
  }
});

test('prepareTextForSpeech strips markdown noise and summarizes code blocks', () => {
  const raw = '## Summary\nUse **Markov** `run()`:\n```ts\nconst x = 1;\n```\nDone!';
  const clean = prepareTextForSpeech(raw);
  assert.ok(!clean.includes('##'));
  assert.ok(!clean.includes('**'));
  assert.ok(clean.includes('Included ts code snippet.'));
  assert.ok(clean.includes('Done!'));
});

test('tokenizeSpeechWords and getActiveWordIndex track speak-along progress', () => {
  const words = tokenizeSpeechWords('Hello from Markov workspace');
  assert.equal(words.length, 4);
  assert.equal(getActiveWordIndex(words.length, 0), 0);
  assert.equal(getActiveWordIndex(words.length, 0.5), 2);
  assert.equal(getActiveWordIndex(words.length, 1.0), 3);
  assert.equal(getActiveWordIndex(0, 0.5), -1);
});

test('parseImageDataUrl validates allowed image MIME types and rejects others', () => {
  const valid = parseImageDataUrl('data:image/png;base64,iVBORw0KGgo=');
  assert.deepEqual(valid, { mimeType: 'image/png', base64: 'iVBORw0KGgo=' });

  const jpgAlias = parseImageDataUrl('data:image/jpg;base64,AAAA');
  assert.deepEqual(jpgAlias, { mimeType: 'image/jpeg', base64: 'AAAA' });

  const invalid = parseImageDataUrl('data:text/html;base64,PHNjcmlwdD4=');
  assert.equal(invalid, null);
});

test('resolveVoiceConfig maps female and male genders to distinct Gemini voices', () => {
  const f = resolveVoiceConfig('female');
  const m = resolveVoiceConfig('male');
  assert.equal(f.voiceName, 'Kore');
  assert.equal(m.voiceName, 'Fenrir');
  assert.notEqual(f.voiceName, m.voiceName);
});

test('normalizeAspectRatio and getExtensionForLanguage handle valid and fallback inputs', () => {
  assert.equal(normalizeAspectRatio('16:9'), '16:9');
  assert.equal(normalizeAspectRatio('invalid'), '1:1');
  assert.equal(getExtensionForLanguage('python'), 'py');
  assert.equal(getExtensionForLanguage('unknown'), 'txt');
});
