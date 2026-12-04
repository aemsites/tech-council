import decorate from '../blocks/recordings/recordings.js';
import { loadCSS } from '../scripts/aem.js';

// Run in a disposable local preview tab:
// await (await import('/tests/recordings.browser.js')).default()
export default async function testRecordings() {
  const originalURL = window.location.href;
  const originalTitle = document.title;
  const originalFetch = window.fetch;
  const metadataSelector = 'meta[name], meta[property], link[rel="canonical"], script[data-tech-council-metadata]';
  const originalMetadata = [...document.head.querySelectorAll(metadataSelector)]
    .map((node) => node.cloneNode(true));
  const block = document.createElement('div');
  block.className = 'recordings block';
  document.body.append(block);
  const row = {
    title: 'Browser test recording',
    speaker: 'Test speaker',
    embedurl: 'https://adobe.sharepoint.com/sites/test/_layouts/15/embed.aspx?UniqueId=test',
    recordinglink: 'https://adobe.sharepoint.com/sites/test/recording.mp4',
    presentationlink: 'https://adobe.sharepoint.com/sites/test/slides.pptx',
    summary: '/drafts/browser-test-summary',
    tags: 'AI, MCP, C++ / APIs & Tools',
    category: 'Tech Talks',
  };
  let sheetRequests = 0;
  const related = [
    {
      title: 'Tool discovery', tags: 'MCP, AI', thumbnailurl: '/icons/tc-logo.png', date: '46056',
    },
    {
      title: 'Agent architecture',
      tags: 'AI',
      thumbnailurl: 'data:text/html,blocked',
      speaker: 'Test speaker, Co-presenter (Research, Lab)',
    },
    { title: 'Workflow automation', category: 'Tech Talks' },
    { title: 'Unrelated subject', category: 'Other' },
    { title: row.title.toUpperCase(), tags: 'MCP' },
  ];
  const assert = (condition, message) => {
    if (!condition) throw new Error(message);
  };
  window.fetch = async (input, options) => {
    const url = new URL(input, window.location.origin);
    if (url.pathname === '/forms/recording-form/recordings.json') {
      sheetRequests += 1;
      return Response.json({ data: [row, ...related] });
    }
    if (url.pathname === '/api/likes') return new Response(null, { status: 404 });
    if (url.pathname === '/drafts/browser-test-summary.plain.html') {
      return new Response('<div><h2>First section</h2><p>Summary content.</p><h2>Second section</h2><p>More content.</p></div>');
    }
    return originalFetch(input, options);
  };
  try {
    await loadCSS('/blocks/recordings/recordings.css');
    const url = new URL(originalURL);
    url.search = new URLSearchParams({ talk: row.title, t: '30', q: 'MCP' });
    window.history.replaceState(null, '', url);
    await decorate(block);
    assert(
      !block.querySelector('iframe, .recordings-detail-video, .recordings-player-help'),
      'Disabled embeds and their troubleshooting controls are absent from the DOM',
    );
    assert(
      !block.querySelector('.recordings-detail-stage, .recordings-detail-sidebar'),
      'The page uses the non-embedded layout without an empty player column',
    );
    const watch = block.querySelector('.recordings-detail-actions a:not(.secondary)');
    assert(watch?.textContent.includes('Watch recording'), 'External watch link stays available');
    assert(watch.target === '_blank', 'Recording still opens in a new tab');
    const nav = JSON.parse(new URL(watch.href).searchParams.get('nav'));
    assert(nav.playbackOptions.startTimeInSeconds === 30, 'External watch link retains seek time');
    assert(
      block.querySelector('.recordings-detail-actions a.secondary')?.href === row.presentationlink,
      'Presentation link stays available',
    );
    assert(
      block.querySelector('.recordings-detail-metadata')?.textContent.includes(row.speaker),
      'Talk metadata stays visible',
    );
    const speakerLink = block.querySelector('.recordings-detail-metadata .recordings-speaker-link');
    assert(
      new URL(speakerLink.href).searchParams.get('speaker') === row.speaker,
      'Detail speaker names open their dedicated recording filter',
    );
    const detailTags = [...block.querySelectorAll('.recordings-detail-metadata .recordings-tag-link')];
    assert(detailTags.length === 3 && detailTags.every((tag) => tag.tagName === 'A'), 'Detail topics are independent tag links');
    const specialTag = 'C++ / APIs & Tools';
    const tagDestination = new URL(detailTags[2].href);
    assert(tagDestination.pathname === '/recordings' && tagDestination.searchParams.get('tag') === specialTag, 'Detail topic links encode exact tag text');
    assert(!tagDestination.searchParams.has('talk') && !tagDestination.searchParams.has('q'), 'Tag navigation starts a listing filter, not a talk or stale search');
    const schema = JSON.parse(document.head.querySelector('script[data-tech-council-metadata]').textContent);
    const video = schema['@graph'].find((entity) => entity.mainEntity)?.mainEntity;
    assert(
      video && !video.embedUrl && !video.potentialAction,
      'Metadata does not advertise an unavailable embedded player',
    );
    const toggle = block.querySelector('.recordings-summary-toggle');
    const summary = block.querySelector('.recordings-summary-content');
    const dialog = block.querySelector('.recordings-summary-dialog');
    const slot = block.querySelector('.recordings-summary-slot');
    assert(toggle && summary && dialog, 'Summary reader is available');
    toggle.click();
    assert(dialog.matches(':modal'), 'Summary uses a native full-screen modal');
    assert(dialog.contains(summary), 'Summary content moves into the dialog');
    toggle.click();
    await new Promise((resolve) => { setTimeout(resolve, 220); });
    assert(!dialog.open && slot.contains(summary), 'Summary returns to its slot after exit');
    assert(toggle.getAttribute('aria-label') === 'Read full screen', 'Toggle label is restored');
    assert(document.activeElement === toggle, 'Summary exit restores focus to its moved invoker');
    const recommendations = block.querySelector('.related-talks');
    const cards = [...recommendations.querySelectorAll('.related-talks-card')];
    assert(recommendations.dataset.blockStatus === 'loaded', 'Recommendations use the EDS block loader');
    assert(cards.length === 3, 'Only genuinely related talks are shown');
    assert(cards[0].querySelector('h3').textContent === 'Tool discovery', 'Shared tags rank first');
    const target = new URL(cards[0].querySelector('.related-talks-title-link').href);
    assert(
      target.pathname === '/recordings' && target.searchParams.get('talk') === 'Tool discovery',
      'Related cards navigate to the correct recording detail',
    );
    assert(!target.searchParams.has('t'), 'Related recordings do not inherit the previous seek time');
    assert(target.searchParams.get('q') === 'MCP', 'Related navigation retains the listing filters');
    const relatedTags = [...cards[0].querySelectorAll('.related-talks-reason .recordings-tag-link')];
    assert(relatedTags.length === 2, 'Related topic reasons expose independent tag links');
    assert(relatedTags.every((tag) => ['MCP', 'AI'].includes(new URL(tag.href).searchParams.get('tag'))), 'Related tag destinations use exact topic filters');
    assert(sheetRequests === 1, 'The related block reuses the already-loaded sheet');
    const thumbnail = cards[0].querySelector('.related-talks-image');
    assert(thumbnail?.getAttribute('src').endsWith('/icons/tc-logo.png'), 'Authored thumbnails are used');
    assert(thumbnail.loading === 'lazy', 'Recommendation thumbnails load lazily');
    thumbnail.loading = 'eager';
    await thumbnail.decode();
    assert(thumbnail.naturalWidth > 0, 'An authored image renders successfully');
    assert(!cards[1].querySelector('.related-talks-image'), 'Unsafe thumbnail URLs are rejected');
    const relatedSpeakers = cards[1].querySelectorAll('.recordings-speaker-link');
    assert(relatedSpeakers.length === 2, 'Each co-presenter gets a separate link on related talks');
    assert(
      new URL(relatedSpeakers[1].href).searchParams.get('speaker') === 'Co-presenter',
      'Affiliation punctuation is not treated as another speaker',
    );
    assert(!recommendations.querySelector('a a, a button'), 'Related cards never nest interactive links');
    thumbnail.dispatchEvent(new Event('error'));
    assert(
      !thumbnail.isConnected && cards[0].querySelector('.related-talks-poster'),
      'Unavailable thumbnails fall back to a branded poster without broken images',
    );
    const { default: decorateRelated } = await import('../blocks/related-talks/related-talks.js');
    const empty = document.createElement('div');
    empty.relatedTalks = { recordings: [row], current: row };
    await decorateRelated(empty);
    assert(empty.hidden && !empty.children.length, 'A lone recording leaves no empty recommendation UI');
    const fallback = document.createElement('div');
    fallback.relatedTalks = { recordings: related, current: { title: row.title } };
    await decorateRelated(fallback);
    assert(fallback.querySelector('h2').textContent === 'More recordings', 'Recent-only fallback is labelled honestly');
    const authored = document.createElement('div');
    const source = document.createElement('a');
    source.href = '/forms/recording-form/recordings.json?sheet=recordings';
    authored.append(source);
    await decorateRelated(authored);
    assert(
      !authored.hidden && authored.querySelectorAll('.related-talks-card').length === 3,
      'An independently authored block resolves its sheet and current recording',
    );
    const listingUrl = new URL('/recordings?speaker=test+speaker', window.location.origin);
    window.history.replaceState(null, '', listingUrl);
    await decorate(block);
    assert(block.querySelectorAll('.recordings-list > li').length === 2, 'Speaker filtering is exact and case-insensitive, including co-presented talks');
    assert(!block.querySelector('.recordings-list a a'), 'Listing cards keep independent speaker and talk links');
    const talkTarget = new URL(block.querySelector('.recordings-talk-link').href);
    assert(talkTarget.searchParams.get('speaker') === 'test speaker', 'Talk navigation preserves the speaker filter');
    const chip = block.querySelector('.recordings-speaker-filter');
    assert(!chip.hidden && chip.textContent.includes('test speaker'), 'The active speaker filter is visible');
    chip.click();
    assert(block.querySelectorAll('.recordings-list > li').length === related.length + 1, 'Clearing the speaker filter restores all recordings');
    assert(!new URL(window.location.href).searchParams.has('speaker'), 'Clearing removes the filter from the URL');
    const tag = [...block.querySelectorAll('.recordings-list .recordings-tag-link')]
      .find((link) => link.textContent === specialTag);
    assert(tag?.tagName === 'A' && tag.tabIndex === 0, 'Listing tags are native keyboard-focusable links');
    tag.scrollIntoView({ block: 'center', behavior: 'instant' });
    const tagBounds = tag.getBoundingClientRect();
    assert(
      document.elementFromPoint(
        tagBounds.left + tagBounds.width / 2,
        tagBounds.top + tagBounds.height / 2,
      )?.closest('.recordings-tag-link') === tag,
      'The stretched recording link does not cover topic tags',
    );
    tag.focus({ preventScroll: true });
    assert(document.activeElement === tag, 'Topic tags accept keyboard focus');
    const clickTag = (options = {}) => {
      let destination;
      document.addEventListener('click', (event) => {
        assert(!event.defaultPrevented, 'Application preserves native tag navigation, including modified clicks');
        destination = new URL(event.target.closest('a').href);
        event.preventDefault(); // Keep the disposable browser test in the current document.
      }, { once: true });
      tag.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true, ...options }));
      return destination;
    };
    const beforeModifiedClick = window.location.href;
    assert(clickTag({ ctrlKey: true }).searchParams.get('tag') === specialTag, 'Ctrl-click retains the exact native destination');
    assert(clickTag({ metaKey: true }).searchParams.get('tag') === specialTag, 'Cmd-click retains the exact native destination');
    assert(window.location.href === beforeModifiedClick, 'Modified topic navigation does not mutate the current listing');
    window.history.replaceState(null, '', clickTag());
    await decorate(block);
    assert(block.querySelectorAll('.recordings-list > li').length === 1, 'Following a topic link filters to matching recordings');
    assert(block.querySelector('.recordings-title').textContent === row.title, 'Tag navigation opens the exact matching recording set');
    assert([...block.querySelectorAll('input[name="tag"]')].some((input) => input.checked && input.value === specialTag), 'Topic navigation restores its checked filter control');
    assert(new URL(window.location.href).searchParams.get('tag') === specialTag, 'Exact topic filter persists in the navigation URL');
    assert(new URL(block.querySelector('.recordings-talk-link').href).searchParams.get('tag') === specialTag, 'Subsequent talk navigation preserves the selected topic');
    window.history.replaceState(null, '', new URL('/recordings?speaker=Research', window.location.origin));
    await decorate(block);
    assert(block.querySelector('.recordings-list').classList.contains('is-empty'), 'An affiliation or partial name does not match an unrelated person');
    block.querySelector('.recordings-clear-filters:not(.recordings-speaker-filter)').click();
    assert(block.querySelectorAll('.recordings-list > li').length === related.length + 1, 'Clear filters also resets a speaker-only empty state');
    block.recordingsLayoutCleanup?.();
    return ['Recording resources, summary modal transitions, related talks, speaker filters, and native topic-tag navigation'];
  } finally {
    window.fetch = originalFetch;
    window.history.replaceState(null, '', originalURL);
    document.title = originalTitle;
    document.head.querySelectorAll(metadataSelector).forEach((node) => node.remove());
    document.head.append(...originalMetadata);
    block.querySelector('dialog[open]')?.close();
    block.remove();
  }
}
