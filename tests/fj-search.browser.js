import decorateSearch from '../blocks/fluffyjaws-search/fluffyjaws-search.js';
import { buildBlock } from '../scripts/aem.js';

// Run in a disposable preview tab: await (await import('/tests/fj-search.browser.js')).default()
export default async function testFjSearch() {
  const assert = (condition, message) => {
    if (!condition) throw new Error(message);
  };
  const originalFetch = window.fetch;
  const originalUrl = window.location.href;
  const originalState = window.history.state;
  const hadPageClass = document.body.classList.contains('content-ai-search-page');
  const url = new URL(originalUrl);
  url.searchParams.delete('q');
  window.history.replaceState(originalState, '', url);
  const fixture = buildBlock('fluffyjaws-search', [
    ['AI Provider', 'content-ai'],
    ['Base URL', 'https://example.com/content-ai'],
    ['Content Source', 'test'],
  ]);
  document.body.append(fixture);
  const requests = [];
  let releaseFirst;
  let releaseToken;
  window.fetch = async (input, options) => {
    if (new URL(input, url.origin).pathname !== '/api/chat') return originalFetch(input, options);
    requests.push(JSON.parse(options.body));
    let reply = '## Follow-up\n\nNo new source links were provided.';
    if (requests.length === 1) {
      reply = '## How it works\n\nUse *tools* and `stdio` safely.\n\n1. Connect the client.\n2. Call a tool.\n\n'
        + '| Component | Role |\n| --- | --- |\n| Client | Calls tools |\n\n> Keep access scoped.\n\n'
        + '```\n### Sources\nexample code\n```\n\n<img src=x onerror=alert(1)>\n\n'
        + '### Sources\n- [MCP event](/events/mcp)\n'
        + '- [MCP talk](https://adobe.sharepoint.com/sites/example/tech-talks/MCP%20talk/notes.docx)\n\n'
        + '### Next steps\nTry it yourself.';
    } else if (requests.length === 2) {
      reply = '## Follow-up\n\nThe client makes the request.\n\n### Sources\n'
        + '- [MCP guide](https://techcouncil.corp.adobe.com/resources/mcp)';
    }
    const first = requests.length === 1;
    const prefix = first ? reply.slice(0, 25) : '';
    const text = `event: token\ndata: ${JSON.stringify({ text: reply.slice(prefix.length) })}\n\n`
      + `event: done\ndata: ${JSON.stringify({ reply, sources: [] })}\n\n`;
    const encoder = new TextEncoder();
    const bytes = encoder.encode(text);
    const stream = new ReadableStream({
      start(controller) {
        const finish = () => {
          controller.enqueue(bytes.slice(0, 17));
          controller.enqueue(bytes.slice(17));
          controller.close();
          releaseFirst = null;
        };
        if (first) {
          controller.enqueue(encoder.encode('event: status\ndata: {"stage":"searching"}\n\n'));
          releaseToken = () => {
            controller.enqueue(encoder.encode(`event: token\ndata: ${JSON.stringify({ text: prefix })}\n\n`));
          };
          releaseFirst = finish;
        } else finish();
      },
    });
    return new Response(stream, { headers: { 'Content-Type': 'text/event-stream' } });
  };
  const waitForAnswer = async () => {
    const panel = fixture.querySelector('.content-ai-search-ai-section');
    for (let attempt = 0; attempt < 100 && panel.getAttribute('aria-busy') === 'true'; attempt += 1) {
      // eslint-disable-next-line no-await-in-loop
      await new Promise((resolve) => { setTimeout(resolve, 10); });
    }
    assert(panel.getAttribute('aria-busy') === 'false', 'Answer finishes');
  };
  try {
    const launcher = buildBlock('fluffyjaws-search', [
      ['Display Mode', 'launcher'],
      ['Results Page', '/drafts/fj-search.html'],
    ]);
    decorateSearch(launcher);
    const launcherForm = launcher.querySelector('form');
    assert(launcherForm.action === `${url.origin}/drafts/fj-search.html`, 'Launcher opens the separate results page');
    assert(launcherForm.querySelector('textarea[name="q"]'), 'Launcher keeps the Content AI search bar');
    assert(launcher.querySelector('.content-ai-search-prompt').href.startsWith(launcherForm.action), 'Suggestions open the same results page');
    assert(!launcher.querySelector('.content-ai-search-ai-section'), 'Launcher does not render inline results');
    const invalid = buildBlock('fluffyjaws-search', [
      ['FJ Proxy URL', 'data:text/plain,invalid'],
      ['Base URL', 'https://example.com/content-ai'],
      ['Content Source', 'test'],
    ]);
    decorateSearch(invalid);
    assert(invalid.textContent.includes('not configured'), 'Invalid endpoints do not fall back to Content AI');
    decorateSearch(fixture);
    assert(
      fixture.querySelector('.fluffyjaws-search-pack-link')?.href
        === 'https://fluffyjaws.adobe.com/fp/techcouncil',
      'The Tech Council FluffyPack link is visible',
    );
    const input = fixture.querySelector('.content-ai-search-field input');
    input.value = 'How does MCP work?';
    fixture.querySelector('.content-ai-search-form').dispatchEvent(new Event('submit', { cancelable: true }));
    await new Promise((resolve) => { setTimeout(resolve, 30); });
    assert(
      fixture.querySelector('.content-ai-search-ai-panel > .content-ai-search-status').textContent
        === 'Searching Tech Council resources...',
      'Retrieval progress is visible while waiting for an answer',
    );
    releaseToken();
    await new Promise((resolve) => { setTimeout(resolve, 30); });
    assert(
      fixture.querySelector('.content-ai-search-ai-section').getAttribute('aria-busy') === 'true'
        && fixture.querySelector('.content-ai-search-answer-text').textContent.includes('How it works'),
      'Partial answer is visible before the stream completes',
    );
    releaseFirst();
    await waitForAnswer();
    const answer = fixture.querySelector('.content-ai-search-ai-panel > .content-ai-search-answer-text')
      || fixture.querySelector('.content-ai-search-answer > .content-ai-search-answer-text');
    assert(answer.querySelector('h3')?.textContent === 'How it works', 'Headings render as headings');
    assert(answer.querySelector('em')?.textContent === 'tools', 'Emphasis renders without Markdown markers');
    assert(answer.querySelector('code')?.textContent === 'stdio', 'Inline code renders without backticks');
    assert(answer.querySelector('pre code')?.textContent.includes('### Sources'), 'Code fences preserve headings');
    assert(answer.querySelectorAll('ol li').length === 2, 'Numbered steps render as a list');
    assert(answer.querySelector('table th')?.textContent === 'Component', 'Comparison tables render safely');
    assert(answer.querySelector('table td')?.textContent === 'Client', 'Comparison table cells render');
    assert(answer.querySelector('blockquote')?.textContent === 'Keep access scoped.', 'Quotes render as callouts');
    assert(!answer.querySelector('img'), 'Answer markup is not executed');
    assert(!answer.textContent.includes('MCP event'), 'Source appendix is not repeated in the answer');
    assert(answer.textContent.includes('Try it yourself.'), 'Content after the source section is preserved');
    assert(!answer.querySelector('a'), 'Sources are not duplicated as answer links');
    assert(
      fixture.querySelectorAll('.content-ai-search-results .content-ai-search-result').length === 2,
      'Original resource cards show relative links and mapped Tech Talks documents',
    );
    assert(
      fixture.querySelectorAll('.content-ai-search-results .content-ai-search-result')[1].href
        === 'https://techcouncil.corp.adobe.com/recordings?q=MCP+talk',
      'SharePoint talk links open a Tech Council recordings search',
    );
    assert(fixture.querySelector('.content-ai-search-filters'), 'Original result filters are available');
    const disclosure = fixture.querySelector('.content-ai-search-source-disclosure');
    assert(!disclosure.hidden && !disclosure.open, 'Resources can be expanded from the answer');
    disclosure.open = true;
    assert(
      disclosure.querySelectorAll('.content-ai-search-source-link').length === 2,
      'Expanded resources contain the source links',
    );
    assert(requests[0].intent === 'search', 'Initial request uses search intent');
    const followup = fixture.querySelector('.content-ai-search-followup');
    const startChat = fixture.querySelector('.content-ai-search-start-chat');
    assert(!startChat.hidden && followup.hidden, 'AI mode starts after the initial answer');
    startChat.click();
    assert(
      !followup.hidden && document.activeElement === followup.querySelector('input'),
      'AI mode opens the follow-up field',
    );
    followup.querySelector('input').value = 'And then?';
    followup.dispatchEvent(new Event('submit', { cancelable: true }));
    await waitForAnswer();
    assert(
      requests[1].intent === 'chat' && requests[1].history.length === 2,
      'Follow-up sends chat intent and previous exchange',
    );
    assert(
      fixture.querySelector('.content-ai-search-question-text').textContent === 'And then?',
      'Current follow-up stays visible',
    );
    assert(
      fixture.querySelector('.content-ai-search-results a').href.includes('/resources/mcp'),
      'Source cards update for the follow-up',
    );
    followup.querySelector('input').value = 'Tell me more';
    followup.dispatchEvent(new Event('submit', { cancelable: true }));
    await waitForAnswer();
    assert(
      fixture.querySelector('.content-ai-search-results a').href.includes('/resources/mcp')
        && fixture.querySelector('.content-ai-search-results-panel').textContent.includes('previous answer'),
      'A follow-up without links keeps the previous results and labels them',
    );
    assert(!disclosure.hidden, 'A follow-up without links retains the resources disclosure');
    input.value = 'A new search';
    fixture.querySelector('.content-ai-search-form').dispatchEvent(new Event('submit', { cancelable: true }));
    await waitForAnswer();
    assert(!fixture.querySelector('.content-ai-search-results a'), 'A new search does not reuse old results');
    return 'FluffyJaws search formatting, source cards and follow-up passed.';
  } finally {
    if (releaseFirst) releaseFirst();
    fixture.remove();
    window.fetch = originalFetch;
    window.history.replaceState(originalState, '', originalUrl);
    if (!hadPageClass) document.body.classList.remove('content-ai-search-page');
  }
}
