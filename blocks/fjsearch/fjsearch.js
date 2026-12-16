export default function decorate(block) {
  if (block.textContent.trim() || block.children.length) return;

  const link = document.createElement('a');
  link.className = 'fjsearch-link';
  link.href = 'https://fluffyjaws.adobe.com/fp/techcouncil';

  const title = document.createElement('span');
  title.className = 'fjsearch-title';
  title.textContent = 'Explore Tech Council intelligence with FluffyJaws';

  const description = document.createElement('span');
  description.className = 'fjsearch-description';
  description.textContent = 'Ask questions and discover talks, communities and resources.';

  const arrow = document.createElement('span');
  arrow.className = 'fjsearch-arrow';
  arrow.setAttribute('aria-hidden', 'true');
  arrow.textContent = '\u2197';

  link.append(title, description, arrow);
  block.append(link);
}
