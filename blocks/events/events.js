import { decorateIcons } from '../../scripts/aem.js';
import { fetchPlaceholders } from '../../scripts/placeholders.js';
import normalizeSheetRow from '../../utils/sheet.js';
import updatePageMetadata, { metadataDate, metadataList } from '../../utils/metadata.js';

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

function parseEventDate(value) {
  if (isEmptyField(value)) return null;
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? null : date;
}

function isSafeUrl(url) {
  if (!url || typeof url !== 'string') return false;
  const t = url.trim();
  if (t === '') return false;
  try {
    const u = new URL(t, window.location.origin);
    return u.protocol === 'http:' || u.protocol === 'https:';
  } catch {
    return false;
  }
}

function formatEventDate(date) {
  if (!date) return '';
  return new Intl.DateTimeFormat(undefined, {
    weekday: 'short',
    year: 'numeric',
    month: 'short',
    day: 'numeric',
  }).format(date);
}

function formatEventTime(date) {
  if (!date) return '';
  return new Intl.DateTimeFormat(undefined, {
    hour: '2-digit',
    minute: '2-digit',
  }).format(date);
}

/** Calendar-leaf tile (month over day) shown in the card's top band. */
function buildCalendarTile(date) {
  const tile = document.createElement('span');
  tile.className = 'events-card-cal';
  const month = document.createElement('span');
  month.className = 'events-card-cal-month';
  month.textContent = new Intl.DateTimeFormat(undefined, { month: 'short' }).format(date);
  const day = document.createElement('span');
  day.className = 'events-card-cal-day';
  day.textContent = new Intl.DateTimeFormat(undefined, { day: 'numeric' }).format(date);
  tile.append(month, day);
  return tile;
}

function filterAndSortEvents(data) {
  const now = new Date();
  const maxEvents = 10;

  const parsed = data.map((row) => ({
    ...row,
    parsedDate: parseEventDate(row.datetime),
  }));

  const upcoming = parsed
    .filter((e) => e.parsedDate && e.parsedDate >= now)
    .sort((a, b) => a.parsedDate - b.parsedDate);

  const past = parsed
    .filter((e) => e.parsedDate && e.parsedDate < now)
    .sort((a, b) => b.parsedDate - a.parsedDate);

  const noDates = parsed.filter((e) => !e.parsedDate);

  const result = upcoming.slice(0, maxEvents);
  if (result.length < maxEvents) {
    result.push(...past.slice(0, maxEvents - result.length));
  }
  if (result.length < maxEvents) {
    result.push(...noDates.slice(0, maxEvents - result.length));
  }
  return { events: result, hasUpcoming: upcoming.length > 0 };
}

/** Whole-day difference between `date` and today, using local-midnight boundaries. */
function daysUntil(date) {
  const today = new Date();
  const todayStart = new Date(today.getFullYear(), today.getMonth(), today.getDate());
  const dayStart = new Date(date.getFullYear(), date.getMonth(), date.getDate());
  return Math.round((dayStart - todayStart) / 86400000);
}

function formatRelativeBadge(date) {
  const diff = daysUntil(date);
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

function buildEventCard(row) {
  const li = document.createElement('li');
  li.className = 'events-card';

  const isUpcoming = row.parsedDate && row.parsedDate >= new Date();
  li.classList.add(isUpcoming ? 'is-upcoming' : 'is-past');

  const badge = document.createElement('span');
  badge.className = 'events-card-badge';
  badge.textContent = isUpcoming ? formatRelativeBadge(row.parsedDate) : 'Past';
  badge.setAttribute('aria-hidden', 'true');

  // Tinted top band — gives the card visual weight comparable to the photo
  // band on community cards. Decorative: the full date is repeated below.
  const head = document.createElement('div');
  head.className = 'events-card-head';
  head.setAttribute('aria-hidden', 'true');
  if (row.parsedDate) head.append(buildCalendarTile(row.parsedDate));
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
    speaker.textContent = `By ${speakerName}`;
    body.append(speaker);
  }

  const dateStr = formatEventDate(row.parsedDate);
  const timeStr = formatEventTime(row.parsedDate);
  if (dateStr) {
    const dateEl = document.createElement('p');
    dateEl.className = 'events-card-date';
    const calIcon = document.createElement('span');
    calIcon.className = 'icon icon-calendar';
    calIcon.setAttribute('aria-hidden', 'true');
    dateEl.append(calIcon);
    dateEl.append(document.createTextNode(timeStr ? `${dateStr}, ${timeStr}` : dateStr));
    body.append(dateEl);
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

  const meetingLink = normalizeField(row.meetinglink);
  if (isUpcoming && meetingLink && isSafeUrl(meetingLink)) {
    const joinBtn = document.createElement('a');
    joinBtn.href = meetingLink;
    joinBtn.className = 'events-card-join';
    joinBtn.textContent = 'Join Meeting';
    joinBtn.setAttribute('target', '_blank');
    joinBtn.setAttribute('rel', 'noopener');
    body.append(joinBtn);
  }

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

  if (data.length === 0) {
    block.textContent = '';
    const empty = document.createElement('p');
    empty.className = 'events-empty';
    empty.textContent = 'No events available at this time.';
    block.append(empty);
    return;
  }

  const { events, hasUpcoming } = filterAndSortEvents(data);

  const cards = events.map((row) => buildEventCard(row));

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
          const date = metadataDate(row.datetime);
          // The sheet has local times without an offset; do not invent a time zone.
          if (date) event.startDate = date;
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
}
