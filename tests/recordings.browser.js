import decorate from '../blocks/recordings/recordings.js';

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
  document.body.append(block);
  const row = {
    title: 'Browser test recording',
    speaker: 'Test speaker',
    embedurl: 'https://adobe.sharepoint.com/sites/test/_layouts/15/embed.aspx?UniqueId=test',
    recordinglink: 'https://adobe.sharepoint.com/sites/test/recording.mp4',
    presentationlink: 'https://adobe.sharepoint.com/sites/test/slides.pptx',
    summary: '/drafts/browser-test-summary',
  };
  const assert = (condition, message) => {
    if (!condition) throw new Error(message);
  };
  window.fetch = async (input, options) => {
    const url = new URL(input, window.location.origin);
    if (url.pathname === '/forms/recording-form/recordings.json') {
      return Response.json({ data: [row] });
    }
    if (url.pathname === '/api/likes') return new Response(null, { status: 404 });
    if (url.pathname === '/drafts/browser-test-summary.plain.html') {
      return new Response('<div><h2>First section</h2><p>Summary content.</p><h2>Second section</h2><p>More content.</p></div>');
    }
    return originalFetch(input, options);
  };
  try {
    const url = new URL(originalURL);
    url.search = new URLSearchParams({ talk: row.title, t: '30' });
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
    return ['Recording resources and seek links; summary modal transitions and focus restoration'];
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
