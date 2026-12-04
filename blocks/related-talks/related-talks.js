import normalizeSheetRow from '../../utils/sheet.js';
import { getRecordingCategory, getRecordingTags } from '../../utils/recording-fields.js';
import getRelatedTalks, { getTalkDate } from '../../utils/related-talks.js';
import appendSpeakerLinks from '../../utils/recording-speakers.js';
import appendTagLinks from '../../utils/recording-tags.js';

let blockCount = 0;

function text(value) {
  return value == null || value === 0 || value === '0' ? '' : String(value).trim();
}

function thumbnailUrl(row) {
  const value = [row.thumbnailurl, row.thumbnail, row.image].map(text).find(Boolean);
  if (!value) return '';
  try {
    const url = new URL(value, window.location.origin);
    return ['https:', 'http:'].includes(url.protocol) && !url.username && !url.password
      ? url.href : '';
  } catch {
    return '';
  }
}

function createThumbnail(recording, sharedTags) {
  const frame = document.createElement('div');
  frame.className = 'related-talks-thumbnail';
  frame.setAttribute('aria-hidden', 'true');
  const poster = document.createElement('div');
  poster.className = 'related-talks-poster';
  const brand = document.createElement('span');
  brand.className = 'related-talks-brand';
  const logo = document.createElement('img');
  logo.src = `${window.hlx.codeBasePath}/icons/tc-logo.png`;
  logo.alt = '';
  logo.width = 24;
  logo.height = 24;
  logo.loading = 'lazy';
  brand.append(logo, document.createTextNode('Tech Council'));
  const topic = document.createElement('span');
  topic.className = 'related-talks-poster-topic';
  topic.textContent = sharedTags[0] || getRecordingTags(recording)[0]
    || getRecordingCategory(recording) || 'Recording';
  poster.append(brand, topic);
  frame.append(poster);

  const url = thumbnailUrl(recording);
  if (url) {
    const image = document.createElement('img');
    image.className = 'related-talks-image';
    image.src = url;
    image.alt = '';
    image.width = 640;
    image.height = 360;
    image.loading = 'lazy';
    image.decoding = 'async';
    image.referrerPolicy = 'no-referrer';
    image.addEventListener('error', () => image.remove(), { once: true });
    frame.append(image);
  }
  const play = document.createElement('span');
  play.className = 'related-talks-play';
  frame.append(play);
  return frame;
}

function createCard(match) {
  const { recording, sharedTags, sameCategory } = match;
  const item = document.createElement('li');
  item.className = 'related-talks-card';
  const link = document.createElement('div');
  link.className = 'related-talks-link';
  const url = new URL(window.location.href);
  url.pathname = '/recordings';
  url.searchParams.set('talk', text(recording.title));
  url.searchParams.delete('t');
  url.hash = '';
  link.append(createThumbnail(recording, sharedTags));
  const content = document.createElement('div');
  content.className = 'related-talks-content';
  const reason = document.createElement('p');
  reason.className = 'related-talks-reason';
  let relation = 'More from Tech Council';
  if (match.relevance) relation = 'Similar topic';
  if (sameCategory) relation = getRecordingCategory(recording);
  if (sharedTags.length) appendTagLinks(reason, sharedTags.slice(0, 2));
  else reason.textContent = relation;
  const title = document.createElement('h3');
  const titleLink = document.createElement('a');
  titleLink.className = 'related-talks-title-link';
  titleLink.href = url.href;
  titleLink.textContent = text(recording.title);
  title.append(titleLink);
  content.append(reason, title);
  if (text(recording.speaker)) {
    const speaker = document.createElement('p');
    speaker.className = 'related-talks-speaker';
    appendSpeakerLinks(speaker, recording);
    content.append(speaker);
  }
  const date = getTalkDate(recording.date);
  if (date) {
    const time = document.createElement('time');
    time.dateTime = date.toISOString().slice(0, 10);
    time.textContent = new Intl.DateTimeFormat(undefined, {
      year: 'numeric', month: 'short', day: 'numeric', timeZone: 'UTC',
    }).format(date);
    content.append(time);
  }
  link.append(content);
  item.append(link);
  return item;
}

async function getContext(block) {
  if (block.relatedTalks) return block.relatedTalks;
  const source = new URL(
    block.querySelector('a[href]')?.href || '/forms/recording-form/recordings.json?sheet=recordings',
    window.location.origin,
  );
  if (source.origin !== window.location.origin) return {};
  const response = await fetch(source, { credentials: 'same-origin' });
  if (!response.ok) return {};
  const json = await response.json();
  const recordings = Array.isArray(json.data) ? json.data.map(normalizeSheetRow) : [];
  const title = new URLSearchParams(window.location.search).get('talk')?.trim();
  return { recordings, current: recordings.find((row) => text(row.title) === title) };
}

export default async function decorate(block) {
  block.hidden = true;
  let matches = [];
  try {
    const { recordings = [], current } = await getContext(block);
    matches = getRelatedTalks(recordings, current);
  } catch {
    // Recommendations are optional; the recording stays usable without the sheet.
  }
  block.replaceChildren();
  if (!matches.length) return;
  const section = document.createElement('section');
  const heading = document.createElement('h2');
  heading.id = `related-talks-heading-${blockCount += 1}`;
  heading.textContent = matches.some((match) => match.relevance) ? 'Related talks' : 'More recordings';
  section.setAttribute('aria-labelledby', heading.id);
  const list = document.createElement('ul');
  list.className = 'related-talks-list';
  list.append(...matches.map(createCard));
  section.append(heading, list);
  block.append(section);
  block.hidden = false;
}
