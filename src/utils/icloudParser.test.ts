import test from 'node:test';
import assert from 'node:assert/strict';
import {
  formatICloudFileForContext,
  parseICloudCalendarFile,
  parseICloudContactsFile,
} from './icloudParser';

test('parseICloudCalendarFile parses folded RFC5545 events and timestamps', () => {
  const ics = [
    'BEGIN:VCALENDAR',
    'BEGIN:VEVENT',
    'SUMMARY:Apple Design Review',
    'DTSTART:20261215T093000Z',
    'DTEND:20261215T103000Z',
    'LOCATION:Studio 2\\, Cupertino',
    'DESCRIPTION:Discuss iCloud Drive ',
    ' sync architecture.',
    'END:VEVENT',
    'END:VCALENDAR',
  ].join('\r\n');

  const events = parseICloudCalendarFile(ics);
  assert.equal(events.length, 1);
  assert.equal(events[0].summary, 'Apple Design Review');
  assert.equal(events[0].start, '2026-12-15 09:30 UTC');
  assert.equal(events[0].location, 'Studio 2, Cupertino');
  assert.equal(events[0].description, 'Discuss iCloud Drive sync architecture.');
});

test('parseICloudContactsFile parses vCard entries cleanly', () => {
  const vcf = [
    'BEGIN:VCARD',
    'FN:Alex Martini',
    'EMAIL;TYPE=INTERNET:alex@icloud.com',
    'TEL:+1-555-0102',
    'ORG:Markov Studio',
    'END:VCARD',
  ].join('\n');

  const contacts = parseICloudContactsFile(vcf);
  assert.equal(contacts.length, 1);
  assert.equal(contacts[0].name, 'Alex Martini');
  assert.equal(contacts[0].email, 'alex@icloud.com');
  assert.equal(contacts[0].phone, '+1-555-0102');
  assert.equal(contacts[0].org, 'Markov Studio');
});

test('formatICloudFileForContext summarizes .ics calendars cleanly', () => {
  const ics = `BEGIN:VCALENDAR\nBEGIN:VEVENT\nSUMMARY:Playlist Sync\nDTSTART:20261220\nEND:VEVENT\nEND:VCALENDAR`;
  const formatted = formatICloudFileForContext('schedule.ics', ics);
  assert.ok(formatted.includes('iCloud Calendar Export (schedule.ics, 1 events)'));
  assert.ok(formatted.includes('Playlist Sync (2026-12-20)'));
});
