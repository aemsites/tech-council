import normalizeSheetRow from './sheet.js';

export default async function fetchRecordingCatalog() {
  const response = await fetch('/forms/recording-form/recordings.json?sheet=recordings', {
    credentials: 'include',
    headers: { Accept: 'application/json' },
  });
  if (!response.ok) throw new Error('The recording catalog is unavailable.');
  const json = await response.json();
  if (!Array.isArray(json.data)) throw new Error('The recording catalog is unavailable.');
  return json.data.map(normalizeSheetRow);
}
