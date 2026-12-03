import { getRecordingSpeakers, getSpeakerName } from './recording-fields.js';

export default function appendSpeakerLinks(container, row) {
  getRecordingSpeakers(row).forEach((speaker, index) => {
    if (index) container.append(document.createTextNode(', '));
    const link = document.createElement('a');
    link.className = 'recordings-speaker-link';
    link.href = `/recordings?${new URLSearchParams({ speaker: getSpeakerName(speaker) })}`;
    link.textContent = speaker;
    container.append(link);
  });
}
