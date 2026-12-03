import decorateSearch from '../blocks/content-ai-search/content-ai-search.js';
import { buildBlock, loadCSS } from '../scripts/aem.js';

// Run in a disposable preview tab with normal and reduced motion:
// await (await import('/tests/search-sources.browser.js')).default()
export default async function testSearchSources() {
  const assert = (condition, message) => {
    if (!condition) throw new Error(message);
  };
  const wait = (ms) => new Promise((resolve) => { setTimeout(resolve, ms); });
  const originalFetch = window.fetch;
  const originalUrl = window.location.href;
  const originalState = window.history.state;
  const hadPageClass = document.body.classList.contains('content-ai-search-page');
  const url = new URL(originalUrl);
  url.searchParams.delete('q');
  window.history.replaceState(originalState, '', url);
  const fixture = buildBlock('content-ai-search', [
    ['Base URL', '/source-ui-test'],
    ['Content Source', 'fixture'],
  ]);
  fixture.style.cssText = 'position:fixed;inset:100px 24px auto;max-height:70vh;overflow:auto;background:white';
  document.body.append(fixture);
  const talk = new URL('/recordings?talk=MCP+session&t=125', url.origin).href;
  const longTitle = `Developer tools ${'and source context '.repeat(12)}`;
  const hits = [
    { source: '/events/mcp', metadata: { title: 'MCP event' } },
    {
      source: talk,
      metadata: { speaker: 'First presenter; Second presenter' },
    },
    { source: '/resources/source-context', metadata: { title: longTitle } },
    { source: talk },
    { source: 'data:text/html,Invalid source', metadata: { title: 'Invalid source' } },
  ];
  window.fetch = async (input, options) => {
    const requestUrl = new URL(input, url.origin);
    if (requestUrl.pathname === '/source-ui-test/search') {
      return Response.json({ results: [] });
    }
    if (requestUrl.pathname === '/source-ui-test/gensearch') {
      const { query } = JSON.parse(options.body);
      return Response.json({
        result: 'Fixture answer with sources.',
        hits: query === 'No sources' ? [] : hits,
      });
    }
    return originalFetch(input, options);
  };
  try {
    await loadCSS('/blocks/content-ai-search/content-ai-search.css');
    decorateSearch(fixture);
    const input = fixture.querySelector('input');
    const submit = async (query) => {
      input.value = query;
      fixture.querySelector('form').dispatchEvent(new Event('submit', { cancelable: true }));
      const panel = fixture.querySelector('.content-ai-search-ai-section');
      for (let attempt = 0; attempt < 100 && panel.getAttribute('aria-busy') === 'true'; attempt += 1) {
        // eslint-disable-next-line no-await-in-loop
        await wait(10);
      }
      assert(panel.getAttribute('aria-busy') === 'false', 'Answer finishes loading');
    };
    await submit('MCP');
    const disclosure = fixture.querySelector('details');
    const summary = disclosure.querySelector('summary');
    const list = fixture.querySelector('.content-ai-search-sources');
    const links = [...list.querySelectorAll('a')];
    assert(!disclosure.hidden && !disclosure.open, 'Sources start collapsed');
    assert(links.length === 3, 'Count includes only unique safe source destinations');
    assert(summary.textContent.trim() === 'Sources 3', 'Disclosure reports its source count');
    summary.click();
    assert(disclosure.open, 'Sources use a native toggle');
    await wait(200);
    const recording = links[1];
    assert(recording.href === talk, 'Recording destination retains its seek time');
    assert(
      recording.querySelector('.content-ai-search-source-title').textContent === 'MCP session',
      'Recording title is grouped inside its link',
    );
    assert(recording.querySelector('.content-ai-search-source-context').textContent
      === 'First presenter, Second presenter', 'All presenters are inside the same source item');
    assert(
      recording.querySelector('.content-ai-search-source-meta').textContent === 'Recording At 02:05',
      'Recording type and formatted timestamp remain available',
    );
    links.forEach((link, index) => {
      assert(
        link.target === '_blank' && link.rel === 'noopener noreferrer',
        'Sources retain safe new-tab navigation',
      );
      assert(link.textContent.includes('opens in a new tab'), 'New-tab behavior is announced');
      assert(
        link.querySelector('.content-ai-search-source-number').textContent === String(index + 1),
        'Source numbering is continuous after filtering',
      );
    });
    fixture.style.width = '260px';
    fixture.style.right = 'auto';
    assert(fixture.scrollWidth <= fixture.clientWidth + 1, 'Long sources fit narrow layouts');
    assert(
      links[2].querySelector('.content-ai-search-source-title').textContent === longTitle,
      'Long titles are not truncated',
    );
    const context = recording.querySelector('.content-ai-search-source-context');
    const rowBounds = recording.getBoundingClientRect();
    const contextBounds = context.getBoundingClientRect();
    assert(
      contextBounds.top >= rowBounds.top && contextBounds.bottom <= rowBounds.bottom,
      'Wrapped presenters stay visually inside their source row',
    );
    recording.focus();
    assert(document.activeElement === recording, 'Source link is keyboard focusable');
    assert(getComputedStyle(recording).outlineStyle !== 'none', 'Keyboard focus has a visible outline');
    summary.focus();
    summary.click();
    summary.click();
    const animation = getComputedStyle(list).animationName;
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    assert(
      reduced ? animation === 'none' : animation === 'content-ai-search-sources-in',
      'Disclosure motion follows the reduced-motion preference',
    );
    await submit('No sources');
    assert(disclosure.hidden && !disclosure.open, 'An uncited answer hides and resets its source list');
    return 'Search source grouping, safe navigation, narrow layouts and reduced motion passed.';
  } finally {
    const input = fixture.querySelector('input');
    if (input) {
      input.value = '';
      input.dispatchEvent(new Event('input'));
    }
    fixture.remove();
    window.fetch = originalFetch;
    window.history.replaceState(originalState, '', originalUrl);
    if (!hadPageClass) document.body.classList.remove('content-ai-search-page');
  }
}
