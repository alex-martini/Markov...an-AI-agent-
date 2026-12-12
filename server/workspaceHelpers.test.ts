import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildRfc2822EmailRaw,
  decodeBase64UrlUtf8,
  extractBearerToken,
  extractPlainTextFromGmailPayload,
  isValidGoogleResourceId,
  resolveDriveExportMimeType,
} from './workspaceHelpers';

test('extractBearerToken extracts token safely', () => {
  assert.equal(extractBearerToken('Bearer ya29.abc-123'), 'ya29.abc-123');
  assert.equal(extractBearerToken('Basic abc'), null);
  assert.equal(extractBearerToken('Bearer   '), null);
  assert.equal(extractBearerToken(undefined), null);
});

test('isValidGoogleResourceId blocks path traversal and invalid characters', () => {
  assert.equal(isValidGoogleResourceId('1BxiMVs0XRA5nFMdKvBdBZjgmUUqptlbs74OgvE2upms'), true);
  assert.equal(isValidGoogleResourceId('../etc/passwd'), false);
  assert.equal(isValidGoogleResourceId('abc/def'), false);
  assert.equal(isValidGoogleResourceId(''), false);
});

test('buildRfc2822EmailRaw strips header CR/LF injection and encodes UTF-8 cleanly', () => {
  const raw = buildRfc2822EmailRaw({
    to: 'user@example.com\r\nBcc: evil@attacker.com',
    subject: 'Status Update\nX-Fake: bad',
    body: 'Hello from Markov!',
  });
  const decoded = decodeBase64UrlUtf8(raw);
  assert.ok(decoded.startsWith('To: user@example.com Bcc: evil@attacker.com\r\n'));
  assert.ok(decoded.includes('Subject: Status Update X-Fake: bad\r\n'));
  assert.ok(decoded.endsWith('\r\n\r\nHello from Markov!'));
});

test('extractPlainTextFromGmailPayload prefers nested text/plain parts', () => {
  const msg = extractPlainTextFromGmailPayload({
    mimeType: 'multipart/alternative',
    parts: [
      {
        mimeType: 'text/html',
        body: { data: Buffer.from('<p>HTML version</p>').toString('base64url') },
      },
      {
        mimeType: 'text/plain',
        body: { data: Buffer.from('Plain text version').toString('base64url') },
      },
    ],
  });
  assert.equal(msg, 'Plain text version');
});

test('resolveDriveExportMimeType maps Google Workspace docs to text/csv', () => {
  assert.equal(resolveDriveExportMimeType('application/vnd.google-apps.document'), 'text/plain');
  assert.equal(resolveDriveExportMimeType('application/vnd.google-apps.spreadsheet'), 'text/csv');
  assert.equal(resolveDriveExportMimeType('application/pdf'), null);
});
