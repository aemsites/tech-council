import decorateLearning, { addLearningContext } from '../blocks/learning-paths/learning-paths.js';
import decorateRecordings from '../blocks/recordings/recordings.js';
import decorateEvents from '../blocks/events/events.js';
import { LEARNING_PATHS } from '../utils/learning-paths.js';
import { loadCSS } from '../scripts/aem.js';

// Run in a disposable preview tab with normal and reduced motion.
// await (await import('/tests/learning-events.browser.js')).default()
export default async function testLearningAndEvents() {
  const assert = (condition, message) => {
    if (!condition) throw new Error(message);
  };
  const wait = (ms) => new Promise((resolve) => { setTimeout(resolve, ms); });
  const originalURL = window.location.href;
  const originalFetch = window.fetch;
  const originalGet = Storage.prototype.getItem;
  const originalSet = Storage.prototype.setItem;
  const fixture = document.createElement('div');
  fixture.className = 'section';
  document.querySelector('main').append(fixture);
  const prefix = 'tech-council:learning-path:v1:';
  const unmatchedTitle = 'SentriQ - Semantic Evaluation for Nuanced conText, Regional Intelligence & Quality';
  const rows = LEARNING_PATHS.flatMap((path) => path.steps.map((step) => ({
    title: step.title,
    speaker: 'Preview speaker, Second preview speaker',
    date: '2026-01-21',
    recordinglink: 'https://example.com/recording',
    presentationlink: 'https://example.com/slides',
  }))).filter((row) => row.title !== unmatchedTitle);
  let pendingCatalog;
  let releaseCatalog;
  const recentStart = new Date(Date.now() - 60000).toISOString();
  const undatedEvents = [
    { title: 'Date still to be confirmed', dateTime: 'invalid' },
    { title: 'Missing event date' },
    { title: 'Blank event date', dateTime: '  ' },
    { title: 'Zero event date', dateTime: 0 },
    { title: 'Null event date', dateTime: null },
    { title: 'String zero event date', dateTime: '0' },
  ];
  let eventRows = [
    {
      title: 'Confirmed future event',
      dateTime: '2099-01-21T11:30',
      timeZone: 'Asia/Kolkata',
      durationMinutes: 45,
      registrationLink: 'https://example.com/register',
      meetingLink: 'https://example.com/join',
    },
    {
      title: 'Legacy wall time',
      dateTime: '2099-01-22T11:30',
      registrationLink: ['javascript', 'alert(1)'].join(':'),
      meetingLink: 'https://example.com/legacy-join',
    },
    { title: 'Future without duration', dateTime: '2099-01-23T11:30Z' },
    { title: rows[0].title, dateTime: '2026-01-01T11:30' },
    { title: unmatchedTitle, dateTime: '2026-01-02T11:30Z' },
    { title: 'Already started today', dateTime: recentStart, meetingLink: 'https://example.com/started' },
    {
      title: 'Currently live',
      dateTime: recentStart,
      durationMinutes: 60,
      meetingLink: 'https://example.com/live',
    },
    ...undatedEvents,
  ];
  window.fetch = async (input, options) => {
    const url = new URL(input, window.location.origin);
    if (url.pathname === '/forms/recording-form/recordings.json') {
      assert(url.searchParams.get('sheet') === 'recordings', 'The recording feed selects the catalog sheet');
      return pendingCatalog || Response.json({ data: rows });
    }
    if (url.pathname === '/forms/events-form/events.json') {
      return Response.json({ data: eventRows });
    }
    if (url.pathname === '/api/likes') return new Response(null, { status: 404 });
    if (options?.method?.toUpperCase() === 'POST') throw new Error('Tests must not submit data');
    return originalFetch(input, options);
  };
  const route = (query) => {
    window.history.replaceState(null, '', `/recordings?${new URLSearchParams(query)}`);
  };
  const learningBlock = async (data = rows, compact = false) => {
    const block = document.createElement('div');
    block.className = 'learning-paths';
    if (compact) block.classList.add('compact');
    block.learningPathsData = data;
    fixture.append(block);
    await decorateLearning(block);
    return block;
  };
  try {
    await Promise.all(['learning-paths', 'recordings', 'events']
      .map((name) => loadCSS(`/blocks/${name}/${name}.css`)));
    const path = LEARNING_PATHS[0];
    route({ view: 'collections' });
    let block = await learningBlock(rows, true);
    assert(block.querySelectorAll('.learning-paths-card').length === 3, 'Homepage shows topic collections');
    assert(block.textContent.includes('in any order'), 'Homepage explains independent browsing');
    assert(!/complete|continue path|learning path/i.test(block.textContent), 'Homepage has no curriculum or progress language');
    assert(new URL(block.querySelector('.learning-paths-card-action').href).searchParams.get('collection') === path.id, 'Homepage opens a collection route');
    block.remove();
    block = await learningBlock();
    assert(block.querySelector('h1, h2').textContent === 'Talk collections', 'Collection catalog uses the new framing');
    block.remove();

    route({ collection: path.id });
    block = await learningBlock();
    assert(block.querySelectorAll('.learning-paths-step').length === 3, 'A collection keeps its related talks');
    assert(block.querySelector('.learning-paths-steps').tagName === 'UL', 'Talks are not a numbered curriculum');
    assert(!block.querySelector('input, progress, .learning-paths-step-number, .learning-paths-continue'), 'Collections have no completion or sequential navigation');
    assert(block.querySelector('.learning-paths-speaker a').search.includes('speaker='), 'Speaker names link to their talks');
    const chosen = new URL(block.querySelectorAll('.learning-paths-step-title a')[2].href);
    assert(chosen.searchParams.get('talk') === path.steps[2].title, 'Any talk can be opened directly');
    assert(chosen.searchParams.get('collection') === path.id, 'Talk links retain collection context');
    assert(block.querySelector('.learning-paths-tools a').search.includes('q='), 'Collections keep related resources');
    block.remove();

    route({ collection: path.id, talk: path.steps[0].title });
    const talk = document.createElement('div');
    talk.className = 'recordings';
    fixture.append(talk);
    await decorateRecordings(talk);
    assert(talk.querySelector('.recordings-detail'), 'A talk route takes precedence over its collection');
    assert(talk.querySelector('.recordings-back').textContent.includes('collection'), 'Talks return to the collection');
    const context = talk.querySelector('.learning-paths-context');
    assert(!context.querySelector('button, .learning-paths-next'), 'Talk context has no completion or next-step controls');
    assert(new URL(context.querySelector('.learning-paths-card-action').href).searchParams.get('collection') === path.id, 'Talk context links back to all related talks');
    talk.remove();

    route({ path: path.id });
    block = await learningBlock();
    assert(block.querySelectorAll('.learning-paths-step').length === 3, 'Legacy path URLs open the same collection');
    block.remove();
    route({ path: path.id, talk: path.steps[0].title });
    const legacyTalk = document.createElement('div');
    legacyTalk.innerHTML = '<article class="recordings-detail"><a class="recordings-back">Back</a></article>';
    await addLearningContext(legacyTalk, rows);
    assert(legacyTalk.querySelector('.learning-paths-context'), 'Legacy talk URLs retain collection context');

    route({ path: 'missing-path' });
    block = await learningBlock();
    assert(block.querySelector('.learning-paths-notice'), 'An unknown collection explains the fallback');
    assert(block.querySelectorAll('.learning-paths-card').length === 3, 'Unknown collections fall back to the real catalog');
    block.remove();
    route({ path: path.id });
    block = await learningBlock([rows[0]]);
    assert(block.querySelectorAll('.learning-paths-step-title a').length === 1, 'Only available talks have links');
    assert(block.querySelectorAll('.learning-paths-step').length === 3, 'Unavailable talks remain visible');
    block.remove();
    block = await learningBlock([{ title: 'An unrelated recording' }]);
    assert(!block.querySelector('.learning-paths-step-title a'), 'A collection without available talks has no broken talk links');
    block.remove();

    Storage.prototype.getItem = function blockedGet(key) {
      if (key.startsWith(prefix)) throw new Error('Storage disabled');
      return originalGet.call(this, key);
    };
    Storage.prototype.setItem = function blockedSet(key, value) {
      if (key.startsWith(prefix)) throw new Error('Storage disabled');
      return originalSet.call(this, key, value);
    };
    block = await learningBlock();
    assert(block.querySelectorAll('.learning-paths-step').length === 3, 'Collections work without progress storage');
    assert(!block.textContent.includes('Progress'), 'Collections do not expose old progress state');
    block.remove();
    Storage.prototype.getItem = originalGet;
    Storage.prototype.setItem = originalSet;

    block = await learningBlock([]);
    assert(block.querySelector('button')?.textContent === 'Retry talk collections', 'Unavailable content offers recovery');
    block.querySelector('button').click();
    await wait(100);
    assert(block.querySelectorAll('.learning-paths-step').length === 3, 'Retry reloads the catalog');
    block.remove();

    const unrelated = document.createElement('div');
    unrelated.innerHTML = '<article class="recordings-detail"></article>';
    route({ path: path.id, talk: 'An unrelated talk' });
    await addLearningContext(unrelated, rows);
    assert(!unrelated.querySelector('.learning-paths-context'), 'Unrelated talks never claim collection membership');

    const events = document.createElement('div');
    events.className = 'events';
    fixture.append(events);
    await decorateEvents(events);
    await wait(100);
    const cards = [...events.querySelectorAll('.events-card')];
    const confirmed = cards.find((card) => card.textContent.includes('Confirmed future event'));
    const legacy = cards.find((card) => card.textContent.includes('Legacy wall time'));
    const past = cards.find((card) => card.textContent.includes(rows[0].title));
    const noEnd = cards.find((card) => card.textContent.includes('Future without duration'));
    assert(confirmed.querySelector('a[href="https://example.com/register"]'), 'Registration opens only the authored service');
    assert(confirmed.textContent.includes('Your time zone:'), 'Confirmed schedules identify the viewer zone');
    const calendar = confirmed.querySelector('details');
    calendar.querySelector('summary').click();
    assert(calendar.open, 'Calendar actions expand accessibly');
    const outlook = new URL(calendar.querySelector('a').href);
    assert(outlook.searchParams.get('startdt') === '2099-01-21T06:00:00.000Z', 'Outlook receives an absolute event instant');
    assert(!legacy.querySelector('details'), 'Legacy naive times cannot create misleading calendar entries');
    assert(legacy.textContent.includes('Time zone not provided'), 'Legacy times explain the missing zone');
    assert(!legacy.querySelector('a[href^="javascript:"]'), 'Unsafe registration links are rejected');
    assert(noEnd.textContent.includes('End time is not provided'), 'Missing duration is explicit');
    assert(!new URL(noEnd.querySelector('.events-calendar a').href).searchParams.has('enddt'), 'Outlook does not receive an invented end time');
    const recording = new URL(past.querySelector('.events-card-actions a').href);
    assert(recording.searchParams.get('talk') === rows[0].title, 'Past events resolve their exact recording');
    assert(past.querySelector('a[href="https://example.com/slides"]'), 'Past events expose available slides');
    const unmatched = cards.find((card) => card.textContent.includes(unmatchedTitle));
    const unmatchedLink = unmatched.querySelector('.events-card-actions a');
    assert(new URL(unmatchedLink.href).searchParams.get('talk') === unmatchedTitle, 'Past events without a catalog match use their exact encoded title');
    assert(unmatchedLink.textContent === 'Watch recording' && !unmatchedLink.target, 'Generated recording links open the internal talk page');
    ['Already started today', 'Currently live'].forEach((title) => {
      const card = cards.find((item) => item.textContent.includes(title));
      const watch = [...card.querySelectorAll('.events-card-actions a')]
        .find((link) => link.textContent === 'Watch recording');
      assert(new URL(watch.href).searchParams.get('talk') === title, 'A passed start time gets a recording link even on the same day');
      assert(card.querySelector('a[href^="https://example.com/"]'), 'Started events retain meeting access');
    });
    assert(![confirmed, legacy, noEnd]
      .some((card) => card.textContent.includes('Watch recording')), 'Future and undated events have no premature recording link');
    assert(undatedEvents.every((row) => !cards
      .some((card) => card.textContent.includes(row.title))), 'Missing, blank, zero and invalid dates are omitted from event cards');
    assert(cards.length === eventRows.length - undatedEvents.length, 'All dated events remain visible');
    assert(!events.textContent.includes('Date to be confirmed'), 'Undated events have no placeholder badge');
    const secondSlide = events.querySelectorAll('.events-carousel-slide')[1];
    assert(secondSlide.inert, 'New actions retain carousel focus isolation');
    pendingCatalog = new Promise((resolve) => { releaseCatalog = resolve; });
    const slow = document.createElement('div');
    slow.className = 'events';
    fixture.append(slow);
    await Promise.race([
      decorateEvents(slow),
      wait(500).then(() => { throw new Error('Event participation waited for recording discovery'); }),
    ]);
    assert(slow.querySelector('a[href="https://example.com/register"]'), 'A slow recording feed never blocks event participation');
    const catchUp = [...slow.querySelectorAll('.events-card')]
      .find((card) => card.textContent.includes(rows[0].title));
    const focused = catchUp.querySelector('.events-card-actions a');
    assert(new URL(focused.href).searchParams.get('talk') === rows[0].title, 'Past recording links exist before catalog discovery finishes');
    const catchUpSlide = Number(catchUp.closest('.events-carousel-slide').dataset.slideIndex);
    Array.from({ length: catchUpSlide })
      .forEach(() => slow.querySelector('.events-nav-next').click());
    await wait(700);
    focused.focus();
    releaseCatalog(Response.json({ data: rows }));
    await wait(100);
    assert(document.activeElement === focused && focused.isConnected, 'Background recording discovery does not remove a focused action');
    focused.blur();
    await wait(100);
    assert(new URL(catchUp.querySelector('.events-card-actions a').href).searchParams.get('talk') === rows[0].title, 'Recording links remain stable after catalog discovery');
    assert(catchUp.querySelector('a[href="https://example.com/slides"]'), 'Discovered slides appear after focus leaves');
    pendingCatalog = Promise.reject(new Error('Catalog unavailable'));
    pendingCatalog.catch(() => {});
    const failed = document.createElement('div');
    failed.className = 'events';
    fixture.append(failed);
    await decorateEvents(failed);
    await wait(100);
    const failedCard = [...failed.querySelectorAll('.events-card')]
      .find((card) => card.textContent.includes(unmatchedTitle));
    assert(new URL(failedCard.querySelector('.events-card-actions a').href).searchParams.get('talk') === unmatchedTitle, 'Catalog failure does not remove title-based recording links');
    eventRows = [
      { title: 'Excel date and time', dateTime: '46168.4791666667' },
      {
        title: 'Excel date only',
        dateTime: String(Date.UTC(2099, 0, 24) / 86400000 + 25569),
        meetingLink: 'https://example.com/date-only',
      },
      { title: 'GMT date', dateTime: 'Tue, 01 Dec 2026 00:00:00 GMT' },
      { title: 'Legacy date', dateTime: '09-09-2025' },
      ...undatedEvents,
    ];
    const sheetDates = document.createElement('div');
    sheetDates.className = 'events';
    fixture.append(sheetDates);
    await decorateEvents(sheetDates);
    const sheetCards = [...sheetDates.querySelectorAll('.events-card')];
    assert(sheetCards.length === 4, 'Real sheet date formats render while empty and invalid dates stay hidden');
    const dateOnly = sheetCards.find((card) => card.textContent.includes('Excel date only'));
    assert(!dateOnly.querySelector('.events-card-time-note'), 'Date-only cards omit missing-time labels');
    assert(!dateOnly.querySelector('.events-card-date').textContent.includes(':'), 'Date-only cards show only the authored date');
    assert(!dateOnly.querySelector('.events-calendar'), 'Date-only cards have no timed calendar export');
    assert(!dateOnly.textContent.includes('Time unconfirmed'), 'Date-only events have a normal upcoming badge');
    assert(/^In \d+ days$/.test(dateOnly.querySelector('.events-card-badge').textContent), 'Future date-only events show the date countdown');
    assert(!dateOnly.querySelector('.events-calendar-note'), 'Date-only events have no calendar confirmation warning');
    assert(dateOnly.querySelector('a[href="https://example.com/date-only"]'), 'Date-only events retain their meeting link');
    eventRows = undatedEvents;
    const undatedOnly = document.createElement('div');
    undatedOnly.className = 'events';
    fixture.append(undatedOnly);
    await decorateEvents(undatedOnly);
    assert(undatedOnly.querySelector('.events-empty'), 'An undated-only feed shows the normal empty state');
    assert(!undatedOnly.querySelector('.events-card, .events-carousel-wrapper, .events-no-upcoming-banner'), 'An undated-only feed has no empty carousel or misleading catch-up banner');
    return ['Topic collections, unordered browsing, legacy routes, recovery and talk context; event registration, timezone safety, calendar actions and catch-up links'];
  } finally {
    releaseCatalog?.(Response.json({ data: [] }));
    Storage.prototype.getItem = originalGet;
    Storage.prototype.setItem = originalSet;
    window.fetch = originalFetch;
    window.history.replaceState(null, '', originalURL);
    fixture.remove();
  }
}
