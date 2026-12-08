import { decorateIcons } from '../../scripts/aem.js';
import { fetchPlaceholders } from '../../scripts/placeholders.js';
import normalizeSheetRow from '../../utils/sheet.js';
import updatePageMetadata, { metadataDate, metadataList } from '../../utils/metadata.js';
import fetchRecordingCatalog from '../../utils/recordings-data.js';
import { normalizeTitle } from '../../utils/learning-paths.js';
import {
  eventField, eventUrl, getEventSchedule, eventState, outlookEventUrl, createEventCalendar,
} from '../../utils/event-schedule.js';
import appendSpeakerLinks from '../../utils/recording-speakers.js';

const EVENTS_SHEET_PATH = '/forms/events-form/events.json?sheet=events';
const EVENTS_SHEET_ORIGIN = 'https://main--tech-council--aemsites.aem.page';
const RECORDINGS_PATH = '/recordings';

function getEventsSheetUrl() {
  const { origin } = window.location;
  if (origin === EVENTS_SHEET_ORIGIN) {
    return `${origin}${EVENTS_SHEET_PATH}`;
  }
  return EVENTS_SHEET_PATH;
}

async function fetchEventsData() {
  const url = getEventsSheetUrl();
  try {
    const resp = await fetch(url, {
      credentials: 'include',
      headers: { Accept: 'application/json' },
    });
    if (!resp.ok) {
      if (resp.status === 403) {
        console.warn(
          '[Events] 403 Forbidden — the sheet URL is not allowed for this request.',
          url,
        );
      } else {
        console.warn('[Events] Sheet fetch failed:', resp.status, resp.statusText, url);
      }
      return [];
    }
    const json = await resp.json();
    const data = Array.isArray(json.data) ? json.data : [];
    if (data.length === 0 && (!json.data || !Array.isArray(json.data))) {
      console.warn('[Events] No data array in response:', url, Object.keys(json));
    }
    return data.map(normalizeSheetRow);
  } catch (e) {
    console.warn('[Events] Sheet fetch error:', e?.message || e, url);
    return [];
  }
}

/** A field is considered empty when it's null/undefined, blank, or the number/string 0. */
function isEmptyField(value) {
  if (value == null) return true;
  if (typeof value === 'number') return value === 0;
  const str = String(value).trim();
  return str === '' || str === '0';
}

/** Trims a field to a string, treating 0/"0"/blank as empty ('') . */
function normalizeField(value) {
  return isEmptyField(value) ? '' : String(value).trim();
}

function formatEventDate(date, timeZone) {
  if (!date) return '';
  return new Intl.DateTimeFormat(undefined, {
    weekday: 'short',
    year: 'numeric',
    month: 'short',
    day: 'numeric',
    ...(timeZone ? { timeZone } : {}),
  }).format(date);
}

function formatEventTime(date, timeZone, showZone = false) {
  if (!date) return '';
  return new Intl.DateTimeFormat(undefined, {
    hour: '2-digit',
    minute: '2-digit',
    ...(timeZone ? { timeZone } : {}),
    ...(showZone ? { timeZoneName: 'short' } : {}),
  }).format(date);
}

/** Calendar-leaf tile (month over day) shown in the card's top band. */
function buildCalendarTile(date, timeZone) {
  const tile = document.createElement('span');
  tile.className = 'events-card-cal';
  tile.setAttribute('aria-hidden', 'true');
  const options = timeZone ? { timeZone } : {};
  const month = document.createElement('span');
  month.className = 'events-card-cal-month';
  month.textContent = new Intl.DateTimeFormat(undefined, { month: 'short', ...options }).format(date);
  const day = document.createElement('span');
  day.className = 'events-card-cal-day';
  day.textContent = new Intl.DateTimeFormat(undefined, { day: 'numeric', ...options }).format(date);
  tile.append(month, day);
  return tile;
}

function filterAndSortEvents(data) {
  const maxEvents = 10;

  const parsed = data.map((row) => {
    const schedule = getEventSchedule(row);
    const room = normalizeField(row.meetingroom);
    return {
      ...row,
      meetingroom: /^(none|n\/a)$/i.test(room) ? '' : room,
      schedule,
      state: eventState(schedule),
      parsedDate: schedule.start || schedule.wallDate,
    };
  });

  const upcoming = parsed
    .filter((e) => ['upcoming', 'live', 'started', 'unconfirmed'].includes(e.state))
    .sort((a, b) => a.parsedDate - b.parsedDate);

  const past = parsed
    .filter((e) => e.state === 'past')
    .sort((a, b) => b.parsedDate - a.parsedDate);

  const result = upcoming.slice(0, maxEvents);
  if (result.length < maxEvents) {
    result.push(...past.slice(0, maxEvents - result.length));
  }
  return { events: result, hasUpcoming: upcoming.length > 0 };
}

/** Whole-day difference between `date` and today, using local-midnight boundaries. */
function daysUntil(date, dateOnly = false) {
  const today = new Date();
  const todayStart = new Date(today.getFullYear(), today.getMonth(), today.getDate());
  const dayStart = dateOnly
    ? new Date(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate())
    : new Date(date.getFullYear(), date.getMonth(), date.getDate());
  return Math.round((dayStart - todayStart) / 86400000);
}

function formatRelativeBadge(date, dateOnly = false) {
  const diff = daysUntil(date, dateOnly);
  if (diff <= 0) return 'Today';
  if (diff === 1) return 'Tomorrow';
  return `In ${diff} days`;
}

function buildNoUpcomingBanner() {
  const banner = document.createElement('div');
  banner.className = 'events-no-upcoming-banner';

  const iconWrap = document.createElement('span');
  iconWrap.className = 'events-no-upcoming-icon';
  const calIcon = document.createElement('span');
  calIcon.className = 'icon icon-calendar';
  iconWrap.append(calIcon);
  banner.append(iconWrap);

  const text = document.createElement('p');
  text.className = 'events-no-upcoming-text';
  text.append(document.createTextNode('No upcoming events right now - catch up on past sessions in '));

  const link = document.createElement('a');
  link.className = 'events-no-upcoming-link';
  link.href = RECORDINGS_PATH;
  link.textContent = 'Recordings';
  text.append(link);

  banner.append(text);
  decorateIcons(banner);
  return banner;
}

function actionLink(label, url, className = '') {
  const link = document.createElement('a');
  link.textContent = label;
  link.href = url;
  link.className = className;
  link.target = '_blank';
  link.rel = 'noopener';
  return link;
}

function buildCalendarActions(row) {
  const details = document.createElement('details');
  details.className = 'events-calendar';
  const summary = document.createElement('summary');
  summary.textContent = 'Add to calendar';
  const actions = document.createElement('div');
  actions.className = 'events-calendar-options';
  const outlook = actionLink(
    'Open in Outlook',
    outlookEventUrl(row, row.schedule, window.location.origin),
  );
  const download = document.createElement('button');
  download.type = 'button';
  download.textContent = 'Download .ics';
  const note = document.createElement('p');
  note.className = 'events-calendar-note';
  note.textContent = 'The .ics file includes a 15-minute reminder. Outlook uses your default reminders.';
  if (!row.schedule.end) {
    note.textContent += ' End time is not provided; confirm the duration before saving.';
  }
  const status = document.createElement('p');
  status.className = 'events-calendar-note';
  status.setAttribute('role', 'status');
  download.addEventListener('click', () => {
    const file = createEventCalendar(row, row.schedule, window.location.origin);
    const url = URL.createObjectURL(new Blob([file], { type: 'text/calendar;charset=utf-8' }));
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = `${eventField(row.title).replace(/[^a-z0-9]+/gi, '-').slice(0, 80) || 'event'}.ics`;
    anchor.hidden = true;
    document.body.append(anchor);
    anchor.click();
    anchor.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    status.textContent = 'Calendar file prepared. Open it in your calendar to save the event.';
  });
  details.addEventListener('keydown', (event) => {
    if (event.key !== 'Escape') return;
    event.preventDefault();
    event.stopPropagation();
    details.open = false;
    summary.focus();
  });
  actions.append(outlook, download, note, status);
  details.append(summary, actions);
  return details;
}

function appendEventActions(body, row, recordings) {
  const previous = body.querySelector('.events-card-actions');
  if (previous?.contains(document.activeElement)) {
    previous.addEventListener('focusout', () => {
      requestAnimationFrame(() => {
        if (body.isConnected) appendEventActions(body, row, recordings);
      });
    }, { once: true });
    return;
  }
  previous?.remove();
  const actions = document.createElement('div');
  actions.className = 'events-card-actions';
  if (['upcoming', 'live', 'started', 'unconfirmed'].includes(row.state)) {
    const registration = eventUrl(row.registrationlink || row.rsvplink);
    const meeting = eventUrl(row.meetinglink);
    if (registration) actions.append(actionLink('Register', registration, 'events-card-join'));
    if (meeting) actions.append(actionLink('Join meeting', meeting, 'events-card-meeting'));
    if (row.schedule.calendarReady) actions.append(buildCalendarActions(row));
    else if (!row.schedule.dateOnly) {
      const note = document.createElement('p');
      note.className = 'events-calendar-note';
      note.textContent = `${row.schedule.issue} Calendar options will be available once confirmed.`;
      actions.append(note);
    }
  }
  if (['past', 'live', 'started'].includes(row.state)) {
    const title = eventField(row.recordingtitle) || eventField(row.title);
    const recording = recordings
      .find((item) => normalizeTitle(item.title) === normalizeTitle(title));
    const watch = title
      ? `${RECORDINGS_PATH}?${new URLSearchParams({ talk: title })}` : eventUrl(row.recordinglink);
    const slides = eventUrl(eventField(row.presentationlink) || recording?.presentationlink);
    if (watch) {
      const link = document.createElement('a');
      link.href = watch;
      link.textContent = 'Watch recording';
      if (!title) {
        link.target = '_blank';
        link.rel = 'noopener';
      }
      actions.append(link);
    }
    if (slides) actions.append(actionLink('View slides', slides));
    if (!actions.children.length) {
      const browse = document.createElement('a');
      browse.href = RECORDINGS_PATH;
      browse.textContent = 'Browse recordings';
      actions.append(browse);
    }
  }
  if (actions.children.length) body.append(actions);
}

function buildEventCard(row, recordings) {
  const li = document.createElement('li');
  li.className = 'events-card';

  const isUpcoming = ['upcoming', 'live', 'started', 'unconfirmed'].includes(row.state);
  li.classList.add(isUpcoming ? 'is-upcoming' : 'is-past');

  const badge = document.createElement('span');
  badge.className = 'events-card-badge';
  const badges = {
    live: 'Live now',
    started: 'Started today',
    past: 'Past',
    unconfirmed: 'Time unconfirmed',
  };
  const badgeLabel = row.schedule.dateOnly && row.state === 'unconfirmed' ? '' : badges[row.state];
  badge.textContent = badgeLabel || formatRelativeBadge(row.parsedDate, row.schedule.dateOnly);

  // Tinted top band — gives the card visual weight comparable to the photo
  // band on community cards. Decorative: the full date is repeated below.
  const head = document.createElement('div');
  head.className = 'events-card-head';
  const displayZone = row.schedule.start ? undefined : 'UTC';
  if (row.parsedDate) head.append(buildCalendarTile(row.parsedDate, displayZone));
  head.append(badge);
  li.prepend(head);

  const body = document.createElement('div');
  body.className = 'events-card-body';

  const title = document.createElement('h3');
  title.className = 'events-card-title';
  title.textContent = normalizeField(row.title);
  title.title = title.textContent;
  body.append(title);

  const speakerName = normalizeField(row.speaker);
  if (speakerName) {
    const speaker = document.createElement('p');
    speaker.className = 'events-card-speaker';
    speaker.append(document.createTextNode('By '));
    appendSpeakerLinks(speaker, row);
    body.append(speaker);
  }

  const dateStr = formatEventDate(row.parsedDate, displayZone);
  let timeStr = row.schedule.dateOnly ? ''
    : formatEventTime(row.parsedDate, displayZone, !!row.schedule.start);
  if (row.schedule.end) {
    const endDay = formatEventDate(row.schedule.end);
    const endTime = formatEventTime(row.schedule.end, undefined, true);
    timeStr = endDay === dateStr
      ? `${formatEventTime(row.parsedDate)} - ${endTime}`
      : `${timeStr} - ${endDay}, ${endTime}`;
  }
  if (dateStr) {
    const dateEl = document.createElement('p');
    dateEl.className = 'events-card-date';
    const calIcon = document.createElement('span');
    calIcon.className = 'icon icon-calendar';
    calIcon.setAttribute('aria-hidden', 'true');
    dateEl.append(calIcon);
    dateEl.append(document.createTextNode(timeStr ? `${dateStr}, ${timeStr}` : dateStr));
    body.append(dateEl);
    const timeNote = document.createElement('p');
    timeNote.className = 'events-card-time-note';
    const viewerZone = Intl.DateTimeFormat().resolvedOptions().timeZone;
    if (row.schedule.start) timeNote.textContent = `Your time zone: ${viewerZone}`;
    else if (!row.schedule.dateOnly) {
      timeNote.textContent = row.schedule.zone ? 'Event time needs confirmation' : 'Time zone not provided';
    }
    if (timeNote.textContent) body.append(timeNote);
    if (row.state === 'started') {
      timeNote.textContent += '. End time not provided.';
    }
    if (row.schedule.start && row.schedule.zone && row.schedule.zone !== viewerZone) {
      const originalTime = document.createElement('p');
      originalTime.className = 'events-card-time-note';
      originalTime.textContent = `Event time: ${formatEventDate(row.schedule.start, row.schedule.zone)}, ${formatEventTime(row.schedule.start, row.schedule.zone, true)}`;
      body.append(originalTime);
    }
  }

  const room = normalizeField(row.meetingroom);
  if (room) {
    const locationEl = document.createElement('p');
    locationEl.className = 'events-card-location';
    const locIcon = document.createElement('span');
    locIcon.className = 'icon icon-location';
    locIcon.setAttribute('aria-hidden', 'true');
    locationEl.append(locIcon);
    locationEl.append(document.createTextNode(room));
    locationEl.title = room;
    body.append(locationEl);
  }

  const tagRaw = normalizeField(row.tag);
  if (tagRaw) {
    const tagEl = document.createElement('p');
    tagEl.className = 'events-card-tag';
    tagEl.textContent = tagRaw;
    body.append(tagEl);
  }

  appendEventActions(body, row, recordings);

  li.append(body);
  decorateIcons(li);
  return li;
}

function createCarouselControls(placeholders) {
  const navButtons = document.createElement('div');
  navButtons.className = 'events-carousel-nav';
  navButtons.innerHTML = `
    <button type="button" class="events-nav-prev" aria-label="${placeholders.previousSlide || 'Previous Slide'}"></button>
    <button type="button" class="events-nav-next" aria-label="${placeholders.nextSlide || 'Next Slide'}"></button>
  `;
  return navButtons;
}

function updateCarouselState(block, slides, index) {
  slides.forEach((slide, i) => {
    slide.inert = i !== index;
    slide.setAttribute('aria-hidden', String(i !== index));
  });
  block.classList.toggle('at-start', index === 0);
  block.classList.toggle('at-end', index === slides.length - 1);
  block.dataset.currentSlide = index;
  const status = block.querySelector('.events-carousel-status');
  if (status) status.textContent = `Slide ${index + 1} of ${slides.length}`;
}

function updateCarousel(block, slideIndex) {
  const container = block.querySelector('.events-carousel-container');
  const slides = block.querySelectorAll('.events-carousel-slide');
  if (!container || slides.length === 0) return;

  const maxIndex = slides.length - 1;
  let idx = slideIndex;
  if (idx < 0) idx = maxIndex;
  else if (idx > maxIndex) idx = 0;

  container.scrollTo({
    left: slides[idx].offsetLeft,
    behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth',
  });
  updateCarouselState(block, slides, idx);
}

function bindCarouselEvents(block) {
  const prevBtn = block.querySelector('.events-nav-prev');
  const nextBtn = block.querySelector('.events-nav-next');

  if (prevBtn) {
    prevBtn.addEventListener('click', () => {
      updateCarousel(block, parseInt(block.dataset.currentSlide || '0', 10) - 1);
    });
  }
  if (nextBtn) {
    nextBtn.addEventListener('click', () => {
      updateCarousel(block, parseInt(block.dataset.currentSlide || '0', 10) + 1);
    });
  }

  block.addEventListener('keydown', (e) => {
    if (e.key === 'ArrowLeft') { e.preventDefault(); prevBtn?.click(); } else if (e.key === 'ArrowRight') { e.preventDefault(); nextBtn?.click(); }
  });

  const container = block.querySelector('.events-carousel-container');
  if (container) {
    let scrollTimeout;
    container.addEventListener('scroll', () => {
      clearTimeout(scrollTimeout);
      scrollTimeout = setTimeout(() => {
        const slides = block.querySelectorAll('.events-carousel-slide');
        const { scrollLeft } = container;
        let closestIndex = 0;
        let closestDistance = Infinity;
        slides.forEach((slide, i) => {
          const distance = Math.abs(slide.offsetLeft - scrollLeft);
          if (distance < closestDistance) {
            closestDistance = distance;
            closestIndex = i;
          }
        });
        updateCarouselState(block, slides, closestIndex);
      }, 100);
    });
  }
}

export default async function decorate(block) {
  const [placeholders, data] = await Promise.all([
    fetchPlaceholders(),
    fetchEventsData(),
  ]);

  const { events, hasUpcoming } = filterAndSortEvents(data);

  if (events.length === 0) {
    block.textContent = '';
    const empty = document.createElement('p');
    empty.className = 'events-empty';
    empty.textContent = 'No events available at this time.';
    block.append(empty);
    return;
  }

  const cards = events.map((row) => buildEventCard(row, []));

  const cardsPerSlide = 3;
  const slides = [];
  for (let i = 0; i < cards.length; i += cardsPerSlide) {
    slides.push(cards.slice(i, i + cardsPerSlide));
  }

  const carouselWrapper = document.createElement('div');
  carouselWrapper.className = 'events-carousel-wrapper';

  const slidesContainer = document.createElement('div');
  slidesContainer.className = 'events-carousel-slides-container';

  const carouselContainer = document.createElement('div');
  carouselContainer.className = 'events-carousel-container';

  slides.forEach((slideCards, slideIdx) => {
    const slide = document.createElement('div');
    slide.className = 'events-carousel-slide';
    slide.dataset.slideIndex = slideIdx;
    const slideContent = document.createElement('ul');
    slideContent.className = 'events-carousel-slide-content';
    slideContent.setAttribute('role', 'list');
    slideCards.forEach((card) => slideContent.appendChild(card));
    slide.appendChild(slideContent);
    carouselContainer.appendChild(slide);
  });

  slidesContainer.appendChild(carouselContainer);

  if (slides.length > 1) {
    slidesContainer.appendChild(createCarouselControls(placeholders));
  }

  carouselWrapper.appendChild(slidesContainer);

  block.textContent = '';
  if (!hasUpcoming) {
    block.appendChild(buildNoUpcomingBanner());
  }
  block.appendChild(carouselWrapper);
  block.dataset.currentSlide = '0';
  block.classList.add('at-start');

  if (window.location.pathname === '/events') {
    updatePageMetadata({
      contentType: 'event',
      pageType: 'CollectionPage',
      speakers: metadataList(events.flatMap((row) => metadataList(normalizeField(row.speaker)))),
      tags: metadataList(events.flatMap((row) => metadataList(normalizeField(row.tag)))),
      entity: {
        '@type': 'ItemList',
        itemListElement: events.map((row, index) => {
          const event = { '@type': 'Event', name: normalizeField(row.title) };
          const date = row.schedule.start?.toISOString() || metadataDate(row.datetime);
          if (date) event.startDate = date;
          if (row.schedule.end) event.endDate = row.schedule.end.toISOString();
          const room = normalizeField(row.meetingroom);
          if (room) event.location = { '@type': 'Place', name: room };
          const speakers = metadataList(normalizeField(row.speaker));
          if (speakers.length) event.performer = speakers.map((name) => ({ '@type': 'Person', name }));
          const tags = metadataList(normalizeField(row.tag));
          if (tags.length) event.keywords = tags;
          return { '@type': 'ListItem', position: index + 1, item: event };
        }),
      },
    });
  }

  if (slides.length > 1) {
    const status = document.createElement('p');
    status.className = 'events-carousel-status visually-hidden';
    status.setAttribute('role', 'status');
    carouselWrapper.append(status);
    bindCarouselEvents(block);
    updateCarousel(block, 0);
  }

  // Discover slides without delaying recording links or replacing a focused action.
  if (events.some((row) => ['past', 'live', 'started'].includes(row.state))) {
    fetchRecordingCatalog().then((recordings) => {
      if (!block.contains(cards[0])) return;
      events.forEach((row, index) => {
        if (['past', 'live', 'started'].includes(row.state)) {
          appendEventActions(cards[index].querySelector('.events-card-body'), row, recordings);
        }
      });
    }).catch(() => {
      // Title-based recording links and authored resources remain usable.
    });
  }
}
