const LOCAL_DATE_TIME = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})(?::(\d{2})(?:\.(\d{1,3}))?)?$/;
const OFFSET_DATE_TIME = /^(.*?)(Z|[+-]\d{2}:\d{2})$/i;

export function eventField(value) {
  const text = value == null ? '' : String(value).trim();
  return text === '0' ? '' : text;
}

export function eventUrl(value, origin) {
  try {
    const text = eventField(value);
    if (!text) return '';
    const base = origin ?? (typeof window === 'undefined' ? undefined : window.location.origin);
    const url = new URL(text, base);
    return ['https:', 'http:'].includes(url.protocol) && !url.username && !url.password
      ? url.href : '';
  } catch {
    return '';
  }
}

function wallParts(value) {
  const match = LOCAL_DATE_TIME.exec(value);
  if (!match) return null;
  const parts = match.slice(1, 7).map((part) => Number(part || 0));
  parts.push(Number((match[7] || '').padEnd(3, '0')));
  const date = new Date(Date.UTC(parts[0], parts[1] - 1, parts[2], ...parts.slice(3)));
  return date.getUTCFullYear() === parts[0] && date.getUTCMonth() === parts[1] - 1
    && date.getUTCDate() === parts[2] && parts[3] < 24 && parts[4] < 60 && parts[5] < 60
    ? parts : null;
}

function partsAt(date, timeZone) {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hourCycle: 'h23',
  }).formatToParts(date);
  return [
    ...['year', 'month', 'day', 'hour', 'minute', 'second']
      .map((name) => Number(parts.find((part) => part.type === name)?.value)),
    date.getUTCMilliseconds(),
  ];
}

function asUTC(parts) {
  return Date.UTC(parts[0], parts[1] - 1, parts[2], ...parts.slice(3));
}

function normalizeEventDateTime(value) {
  const text = eventField(value);
  if (/^\d+(?:\.\d+)?$/.test(text)) {
    const serial = Number(text);
    if (serial < 1 || serial >= 2958466) return '';
    // Excel serials describe authored wall time, not an absolute UTC instant.
    const date = new Date(Math.round((serial - 25569) * 86400) * 1000);
    const iso = date.toISOString();
    return Number.isInteger(serial) ? iso.slice(0, 10) : iso.slice(0, -1);
  }
  const legacyDate = /^(\d{2})-(\d{2})-(\d{4})$/.exec(text);
  if (legacyDate) return `${legacyDate[3]}-${legacyDate[2]}-${legacyDate[1]}`;
  if (/^[A-Z][a-z]{2}, \d{2} [A-Z][a-z]{2} \d{4} \d{2}:\d{2}:\d{2} GMT$/.test(text)) {
    const date = new Date(text);
    return date.toUTCString() === text ? date.toISOString() : '';
  }
  return text;
}

export function parseEventInstant(value, zone = '') {
  const text = normalizeEventDateTime(value);
  const explicit = OFFSET_DATE_TIME.exec(text);
  const parts = wallParts(explicit ? explicit[1] : text);
  if (!parts) return null;
  if (explicit) {
    const date = new Date(text);
    return Number.isNaN(date.getTime()) ? null : date;
  }
  if (!zone) return null;
  try {
    const wall = asUTC(parts);
    const offsets = new Set([-36, -12, 0, 12, 36].map((hours) => {
      const sample = wall + hours * 3600000;
      return asUTC(partsAt(new Date(sample), zone)) - sample;
    }));
    const candidates = [...offsets].map((offset) => new Date(wall - offset))
      .filter((date) => partsAt(date, zone).every((part, index) => part === parts[index]));
    // DST gaps and repeated wall times require an explicit offset from the author.
    return candidates.length === 1 ? candidates[0] : null;
  } catch {
    return null;
  }
}

export function getEventSchedule(row) {
  const raw = normalizeEventDateTime(row.datetime);
  const dateOnly = /^\d{4}-\d{2}-\d{2}$/.test(raw);
  let zone = eventField(row.timezone);
  try {
    if (zone) new Intl.DateTimeFormat('en', { timeZone: zone }).format();
  } catch {
    zone = '';
  }
  const start = parseEventInstant(raw, zone);
  const rawEnd = eventField(row.enddatetime);
  const duration = eventField(row.durationminutes);
  let end = rawEnd ? parseEventInstant(rawEnd, zone) : null;
  if (!rawEnd && duration && Number(duration) > 0 && start) {
    end = new Date(start.getTime() + Number(duration) * 60000);
  }
  const invalidEnd = !!(rawEnd || duration)
    && (!end || Number.isNaN(end.getTime()) || !start || end <= start);
  const parts = wallParts(dateOnly ? `${raw}T00:00` : raw.replace(OFFSET_DATE_TIME, '$1'));
  let issue = '';
  if (invalidEnd) issue = 'The event end time needs confirmation.';
  else if (!start) issue = 'The event time or time zone needs confirmation.';
  return {
    start,
    end: invalidEnd ? null : end,
    zone,
    dateOnly,
    wallDate: parts ? new Date(asUTC(parts)) : null,
    calendarReady: !!start && !invalidEnd,
    issue,
  };
}

export function eventState(schedule, now = new Date()) {
  if (schedule.start) {
    if (schedule.start > now) return 'upcoming';
    if (schedule.end && schedule.end > now) return 'live';
    // Keep meeting access on the displayed day without inventing an end time.
    if (!schedule.end && schedule.start.toDateString() === now.toDateString()) return 'started';
    return 'past';
  }
  if (!schedule.wallDate) return 'unscheduled';
  const today = Date.UTC(now.getFullYear(), now.getMonth(), now.getDate());
  const day = Date.UTC(
    schedule.wallDate.getUTCFullYear(),
    schedule.wallDate.getUTCMonth(),
    schedule.wallDate.getUTCDate(),
  );
  return day >= today ? 'unconfirmed' : 'past';
}

function calendarText(value) {
  return eventField(value).replace(/\\/g, '\\\\').replace(/\r\n|\r|\n/g, '\\n')
    .replace(/;/g, '\\;').replace(/,/g, '\\,');
}

function calendarDate(date) {
  return date.toISOString().replace(/[-:]/g, '')
    .replace(/\.\d{3}Z$/, 'Z');
}

function eventPage(row, origin) {
  return eventUrl(row.eventurl, origin) || new URL('/events', origin).href;
}

function eventDescription(row, origin) {
  return [
    eventField(row.description),
    row.speaker ? `Speakers: ${eventField(row.speaker)}` : '',
    eventUrl(row.meetinglink, origin),
    eventPage(row, origin),
  ].filter(Boolean).join('\n\n');
}

export function outlookEventUrl(row, schedule, origin) {
  if (!schedule.calendarReady) return '';
  const url = new URL('https://outlook.office.com/calendar/0/deeplink/compose');
  url.search = new URLSearchParams({
    path: '/calendar/action/compose',
    rru: 'addevent',
    allday: 'false',
    subject: eventField(row.title),
    startdt: schedule.start.toISOString(),
    body: eventDescription(row, origin),
    location: eventField(row.meetingroom),
  });
  if (schedule.end) url.searchParams.set('enddt', schedule.end.toISOString());
  return url.href;
}

function foldCalendarLine(line) {
  const encoder = new TextEncoder();
  let current = '';
  let bytes = 0;
  const lines = [];
  Array.from(line).forEach((character) => {
    const size = encoder.encode(character).length;
    if (bytes + size > 75) {
      lines.push(current);
      current = ' ';
      bytes = 1;
    }
    current += character;
    bytes += size;
  });
  return [...lines, current].join('\r\n');
}

export function createEventCalendar(row, schedule, origin, now = new Date()) {
  if (!schedule.calendarReady) return '';
  const identity = eventField(row.eventid) || `${eventField(row.title)}|${eventField(row.datetime)}`;
  let hash = 0;
  Array.from(identity).forEach((character) => {
    hash = (hash * 31 + character.codePointAt(0)) % 2147483647;
  });
  const lines = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Tech Council//Events//EN',
    'CALSCALE:GREGORIAN',
    'BEGIN:VEVENT',
    `UID:${hash}@techcouncil.corp.adobe.com`,
    `DTSTAMP:${calendarDate(now)}`,
    `DTSTART:${calendarDate(schedule.start)}`,
    ...(schedule.end ? [`DTEND:${calendarDate(schedule.end)}`] : []),
    `SUMMARY:${calendarText(row.title)}`,
    `DESCRIPTION:${calendarText(eventDescription(row, origin))}`,
    `LOCATION:${calendarText(row.meetingroom)}`,
    `URL:${eventPage(row, origin)}`,
    'BEGIN:VALARM',
    'TRIGGER:-PT15M',
    'ACTION:DISPLAY',
    `DESCRIPTION:${calendarText(row.title)}`,
    'END:VALARM',
    'END:VEVENT',
    'END:VCALENDAR',
  ];
  return `${lines.map(foldCalendarLine).join('\r\n')}\r\n`;
}
