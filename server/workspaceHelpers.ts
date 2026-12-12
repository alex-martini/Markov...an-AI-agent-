export function isValidGoogleResourceId(id: string): boolean {
  return typeof id === 'string' && /^[a-zA-Z0-9._\-]{1,128}$/.test(id);
}

export function extractBearerToken(authHeader: string | undefined): string | null {
  if (!authHeader || typeof authHeader !== 'string') return null;
  if (!authHeader.startsWith('Bearer ')) return null;
  const token = authHeader.slice('Bearer '.length).trim();
  if (!token || token.length > 4096) return null;
  return token;
}

export function decodeBase64UrlUtf8(encoded: string): string {
  if (!encoded) return '';
  const normalized = encoded.replace(/-/g, '+').replace(/_/g, '/');
  const padLength = (4 - (normalized.length % 4)) % 4;
  const padded = normalized + '='.repeat(padLength);
  return Buffer.from(padded, 'base64').toString('utf8');
}

export function encodeBase64UrlUtf8(raw: string): string {
  return Buffer.from(raw, 'utf8')
    .toString('base64')
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/, '');
}

export function buildRfc2822EmailRaw(params: {
  to: string;
  subject: string;
  body: string;
}): string {
  const safeTo = params.to.replace(/[\r\n]+/g, ' ').trim().slice(0, 200);
  const safeSubject = params.subject.replace(/[\r\n]+/g, ' ').trim().slice(0, 240);
  const safeBody = params.body.slice(0, 20000);

  const lines = [
    `To: ${safeTo}`,
    `Subject: ${safeSubject}`,
    'MIME-Version: 1.0',
    'Content-Type: text/plain; charset="UTF-8"',
    '',
    safeBody,
  ];

  return encodeBase64UrlUtf8(lines.join('\r\n'));
}

export interface GmailPayloadPart {
  mimeType?: string;
  body?: { data?: string };
  parts?: GmailPayloadPart[];
}

function findPlainTextOnly(payload: GmailPayloadPart | undefined): string {
  if (!payload) return '';
  if (payload.mimeType === 'text/plain' && payload.body?.data) {
    return decodeBase64UrlUtf8(payload.body.data).trim();
  }
  if (Array.isArray(payload.parts)) {
    for (const part of payload.parts) {
      const found = findPlainTextOnly(part);
      if (found) return found;
    }
  }
  return '';
}

function findHtmlStripped(payload: GmailPayloadPart | undefined): string {
  if (!payload) return '';
  if (payload.mimeType === 'text/html' && payload.body?.data) {
    const html = decodeBase64UrlUtf8(payload.body.data);
    return html
      .replace(/<style[\s\S]*?<\/style>/gi, ' ')
      .replace(/<script[\s\S]*?<\/script>/gi, ' ')
      .replace(/<[^>]+>/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();
  }
  if (Array.isArray(payload.parts)) {
    for (const part of payload.parts) {
      const found = findHtmlStripped(part);
      if (found) return found;
    }
  }
  return '';
}

export function extractPlainTextFromGmailPayload(
  payload: GmailPayloadPart | undefined
): string {
  if (!payload) return '';
  const plain = findPlainTextOnly(payload);
  if (plain) return plain;
  const html = findHtmlStripped(payload);
  if (html) return html;
  if (payload.body?.data) {
    return decodeBase64UrlUtf8(payload.body.data).trim();
  }
  return '';
}

export function resolveDriveExportMimeType(mimeType: string): string | null {
  switch (mimeType) {
    case 'application/vnd.google-apps.document':
      return 'text/plain';
    case 'application/vnd.google-apps.spreadsheet':
      return 'text/csv';
    case 'application/vnd.google-apps.presentation':
      return 'text/plain';
    default:
      return null;
  }
}
