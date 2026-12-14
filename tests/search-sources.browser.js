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
  let resolveAnswer;
  let catalogAvailable = false;
  let catalogRequests = 0;
  let catalogFixture;
  const canonicalTitle = 'Unlocking the power of MCP';
  const staleTitle = `Tech Talks: ${canonicalTitle}`;
  const unknownTitle = 'MCP Servers DCR Auth Flow';
  const catalogTalk = (title) => `/recordings?${new URLSearchParams({ talk: title })}`;
  const catalogResults = [
    { source: catalogTalk(canonicalTitle) },
    {
      source: catalogTalk(staleTitle),
      metadata: { url: '/fragments/tech-talks-summary/mcp-authoritative' },
    },
    { source: catalogTalk(staleTitle) },
    { source: `${catalogTalk(unknownTitle)}&t=125` },
  ];
  window.fetch = async (input, options) => {
    const requestUrl = new URL(input, url.origin);
    if (requestUrl.pathname === '/forms/recording-form/recordings.json') {
      catalogRequests += 1;
      return catalogAvailable
        ? Response.json({ data: [{ title: canonicalTitle, summary: '/fragments/tech-talks-summary/mcp-authoritative' }] })
        : new Response('Fixture catalog unavailable', { status: 503 });
    }
    if (requestUrl.pathname === '/source-catalog-test/semantic-search') {
      return Response.json({ results: catalogResults, cursor: 'ignored-proxy-cursor' });
    }
    if (requestUrl.pathname === '/source-ui-test/search') {
      return Response.json({ results: [{ source: '/events/mcp', metadata: { title: 'MCP result' } }] });
    }
    if (requestUrl.pathname === '/source-ui-test/gensearch') {
      const { query } = JSON.parse(options.body);
      if (query === 'Pending failure') {
        return new Promise((resolve) => { resolveAnswer = resolve; });
      }
      let result = 'Fixture answer with sources.';
      if (query === 'Empty answer') result = '';
      if (query === 'Long answer') {
        result = 'A detailed answer grounded in the provided sources.\n\n'.repeat(60);
      }
      return Response.json({
        result,
        hits: query === 'No sources' ? [] : hits,
      });
    }
    return originalFetch(input, options);
  };
  try {
    await loadCSS('/blocks/content-ai-search/content-ai-search.css');
    decorateSearch(fixture);
    const input = fixture.querySelector('input');
    const waitForAnswer = async () => {
      const panel = fixture.querySelector('.content-ai-search-ai-section');
      for (let attempt = 0; attempt < 100 && panel.getAttribute('aria-busy') === 'true'; attempt += 1) {
        // eslint-disable-next-line no-await-in-loop
        await wait(10);
      }
      assert(panel.getAttribute('aria-busy') === 'false', 'Answer finishes loading');
    };
    const submit = async (query) => {
      input.value = query;
      fixture.querySelector('form').dispatchEvent(new Event('submit', { cancelable: true }));
      await waitForAnswer();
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
    fixture.style.width = '';
    fixture.style.right = '24px';
    const panel = fixture.querySelector('.content-ai-search-ai-panel');
    input.value = 'Pending failure';
    fixture.querySelector('form').dispatchEvent(new Event('submit', { cancelable: true }));
    await wait(50);
    assert(fixture.querySelector('.content-ai-search-ai-section').getAttribute('aria-busy') === 'true', 'Pending answer remains honestly busy');
    if (window.innerWidth >= 900) {
      assert(panel.getBoundingClientRect().height < 240, 'Desktop pending answer does not reserve a large blank panel');
    }
    assert(fixture.querySelector('.content-ai-search-results a'), 'Ordinary search results remain available during AI generation');
    resolveAnswer(new Response('Fixture AI unavailable', { status: 503 }));
    await waitForAnswer();
    assert(panel.textContent.includes('currently unavailable'), 'AI failure remains explicit');
    assert(!panel.querySelector('button.content-ai-search-retry').hidden, 'AI failure retains retry');
    if (window.innerWidth >= 900) {
      assert(panel.getBoundingClientRect().height < 240, 'Desktop failure leaves room for useful results');
    }
    await submit('Empty answer');
    if (window.innerWidth >= 900) {
      assert(panel.getBoundingClientRect().height < 180, 'Empty answers remain compact');
    }
    await submit('Long answer');
    assert(panel.getBoundingClientRect().height > 400, 'Long successful answers can grow naturally');
    assert(!disclosure.hidden && !disclosure.open, 'Long answers preserve collapsed source disclosure');
    const catalogModuleUrl = new URL('../blocks/content-ai-search/content-ai-search.js', import.meta.url);
    catalogModuleUrl.searchParams.set('catalog-regression', String(Date.now()));
    const { default: decorateCatalog } = await import(catalogModuleUrl.href);
    const noQueryUrl = new URL(window.location.href);
    noQueryUrl.searchParams.delete('q');
    window.history.replaceState(originalState, '', noQueryUrl);
    catalogFixture = buildBlock('content-ai-search', [
      ['Base URL', '/source-catalog-test'],
      ['Content Source', 'fixture'],
      ['API Contract', 'tech-council'],
      ['AI Search Mode Enabled', 'false'],
    ]);
    document.body.append(catalogFixture);
    decorateCatalog(catalogFixture);
    const catalogInput = catalogFixture.querySelector('input');
    const submitCatalog = async () => {
      catalogInput.value = 'MCP';
      catalogFixture.querySelector('form').dispatchEvent(new Event('submit', { cancelable: true }));
      const resultsPanel = catalogFixture.querySelector('.content-ai-search-results-panel');
      for (let attempt = 0; attempt < 100 && resultsPanel.getAttribute('aria-busy') === 'true'; attempt += 1) {
        // eslint-disable-next-line no-await-in-loop
        await wait(10);
      }
      assert(resultsPanel.getAttribute('aria-busy') === 'false', 'Catalog-enriched search finishes');
      return [...catalogFixture.querySelectorAll('.content-ai-search-results a')];
    };
    const unavailableLinks = await submitCatalog();
    assert(unavailableLinks.length === 3 && unavailableLinks.every((link) => new URL(link.href).searchParams.has('talk')), 'Catalog failures preserve indexed recording destinations instead of dropping unverified results');
    catalogAvailable = true;
    const verifiedLinks = await submitCatalog();
    assert(catalogRequests >= 2, 'An unavailable catalog can be retried on the next search');
    assert(verifiedLinks.length === 3, 'Authoritative fragment mapping deduplicates exact catalog routes without losing unresolved results');
    assert(verifiedLinks.some((link) => new URL(link.href).searchParams.get('talk') === canonicalTitle), 'An authoritative fragment maps the stale prefixed duplicate to the exact catalog title');
    const libraryLinks = verifiedLinks.filter((link) => new URL(link.href).searchParams.has('q'));
    assert(libraryLinks.length === 2, 'Unknown recording destinations fall back to library search when the catalog is available');
    assert(libraryLinks.every((link) => link.textContent.includes('Search recordings:')), 'Library fallbacks are labelled honestly');
    assert(libraryLinks.some((link) => new URL(link.href).searchParams.get('q') === canonicalTitle), 'A stale display prefix is removed only from the library query, not guessed into a detail route');
    assert(libraryLinks.some((link) => new URL(link.href).searchParams.get('q') === unknownTitle), 'Unknown recordings retain a sensible exact library query');
    assert(libraryLinks.every((link) => !new URL(link.href).searchParams.has('t')), 'Library searches do not inherit an unavailable recording timestamp');
    assert(catalogFixture.querySelector('.content-ai-search-results-panel .content-ai-search-status').textContent === '3 results shown.', 'Displayed result counts reflect deduplication and retained fallback entries');
    assert(catalogFixture.querySelector('.content-ai-search-more').hidden, 'Proxy cursor behavior is unchanged by catalog fallbacks');
    return 'Search sources, pending/failure/empty density, long answers and reduced motion passed.';
  } finally {
    const input = fixture.querySelector('input');
    if (input) {
      input.value = '';
      input.dispatchEvent(new Event('input'));
    }
    fixture.remove();
    catalogFixture?.remove();
    window.fetch = originalFetch;
    window.history.replaceState(originalState, '', originalUrl);
    if (!hadPageClass) document.body.classList.remove('content-ai-search-page');
  }
}
