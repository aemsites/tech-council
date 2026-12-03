import { getRecordingCategory, getRecordingTags } from './recording-fields.js';
import { metadataDate } from './metadata.js';

const STOP_WORDS = new Set(
  'a an and are as at be by for from how in into is it of on or our the this to using with your tech talk talks introduction'.split(' '),
);

function text(value) {
  return value == null || value === 0 || value === '0' ? '' : String(value).trim();
}

function key(value) {
  return text(value).toLowerCase().replace(/\s+/g, ' ');
}

function words(value) {
  return new Set((key(value).match(/[\p{L}\p{N}+#]+/gu) || [])
    .filter((word) => word.length > 1 && !STOP_WORDS.has(word)));
}

export function getTalkDate(value) {
  const input = text(value);
  if (!input) return null;
  const iso = metadataDate(input, true);
  if (!iso && /^\d{4}-\d{2}-\d{2}/.test(input)) return null;
  const timestamp = Date.parse(iso || input);
  return Number.isFinite(timestamp) ? new Date(timestamp) : null;
}

/** Prefer shared tags, then category, then title topics; recency breaks ties. */
export default function getRelatedTalks(recordings, current) {
  if (!current || !key(current.title)) return [];
  const tags = new Set(getRecordingTags(current).map(key));
  const category = key(getRecordingCategory(current));
  const topics = words(current.title);
  const seen = new Set([key(current.title)]);
  const candidates = recordings.filter((row) => row && key(row.title)).flatMap((recording) => {
    const title = key(recording.title);
    if (seen.has(title)) return [];
    seen.add(title);
    const sharedTags = getRecordingTags(recording).filter((tag) => tags.has(key(tag)));
    const sameCategory = Boolean(category && category === key(getRecordingCategory(recording)));
    const sharedWords = [...words(recording.title)].filter((word) => topics.has(word));
    let relevance = Number(sharedWords.length > 0);
    if (sameCategory) relevance = 2;
    if (sharedTags.length) relevance = 3;
    return [{
      recording,
      sharedTags,
      sameCategory,
      sharedWords,
      relevance,
      timestamp: getTalkDate(recording.date)?.getTime() || 0,
    }];
  });
  const related = candidates.filter((candidate) => candidate.relevance > 0);
  return (related.length ? related : candidates).sort((a, b) => (
    b.relevance - a.relevance
    || b.sharedTags.length - a.sharedTags.length
    || Number(b.sameCategory) - Number(a.sameCategory)
    || b.sharedWords.length - a.sharedWords.length
    || b.timestamp - a.timestamp
  )).slice(0, 4);
}
