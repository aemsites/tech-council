import decorateCommunities from '../blocks/communities-card-list/communities-card-list.js';
import decorateHero from '../blocks/hero-quote/hero-quote.js';
import decorateFooter from '../blocks/footer/footer.js';
import decorateEvents from '../blocks/events/events.js';
import decorateIconCards from '../blocks/icon-cards/icon-cards.js';
import decorateFjsearch from '../blocks/fjsearch/fjsearch.js';
import { decorateMain } from '../scripts/scripts.js';
import { loadCSS } from '../scripts/aem.js';
import initMotion from '../scripts/motion.js';

// Run in disposable / and /recordings preview tabs, with normal and reduced motion:
// await (await import('/tests/ui-blocks.browser.js')).default()
export default async function testUIBlocks() {
  const assert = (condition, message) => {
    if (!condition) throw new Error(message);
  };
  const wait = (ms) => new Promise((resolve) => { setTimeout(resolve, ms); });
  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const originalFetch = window.fetch;
  const originalSetInterval = window.setInterval;
  const originalClearInterval = window.clearInterval;
  const timers = new Map();
  const fixture = document.createElement('div');
  fixture.style.cssText = 'position:fixed;inset:100px 24px auto;max-height:70vh;overflow:auto;background:white';
  document.body.append(fixture);
  const existingFooterMeta = document.querySelector('meta[name="footer"]');
  const footerMeta = existingFooterMeta || document.createElement('meta');
  const footerContent = footerMeta.content;
  footerMeta.name = 'footer';
  footerMeta.content = '/tests/missing-footer';
  if (!existingFooterMeta) document.head.append(footerMeta);
  let footerAvailable = false;
  let stopMotion;
  window.fetch = async (input, options) => {
    const url = new URL(input, window.location.origin);
    if (url.pathname === '/tests/missing-footer.plain.html') {
      return footerAvailable
        ? new Response('<div><p>Fixture footer</p></div>')
        : new Response(null, { status: 404 });
    }
    if (url.pathname === '/forms/events-form/events.json') {
      return Response.json({
        data: Array.from({ length: 4 }, (_, i) => ({
          title: `Fixture event ${i + 1}`,
          datetime: '2099-01-01T10:00:00',
          meetinglink: 'https://example.com/meeting',
        })),
      });
    }
    return originalFetch(input, options);
  };
  window.setInterval = (callback, delay, ...args) => {
    const id = originalSetInterval(callback, delay, ...args);
    if (delay === 6000) timers.set(id, callback);
    return id;
  };
  window.clearInterval = (id) => {
    timers.delete(id);
    originalClearInterval(id);
  };
  try {
    await Promise.all(['communities-card-list', 'hero-quote', 'events', 'icon-cards']
      .map((name) => loadCSS(`/blocks/${name}/${name}.css`)));
    assert(document.querySelectorAll('body > main h1').length === 1, 'The page exposes one main heading');
    const account = document.querySelector('.nav-account .nav-tool-button');
    if (account?.textContent.trim()) {
      assert(account.getAttribute('aria-label').includes(account.textContent.trim()), 'Account name includes its visible initials');
    }
    if (window.location.pathname === '/') {
      let gap = 24;
      if (window.innerWidth >= 600) gap = 32;
      if (window.innerWidth >= 900) gap = 40;
      const panels = [...document.querySelectorAll('main > .hero-quote-container ~ .section > div')]
        .filter((panel) => panel.getBoundingClientRect().height > 0);
      panels.slice(1).forEach((panel, index) => {
        const previous = panels[index];
        const previousBottom = previous.getBoundingClientRect().bottom;
        const actualGap = panel.getBoundingClientRect().top - previousBottom;
        if (panel.matches('.section-heading-wrapper')) {
          assert(actualGap >= gap - 1, 'Homepage panels have responsive breathing room');
        } else if (previous.matches('.section-heading-wrapper')) {
          assert(actualGap <= 8, 'Section headings stay attached to their content');
        }
      });
    }
    const authored = document.createElement('main');
    authored.innerHTML = '<div><div class="fjsearch"> </div><div class="fjsearch"><p>Authored content</p></div></div>';
    decorateMain(authored);
    assert(authored.querySelectorAll('.fjsearch').length === 2, 'The FluffyJaws block remains available for decoration');
    const [emptyFjsearch, authoredFjsearch] = authored.querySelectorAll('.fjsearch');
    decorateFjsearch(emptyFjsearch);
    decorateFjsearch(authoredFjsearch);
    assert(emptyFjsearch.querySelector('a')?.href === 'https://fluffyjaws.adobe.com/fp/techcouncil', 'The empty block links to the Tech Council FluffyPack');
    assert(!authoredFjsearch.querySelector('a'), 'Existing authored block content is not replaced');
    assert(authored.textContent.includes('Authored content'), 'Authored search content is not discarded');

    const iconCards = document.createElement('div');
    iconCards.className = 'icon-cards block';
    iconCards.innerHTML = '<div><div></div><div><h3>Collaboration fixture</h3></div></div>';
    fixture.append(iconCards);
    await decorateIconCards(iconCards);
    const iconRail = iconCards.querySelector('ul');
    const railScrolls = [];
    Object.defineProperties(iconRail, {
      clientWidth: { value: 300 },
      scrollWidth: { value: 900 },
      scrollLeft: { value: 0, writable: true },
    });
    iconRail.scrollTo = (options) => railScrolls.push(['to', options]);
    iconRail.scrollBy = (options) => railScrolls.push(['by', options]);
    const previousIcon = iconCards.querySelector('.icon-cards-nav-prev');
    const nextIcon = iconCards.querySelector('.icon-cards-nav-next');
    previousIcon.click();
    iconRail.scrollLeft = 300;
    previousIcon.click();
    iconRail.scrollLeft = 0;
    nextIcon.click();
    iconRail.scrollLeft = 600;
    nextIcon.click();
    assert(railScrolls.length === 4 && railScrolls.every(([, options]) => options.behavior === (reduced ? 'instant' : 'smooth')), 'All collaboration arrow paths honor the current motion preference');
    assert(railScrolls.map(([method, options]) => `${method}:${options.left}`).join(',') === 'to:600,by:-300,by:300,to:0', 'Collaboration arrows preserve paging and edge wrapping');

    const sidebar = document.querySelector('main .recordings-sidebar');
    if (sidebar && window.innerWidth > 768) {
      assert(sidebar.getBoundingClientRect().height < window.innerHeight, 'Desktop filter rail fits the viewport');
      assert(sidebar.getBoundingClientRect().bottom <= window.innerHeight, 'The entire rail is reachable at the top of the page');
      assert(getComputedStyle(sidebar).overflowY === 'auto', 'The rail can scroll independently');
      const tags = sidebar.querySelector('.recordings-tag-options');
      assert(tags.clientHeight > 0 && tags.clientHeight <= window.innerHeight * 0.4, 'Tags have a bounded height');
      assert(getComputedStyle(tags).overflowY === 'auto', 'Tags have their own scrollbar');
      if (tags.scrollHeight > tags.clientHeight) {
        const railScroll = sidebar.scrollTop;
        tags.scrollTop = tags.scrollHeight;
        assert(tags.scrollTop > 0, 'The full tag list remains scrollable');
        assert(sidebar.scrollTop === railScroll, 'Scrolling tags does not move the other filters');
        tags.scrollTop = 0;
      }
    }

    const community = document.createElement('div');
    community.className = 'communities-card-list block';
    community.innerHTML = `
      <div><div>Add Community Link</div><div><a href="/communities/new-community?source=test">Propose</a></div></div>
      <div><div><a href="/communities/test">Linked community</a></div>
        <div><ul><li>First lead</li><li>Second lead</li><li></li></ul>
          <p>Full authored description stays available.</p>
          <p><a href="https://example.com/wiki">Community wiki</a></p></div></div>
      <div><div>Slack community</div><div>
        <p><a href="https://adobe.slack.com/archives/test">community-test</a></p>
        <p><a href="https://example.com/guide">Community guide</a></p></div></div>
      <div><div>Unsafe link</div><div><p><a href="javascript:alert(1)">Unsafe</a></p></div></div>`;
    fixture.append(community);
    await decorateCommunities(community);
    const cards = community.querySelectorAll('.communities-card-list-card');
    assert(cards.length === 3, 'Configuration and proposal are not community cards');
    assert(cards[0].querySelector('h3 a')?.getAttribute('href') === '/communities/test', 'Authored name links stay clickable');
    assert(cards[0].querySelectorAll('.communities-card-list-leads li').length === 2, 'Only nonempty authored leads are rendered');
    assert(cards[0].querySelector('a[href="https://example.com/wiki"]')?.textContent.includes('Community wiki'), 'A lone wiki link is not mislabeled as Slack');
    assert(cards[1].querySelector('a[href^="https://adobe.slack.com/"]')?.textContent.includes('#community-test'), 'Slack links are recognized independently of order');
    assert(cards[1].querySelector('a[href="https://example.com/guide"]')?.textContent.includes('Community guide'), 'Generic links remain available alongside Slack');
    assert(!cards[2].querySelector('a'), 'Unsafe URLs do not become links');
    const about = cards[0].querySelector('details');
    about.querySelector('summary').click();
    assert(about.open && about.textContent.includes('Full authored description stays available.'), 'The complete description can be expanded');
    const proposal = community.querySelector('.communities-card-list-add-btn');
    assert(proposal.getAttribute('href') === '/communities/new-community?source=test', 'The proposal honors its configured URL');
    assert(!community.querySelector('.communities-card-list-grid .communities-card-list-add'), 'Proposal does not leave an orphan grid card');
    stopMotion = initMotion(community);
    await wait(60);
    assert(reduced ? !cards[0].getAnimations().length : cards[0].getAnimations().length > 0, 'Community entrance respects motion preference');
    stopMotion();
    community.remove();

    const footer = document.createElement('div');
    await decorateFooter(footer);
    assert(footer.hidden && !footer.children.length, 'A missing footer fails gracefully without an empty panel');
    footerAvailable = true;
    await decorateFooter(footer);
    assert(!footer.hidden && footer.textContent.includes('Fixture footer'), 'An available footer renders normally');

    const single = document.createElement('div');
    single.innerHTML = '<div><div><h2>One highlight</h2></div></div>';
    fixture.append(single);
    decorateHero(single);
    await wait(60);
    assert(timers.size === 0 && !single.querySelector('button'), 'A single highlight needs neither timer nor controls');
    single.remove();
    const hero = document.createElement('div');
    hero.className = 'hero-quote';
    hero.innerHTML = '<div><div><p><a href="#first">First highlight</a></p></div></div><div><div><p><a href="#second">Second highlight</a></p></div></div>';
    fixture.append(hero);
    decorateHero(hero);
    await wait(100);
    const slides = hero.querySelectorAll('.hero-quote-slide');
    assert(!slides[0].inert && slides[1].inert, 'Hidden highlights are inert');
    slides[1].querySelector('a').focus();
    assert(document.activeElement !== slides[1].querySelector('a'), 'An invisible highlight cannot receive keyboard focus');
    if (reduced) assert(timers.size === 0, 'Reduced motion never autoplays highlights');
    else {
      assert(timers.size === 1, 'Visible multi-highlight carousel retains autoplay');
      [...timers.values()][0]();
      assert(slides[1].classList.contains('active'), 'Autoplay advances the visible highlight');
      hero.querySelector('button[aria-label="Pause automatic highlights"]').click();
      assert(timers.size === 0, 'Pause stops automatic changes');
      const play = hero.querySelector('button[aria-label="Play automatic highlights"]');
      play.focus();
      play.click();
      assert(timers.size === 1, 'Explicit Play restarts rotation while its control still has focus');
      play.click();
      assert(timers.size === 0, 'Rotation can be paused again after resuming');
    }
    const next = hero.querySelector('button[aria-label="Next highlight"]');
    next.focus();
    const before = [...slides].findIndex((slide) => !slide.inert);
    next.click();
    assert(!slides[(before + 1) % slides.length].inert, 'Manual highlight navigation works with either motion preference');
    assert(timers.size === 0, 'Keyboard/manual interaction does not restart autoplay');
    hero.remove();

    const events = document.createElement('div');
    events.className = 'events';
    fixture.append(events);
    await decorateEvents(events);
    const eventSlides = events.querySelectorAll('.events-carousel-slide');
    assert(eventSlides.length === 2 && eventSlides[1].inert, 'Off-screen event slides are inert');
    assert(events.querySelector('.events-card').parentElement.tagName === 'UL', 'Event cards have a semantic list parent');
    eventSlides[1].querySelector('a').focus();
    assert(document.activeElement !== eventSlides[1].querySelector('a'), 'Off-screen event links cannot steal focus');
    events.querySelector('.events-nav-next').click();
    await wait(700);
    assert(!eventSlides[1].inert && eventSlides[0].inert, 'Event navigation activates only the visible slide');
    assert(
      getComputedStyle(eventSlides[1].querySelector('.events-card')).opacity === '1',
      'Loaded event cards remain visible with normal and reduced motion',
    );
    assert(events.querySelector('[role="status"]').textContent === 'Slide 2 of 2', 'Event navigation announces its position');
    return ['Community content, links, layout and motion; filter rail bounds; footer fallback; accessible highlight and event carousels'];
  } finally {
    stopMotion?.();
    timers.forEach((_, id) => originalClearInterval(id));
    window.setInterval = originalSetInterval;
    window.clearInterval = originalClearInterval;
    window.fetch = originalFetch;
    if (existingFooterMeta) footerMeta.content = footerContent;
    else footerMeta.remove();
    fixture.remove();
  }
}
