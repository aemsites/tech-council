import { readBlockConfig } from '../../scripts/aem.js';
import decorateSearch from '../content-ai-search/content-ai-search.js';

export default function decorate(block) {
  const config = readBlockConfig(block);
  const edsOrigins = [
    'https://main--tech-council--aemsites.aem.live',
    'https://main--tech-council--aemsites.aem.page',
  ];
  const endpoint = config['fj-proxy-url'] || (edsOrigins.includes(window.location.origin)
    ? 'https://techcouncil.corp.adobe.com/api/chat' : '/api/chat');
  try {
    const url = new URL(endpoint, window.location.origin);
    if (!['http:', 'https:'].includes(url.protocol) || url.username || url.password) throw new Error();
  } catch {
    const error = document.createElement('p');
    error.textContent = 'FluffyJaws search is not configured. Please contact the site team.';
    block.replaceChildren(error);
    return;
  }
  block.classList.add('content-ai-search');
  decorateSearch(block, {
    'ai-provider': 'fj',
    'ai-search-mode-enabled': 'true',
    'api-contract': 'tech-council',
    'fj-proxy-url': endpoint,
  });
  const packLink = document.createElement('a');
  packLink.className = 'fluffyjaws-search-pack-link';
  packLink.href = 'https://fluffyjaws.adobe.com/fp/techcouncil';
  packLink.target = '_blank';
  packLink.rel = 'noopener noreferrer';
  packLink.textContent = 'Explore the Tech Council FluffyPack';
  block.querySelector('form')?.after(packLink);
}
