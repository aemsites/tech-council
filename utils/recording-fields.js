function fieldText(value) {
  return value == null || value === 0 || value === '0' ? '' : String(value).trim();
}

export function getRecordingCategory(row) {
  return fieldText(row.category ?? row.tag);
}

export function getRecordingTags(row) {
  const seen = new Set();
  return fieldText(row.tags).split(',').map((tag) => tag.trim()).filter((tag) => {
    const key = tag.toLowerCase();
    if (!tag || seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

/** Match a person across talks even when their parenthesized affiliation changes. */
export function getSpeakerName(value) {
  return fieldText(value).replace(/\s*\([^)]*\)/g, '').replace(/\s+/g, ' ').trim();
}

export function getRecordingSpeakers(row) {
  const parts = [];
  let name = '';
  let depth = 0;
  [...fieldText(row.speaker)].forEach((character) => {
    if (character === '(') depth += 1;
    if (character === ')') depth = Math.max(0, depth - 1);
    if (!depth && /[,;&\n]/.test(character)) {
      parts.push(name);
      name = '';
    } else {
      name += character;
    }
  });
  parts.push(name);
  const seen = new Set();
  return parts.map((part) => part.trim()).filter((part) => {
    const key = getSpeakerName(part).toLowerCase();
    if (!key || seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}
