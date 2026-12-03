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
  const saved = LEARNING_PATHS.map((path) => {
    const key = `${prefix}${path.id}`;
    return [key, localStorage.getItem(key)];
  });
  saved.forEach(([key]) => localStorage.removeItem(key));
  const rows = LEARNING_PATHS.flatMap((path) => path.steps.map((step) => ({
    title: step.title,
    speaker: 'Preview speaker, Second preview speaker',
    date: '2026-01-21',
    recordinglink: 'https://example.com/recording',
    presentationlink: 'https://example.com/slides',
  })));
  let pendingCatalog;
  let releaseCatalog;
  const eventRows = [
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
      registrationLink: 'javascript:alert(1)',
      meetingLink: 'https://example.com/legacy-join',
    },
    { title: 'Future without duration', dateTime: '2099-01-23T11:30Z' },
    { title: rows[0].title, dateTime: '2026-01-01T11:30' },
    { title: 'Date still to be confirmed', dateTime: 'invalid' },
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
    history.replaceState(null, '', `/recordings?${new URLSearchParams(query)}`);
  };
  const learningBlock = async (data = rows) => {
    const block = document.createElement('div');
    block.className = 'learning-paths';
    block.learningPathsData = data;
    fixture.append(block);
    await decorateLearning(block);
    return block;
  };
  try {
    await Promise.all(['learning-paths', 'recordings', 'events']
      .map((name) => loadCSS(`/blocks/${name}/${name}.css`)));
    const path = LEARNING_PATHS[0];
    route({ path: path.id });
    let block = await learningBlock();
    assert(block.querySelectorAll('.learning-paths-step').length === 3, 'A path keeps its ordered curriculum');
    assert(getComputedStyle(block.querySelector('.learning-paths-reset')).display === 'none', 'Reset is hidden until progress exists');
    assert(block.querySelector('.learning-paths-speaker a').search.includes('speaker='), 'Speaker names link to their talks');
    block.querySelector('input').click();
    assert(block.querySelector('.learning-paths-count').textContent === '1 of 3 talks complete', 'Marking complete updates the count');
    block.remove();
    block = await learningBlock();
    assert(block.querySelector('input').checked, 'Completion survives a fresh render');
    const next = new URL(block.querySelector('.learning-paths-continue').href);
    assert(next.searchParams.get('talk') === path.steps[1].title, 'Continue opens the first incomplete talk');
    block.querySelector('.learning-paths-reset').click();
    assert(!block.querySelector('input').checked, 'Reset clears the path');
    assert(document.activeElement === block.querySelector('input'), 'Reset preserves a useful keyboard focus target');
    block.remove();

    route({ path: path.id, talk: path.steps[0].title });
    const talk = document.createElement('div');
    talk.className = 'recordings';
    fixture.append(talk);
    await decorateRecordings(talk);
    assert(talk.querySelector('.recordings-detail'), 'A talk route takes precedence over its path');
    assert(talk.querySelector('.recordings-back').textContent.includes('learning path'), 'Talks return to the learning path');
    const context = talk.querySelector('.learning-paths-context');
    context.querySelector('button').click();
    assert(context.querySelector('button').getAttribute('aria-pressed') === 'true', 'Talk completion is explicit and reversible');
    const nextTalk = new URL(context.querySelector('.learning-paths-next').href);
    assert(nextTalk.searchParams.get('talk') === path.steps[1].title, 'Next talk follows the authored order');
    assert(nextTalk.searchParams.get('path') === path.id, 'Next talk retains path context');
    talk.remove();

    route({ path: 'missing-path' });
    block = await learningBlock();
    assert(block.querySelector('.learning-paths-notice'), 'An unknown path explains the fallback');
    assert(block.querySelectorAll('.learning-paths-card').length === 3, 'Unknown paths fall back to the real catalog');
    block.remove();
    route({ path: path.id });
    block = await learningBlock([rows[0]]);
    assert(block.querySelectorAll('input:disabled').length === 2, 'Missing talks stay visible but cannot be newly completed');
    assert(block.querySelector('.learning-paths-continue').textContent === 'Review path', 'Completed available content is reviewed rather than presented as unfinished');
    block.remove();
    block = await learningBlock([{ title: 'An unrelated recording' }]);
    assert(getComputedStyle(block.querySelector('.learning-paths-continue')).display === 'none', 'A path without available talks has no broken Start link');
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
    block.querySelector('input').click();
    assert(block.querySelector('.learning-paths-count').textContent === '1 of 3 talks complete', 'Unavailable storage does not prevent completion on this page');
    assert(block.textContent.includes('Changes last on this page only'), 'Blocked storage has honest persistence messaging');
    block.remove();
    Storage.prototype.getItem = originalGet;
    Storage.prototype.setItem = originalSet;

    block = await learningBlock([]);
    assert(block.querySelector('button')?.textContent === 'Retry learning paths', 'Unavailable content offers recovery');
    block.querySelector('button').click();
    await wait(100);
    assert(block.querySelectorAll('.learning-paths-step').length === 3, 'Retry reloads the catalog');
    block.remove();

    const unrelated = document.createElement('div');
    unrelated.innerHTML = '<article class="recordings-detail"></article>';
    route({ path: path.id, talk: 'An unrelated talk' });
    await addLearningContext(unrelated, rows);
    assert(!unrelated.querySelector('.learning-paths-context'), 'Unrelated talks never claim curriculum membership');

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
    const unscheduled = cards.find((card) => card.textContent.includes('Date still to be confirmed'));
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
    assert(unscheduled.textContent.includes('Date to be confirmed'), 'An invalid date is not labeled as a past event');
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
    slow.querySelector('.events-nav-next').click();
    await wait(700);
    focused.focus();
    releaseCatalog(Response.json({ data: rows }));
    await wait(100);
    assert(document.activeElement === focused && focused.isConnected, 'Background recording discovery does not remove a focused action');
    focused.blur();
    await wait(100);
    assert(new URL(catchUp.querySelector('.events-card-actions a').href).searchParams.get('talk') === rows[0].title, 'Catch-up links resolve after focus leaves');
    return ['Curated path routing, completion, recovery, storage fallback and talk context; event registration, timezone safety, calendar actions and catch-up links'];
  } finally {
    releaseCatalog?.(Response.json({ data: [] }));
    Storage.prototype.getItem = originalGet;
    Storage.prototype.setItem = originalSet;
    window.fetch = originalFetch;
    history.replaceState(null, '', originalURL);
    saved.forEach(([key, value]) => {
      if (value === null) localStorage.removeItem(key);
      else localStorage.setItem(key, value);
    });
    fixture.remove();
  }
}
