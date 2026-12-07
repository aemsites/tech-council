import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  parseEventInstant, getEventSchedule, eventState, eventUrl, createEventCalendar, outlookEventUrl,
} from '../utils/event-schedule.js';

const origin = 'https://techcouncil.corp.adobe.com';

test('sheet serial dates and GMT timestamps retain dated events without inventing time zones', () => {
  const serial = getEventSchedule({ datetime: '46168.4791666667' });
  assert.equal(serial.wallDate.toISOString(), '2026-05-26T11:30:00.000Z');
  assert.equal(serial.start, null);
  assert.equal(serial.calendarReady, false);
  assert.equal(parseEventInstant(46168.4791666667, 'Asia/Kolkata').toISOString(), '2026-05-26T06:00:00.000Z');
  [
    'Tue, 01 Dec 2026 00:00:00 GMT',
    'Tue, 09 Sep 2025 00:00:00 GMT',
    'Tue, 01 Apr 2025 00:00:00 GMT',
  ].forEach((datetime) => {
    const schedule = getEventSchedule({ datetime });
    assert.equal(schedule.start.toUTCString(), datetime);
    assert.equal(schedule.calendarReady, true);
  });
  [46056, '46056', '2026-02-03', '03-02-2026'].forEach((datetime) => {
    const schedule = getEventSchedule({ datetime, timezone: 'Asia/Kolkata' });
    assert.equal(schedule.wallDate.toISOString(), '2026-02-03T00:00:00.000Z');
    assert.equal(schedule.dateOnly, true);
    assert.equal(schedule.start, null);
    assert.equal(schedule.calendarReady, false);
  });
  [undefined, null, '', ' ', 0, '0', '0.0', 'invalid', '31-02-2026',
    'Tue, 31 Feb 2026 00:00:00 GMT', '9999999999999999'].forEach((datetime) => {
    assert.equal(eventState(getEventSchedule({ datetime })), 'unscheduled', String(datetime));
  });
});

test('explicit offsets and IANA schedules resolve to absolute instants, not the viewer zone', () => {
  assert.equal(parseEventInstant('2026-12-03T11:30+05:30').toISOString(), '2026-12-03T06:00:00.000Z');
  assert.equal(parseEventInstant('2026-12-03T11:30:00.125Z').toISOString(), '2026-12-03T11:30:00.125Z');
  assert.equal(parseEventInstant('2026-12-03T11:30', 'Asia/Kolkata').toISOString(), '2026-12-03T06:00:00.000Z');
  assert.equal(parseEventInstant('2026-07-03T11:30', 'America/New_York').toISOString(), '2026-07-03T15:30:00.000Z');
  assert.equal(parseEventInstant('2026-12-03T11:30', 'America/New_York').toISOString(), '2026-12-03T16:30:00.000Z');
});

test('missing zones, invalid dates, DST gaps and repeated wall times require author confirmation', () => {
  [
    ['2026-12-03T11:30', ''],
    ['2026-12-03T11:30', 'Not/A_Timezone'],
    ['2026-02-30T11:30', 'UTC'],
    ['2026-12-03T24:30', 'UTC'],
    ['2026-12-03T11:60', 'UTC'],
    ['2026-12-03T11:30+25:00', ''],
    ['2026-03-08T02:30', 'America/New_York'],
    ['2026-11-01T01:30', 'America/New_York'],
  ].forEach(([value, zone]) => assert.equal(parseEventInstant(value, zone), null, `${value} ${zone}`));
  assert.equal(parseEventInstant('2026-11-01T01:30-04:00').toISOString(), '2026-11-01T05:30:00.000Z');
  const legacy = getEventSchedule({ datetime: '2026-12-03T11:30' });
  assert.equal(legacy.start, null);
  assert.equal(legacy.wallDate.toISOString(), '2026-12-03T11:30:00.000Z');
  assert.equal(legacy.calendarReady, false);
  const explicit = getEventSchedule({ datetime: '2026-12-03T11:30Z', timezone: 'Invalid/Zone' });
  assert.equal(explicit.calendarReady, true);
  assert.equal(explicit.zone, '');
});

test('authored ends and durations are validated; unknown duration is never invented', () => {
  const row = { datetime: '2026-12-03T11:30', timezone: 'Asia/Kolkata' };
  assert.equal(getEventSchedule({ ...row, durationminutes: '45' }).end.toISOString(), '2026-12-03T06:45:00.000Z');
  assert.equal(getEventSchedule({ ...row, enddatetime: '2026-12-03T13:00' }).end.toISOString(), '2026-12-03T07:30:00.000Z');
  const unknown = getEventSchedule(row);
  assert.equal(unknown.calendarReady, true);
  assert.equal(unknown.end, null);
  assert.equal(unknown.issue, '');
  ['-20', 'not a duration', 'Infinity'].forEach((durationminutes) => {
    assert.equal(getEventSchedule({ ...row, durationminutes }).calendarReady, false);
  });
  ['2026-12-03T11:00', '2026-12-03T11:30', 'invalid'].forEach((enddatetime) => {
    assert.equal(getEventSchedule({ ...row, enddatetime }).calendarReady, false);
  });
});

test('event status honors known ends and retains meeting access when the end is unknown', () => {
  const now = new Date(2026, 11, 3, 12);
  const start = new Date(2026, 11, 3, 11);
  const schedule = { start, end: new Date(2026, 11, 3, 13) };
  assert.equal(eventState(schedule, now), 'live');
  assert.equal(eventState({ start: new Date(2026, 11, 3, 14) }, now), 'upcoming');
  assert.equal(eventState({ ...schedule, end: null }, now), 'started');
  assert.equal(eventState({ start: new Date(2026, 11, 2, 11) }, now), 'past');
  assert.equal(eventState(getEventSchedule({ datetime: '2026-12-04T11:30' }), now), 'unconfirmed');
  assert.equal(eventState(getEventSchedule({ datetime: '2026-12-02T11:30' }), now), 'past');
  assert.equal(eventState(getEventSchedule({ datetime: 'invalid' }), now), 'unscheduled');
});

test('calendar export has UTC times, stable identity, escaped content, UTF-8 folding and a reminder', () => {
  const row = {
    title: `Agents, evaluation; ${'界'.repeat(40)}\r\nBEGIN:ATTACK`,
    datetime: '2026-12-03T11:30+05:30',
    durationminutes: '45',
    meetingroom: 'Room A;B, C',
    meetinglink: 'https://example.com/join?a=1&b=2',
    eventurl: '/events?topics=AI,MCP',
    description: 'First line\nSecond line',
  };
  const schedule = getEventSchedule(row);
  const text = createEventCalendar(row, schedule, origin, new Date('2026-12-01T00:00Z'));
  const unfolded = text.replace(/\r\n /g, '');
  assert(text.endsWith('END:VCALENDAR\r\n'));
  assert(text.includes('DTSTART:20261203T060000Z\r\n'));
  assert(text.includes('DTEND:20261203T064500Z\r\n'));
  assert(text.includes('DTSTAMP:20261201T000000Z\r\n'));
  assert(text.includes('TRIGGER:-PT15M\r\n'));
  assert(unfolded.includes('SUMMARY:Agents\\, evaluation\\; '));
  assert(unfolded.includes('\\nBEGIN:ATTACK'));
  assert(!text.includes('\r\nBEGIN:ATTACK'));
  assert(unfolded.includes('LOCATION:Room A\\;B\\, C'));
  assert(unfolded.includes(`URL:${origin}/events?topics=AI,MCP\r\n`));
  text.split('\r\n').forEach((line) => assert(Buffer.byteLength(line, 'utf8') <= 75));
  const next = createEventCalendar(row, schedule, origin);
  assert.equal(next.match(/UID:.+/)[0], text.match(/UID:.+/)[0]);
  const noEnd = createEventCalendar({ ...row, durationminutes: '' }, getEventSchedule({
    ...row, durationminutes: '',
  }), origin);
  assert(!noEnd.includes('DTEND:'));
  assert.equal(createEventCalendar(row, { calendarReady: false }, origin), '');
});

test('calendar URLs encode event facts and reject unsafe authored links', () => {
  const row = {
    title: 'Tools & MCP = useful?',
    datetime: '2026-12-03T11:30Z',
    durationminutes: 30,
    meetingroom: 'Room & online',
    meetinglink: 'javascript:alert(1)',
  };
  const url = new URL(outlookEventUrl(row, getEventSchedule(row), origin));
  assert.equal(url.origin, 'https://outlook.office.com');
  assert.equal(url.pathname, '/calendar/0/deeplink/compose');
  assert.equal(url.searchParams.get('path'), '/calendar/action/compose');
  assert.equal(url.searchParams.get('subject'), row.title);
  assert.equal(url.searchParams.get('startdt'), '2026-12-03T11:30:00.000Z');
  assert.equal(url.searchParams.get('enddt'), '2026-12-03T12:00:00.000Z');
  assert(!url.searchParams.get('body').includes('javascript:'));
  assert.equal(eventUrl('/events', origin), `${origin}/events`);
  ['javascript:alert(1)', 'data:text/html,test', 'https://name:password@example.com', 0]
    .forEach((value) => assert.equal(eventUrl(value, origin), ''));
});
