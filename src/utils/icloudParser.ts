export interface ParsedICalEvent {
  summary: string;
  start: string;
  end?: string;
  location?: string;
  description?: string;
}

export interface ParsedVCardContact {
  name: string;
  email?: string;
  phone?: string;
  org?: string;
}

function unfoldLines(raw: string): string[] {
  // RFC 5545 / RFC 6350 folded lines: CRLF + single space or tab
  const normalized = raw.replace(/\r\n[ \t]/g, '').replace(/\n[ \t]/g, '');
  return normalized.split(/\r?\n/).map((line) => line.trim()).filter(Boolean);
}

function unescapeText(value: string): string {
  return value
    .replace(/\\n/gi, '\n')
    .replace(/\\,/g, ',')
    .replace(/\\;/g, ';')
    .replace(/\\\\/g, '\\')
    .trim();
}

export function formatICalTimestamp(raw: string): string {
  const cleaned = raw.trim();
  const match = cleaned.match(/^(\d{4})(\d{2})(\d{2})(?:T(\d{2})(\d{2})(\d{2})(Z)?)?$/);
  if (!match) return cleaned;
  const [, y, m, d, hh, mm, _ss, utc] = match;
  if (!hh || !mm) return `${y}-${m}-${d}`;
  return `${y}-${m}-${d} ${hh}:${mm}${utc ? ' UTC' : ''}`;
}

export function parseICloudCalendarFile(content: string): ParsedICalEvent[] {
  const lines = unfoldLines(content);
  const events: ParsedICalEvent[] = [];
  let current: ParsedICalEvent | null = null;

  for (const line of lines) {
    if (line === 'BEGIN:VEVENT') {
      current = { summary: 'Untitled Event', start: '' };
      continue;
    }
    if (line === 'END:VEVENT') {
      if (current && (current.summary || current.start)) {
        events.push(current);
      }
      current = null;
      continue;
    }
    if (!current) continue;

    const colonIdx = line.indexOf(':');
    if (colonIdx === -1) continue;
    const keyPart = line.slice(0, colonIdx).toUpperCase();
    const keyName = keyPart.split(';')[0];
    const value = unescapeText(line.slice(colonIdx + 1));

    if (keyName === 'SUMMARY' && value) current.summary = value;
    else if (keyName === 'DTSTART' && value) current.start = formatICalTimestamp(value);
    else if (keyName === 'DTEND' && value) current.end = formatICalTimestamp(value);
    else if (keyName === 'LOCATION' && value) current.location = value;
    else if (keyName === 'DESCRIPTION' && value) current.description = value;
  }

  return events;
}

export function parseICloudContactsFile(content: string): ParsedVCardContact[] {
  const lines = unfoldLines(content);
  const contacts: ParsedVCardContact[] = [];
  let current: ParsedVCardContact | null = null;

  for (const line of lines) {
    if (line.toUpperCase() === 'BEGIN:VCARD') {
      current = { name: '' };
      continue;
    }
    if (line.toUpperCase() === 'END:VCARD') {
      if (current && (current.name || current.email || current.phone)) {
        contacts.push({
          ...current,
          name: current.name || current.email || 'Contact',
        });
      }
      current = null;
      continue;
    }
    if (!current) continue;

    const colonIdx = line.indexOf(':');
    if (colonIdx === -1) continue;
    const keyName = line.slice(0, colonIdx).toUpperCase().split(';')[0];
    const value = unescapeText(line.slice(colonIdx + 1));

    if (keyName === 'FN' && value) current.name = value;
    else if (keyName === 'N' && !current.name && value) {
      const parts = value.split(';').filter(Boolean);
      current.name = parts.reverse().join(' ').trim();
    } else if (keyName === 'EMAIL' && !current.email && value) current.email = value;
    else if (keyName === 'TEL' && !current.phone && value) current.phone = value;
    else if (keyName === 'ORG' && value) current.org = value.replace(/;/g, ' · ');
  }

  return contacts;
}

export function formatICloudFileForContext(fileName: string, rawContent: string): string {
  const lower = fileName.toLowerCase();
  if (lower.endsWith('.ics')) {
    const events = parseICloudCalendarFile(rawContent);
    if (events.length > 0) {
      const lines = events.slice(0, 60).map((ev, idx) => {
        const meta = [ev.start, ev.end ? `-> ${ev.end}` : '', ev.location ? `@ ${ev.location}` : '']
          .filter(Boolean)
          .join(' ');
        const desc = ev.description ? `\n  Notes: ${ev.description.slice(0, 300)}` : '';
        return `${idx + 1}. ${ev.summary}${meta ? ` (${meta})` : ''}${desc}`;
      });
      return `iCloud Calendar Export (${fileName}, ${events.length} events):\n${lines.join('\n')}`;
    }
  }

  if (lower.endsWith('.vcf')) {
    const contacts = parseICloudContactsFile(rawContent);
    if (contacts.length > 0) {
      const lines = contacts.slice(0, 80).map((c, idx) => {
        const details = [c.email, c.phone, c.org].filter(Boolean).join(' · ');
        return `${idx + 1}. ${c.name}${details ? ` (${details})` : ''}`;
      });
      return `iCloud Contacts Export (${fileName}, ${contacts.length} contacts):\n${lines.join('\n')}`;
    }
  }

  return rawContent.slice(0, 18000);
}
