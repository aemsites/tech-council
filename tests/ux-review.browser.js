import decorateHeader from '../blocks/header/header.js';
import decorateTools from '../blocks/tools/tools.js';
import decorateRecordings from '../blocks/recordings/recordings.js';
import decorateCommunities from '../blocks/communities-card-list/communities-card-list.js';
import decorateHeading from '../blocks/section-heading/section-heading.js';
import { createForm, generateFormRendition, ensureFormPageHeading } from '../blocks/form/form.js';
import { handleSubmit } from '../blocks/form/submit.js';
import { loadCSS } from '../scripts/aem.js';

// Run in a disposable preview tab at 1440/1920px desktop and 375px mobile:
// await (await import('/tests/ux-review.browser.js')).default()
// Repeat with prefers-reduced-motion: reduce. All submissions below are intercepted.
export default async function testUXReview() {
  const assert = (condition, message) => {
    if (!condition) throw new Error(message);
  };
  const contrast = (foreground, background) => {
    const luminance = (color) => color.match(/[\d.]+/g).slice(0, 3)
      .map(Number).map((value) => {
        const channel = value / 255;
        return channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4;
      })
      .reduce((sum, channel, index) => sum + channel * [0.2126, 0.7152, 0.0722][index], 0);
    const values = [luminance(foreground), luminance(background)].sort((a, b) => b - a);
    return (values[0] + 0.05) / (values[1] + 0.05);
  };
  const wait = (ms = 0) => new Promise((resolve) => { setTimeout(resolve, ms); });
  const originalFetch = window.fetch;
  const originalURL = window.location.href;
  const originalHeader = document.querySelector('body > header');
  const main = document.querySelector('main');
  const mainAttributes = ['id', 'tabindex', 'style'].map((name) => [name, main.getAttribute(name)]);
  const originalOverflow = document.body.style.overflowY;
  const originalScroll = window.scrollY;
  const originalScrollIntoView = Element.prototype.scrollIntoView;
  const scrollCalls = [];
  Element.prototype.scrollIntoView = function captureScroll(options) {
    scrollCalls.push(options);
    originalScrollIntoView.call(this, options);
  };
  const originalNavMeta = document.querySelector('meta[name="nav"]');
  const navMeta = originalNavMeta || document.createElement('meta');
  const originalNavContent = navMeta.content;
  const fixture = document.createElement('div');
  fixture.className = 'section';
  const widgetMarker = document.createElement('div');
  widgetMarker.className = 'section hero-quote-container doc-search-container';
  const header = document.createElement('header');
  const headerBlock = document.createElement('div');
  header.append(headerBlock);
  originalHeader?.replaceWith(header);
  if (!header.isConnected) document.body.prepend(header);
  main.append(widgetMarker, fixture);
  navMeta.name = 'nav';
  navMeta.content = '/tests/ux-nav';
  if (!originalNavMeta) document.head.append(navMeta);
  let signedOut = true;
  let resolvePost;
  let rejectPost;
  let postCount = 0;
  let lastPayload;
  window.fetch = async (input, options) => {
    if (options?.method?.toUpperCase() === 'POST') {
      postCount += 1;
      lastPayload = JSON.parse(options.body);
      return new Promise((resolve, reject) => {
        resolvePost = resolve;
        rejectPost = reject;
      });
    }
    const url = new URL(input, window.location.origin);
    if (url.pathname === '/tests/ux-nav.plain.html') {
      return new Response('<div><p><a href="/">Tech Council</a></p></div><div><ul><li><a href="/resources">Resources</a></li><li><a href="/recordings">Recordings</a></li></ul></div><div></div>');
    }
    if (url.pathname === '/api/me') {
      return signedOut ? new Response(null, { status: 401 })
        : Response.json({ name: 'Test Preview', email: 'test.preview@example.com' });
    }
    if (url.pathname === '/tests/ux-tools.json') {
      return Response.json({
        data: [
          { title: 'Review App', description: 'Fixture resource', type: 'App' },
          { title: 'Review Skill', description: 'Fixture skill', type: 'Skill' },
          { title: 'Review Agent', description: 'Fixture agent', type: 'Agent' },
        ],
      });
    }
    if (url.pathname === '/forms/recording-form/recordings.json') {
      return Response.json({ data: [{ title: 'Fixture recording', speaker: 'Test speaker' }] });
    }
    if (url.pathname === '/api/likes') return new Response(null, { status: 404 });
    return originalFetch(input, options);
  };
  try {
    await Promise.all(['header', 'tools', 'recordings', 'form', 'hero-quote',
      'section-heading', 'communities-card-list', 'content-ai-search']
      .map((name) => loadCSS(`/blocks/${name}/${name}.css`)));
    main.removeAttribute('id');
    await decorateHeader(headerBlock);
    await wait();
    const skip = header.querySelector('.skip-link');
    assert(header.querySelectorAll('.skip-link').length === 1, 'Exactly one skip link survives rendering');
    assert(header.querySelector('a, button') === skip, 'Skip link is the first header control');
    assert(skip.hash === `#${main.id}` && main.id, 'Skip link targets the actual main');
    skip.focus();
    await wait(220);
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    assert(
      !reduced || parseFloat(getComputedStyle(skip).transitionDuration) <= 0.001,
      'Reduced motion disables skip-link animation',
    );
    const skipBounds = skip.getBoundingClientRect();
    assert(skipBounds.top >= -1, `Focused skip link is visible (top: ${skipBounds.top})`);
    assert(
      document.elementFromPoint(skipBounds.left + 5, skipBounds.top + 5) === skip,
      'Focused skip link appears above the fixed navigation',
    );
    skip.click();
    assert(document.activeElement === main, 'Skip activation transfers keyboard focus to main');
    assert(
      main.getBoundingClientRect().top >= header.querySelector('.nav-wrapper')
        .getBoundingClientRect().bottom - 1,
      'Skip target is not obscured by the sticky header',
    );
    const checkTarget = (element, label) => {
      const bounds = element.getBoundingClientRect();
      assert(bounds.width >= 44 && bounds.height >= 44, `${label} has a 44px hit area`);
      assert(bounds.left >= 0 && bounds.right <= window.innerWidth, `${label} fits the viewport`);
    };
    if (window.innerWidth < 900) {
      const hamburger = header.querySelector('.nav-hamburger button');
      checkTarget(hamburger, 'Mobile menu');
      checkTarget(header.querySelector('.nav-signin'), 'Mobile sign in');
      assert(document.documentElement.scrollWidth <= window.innerWidth, 'Mobile shell does not overflow');
      hamburger.focus();
      hamburger.click();
      window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', code: 'Escape' }));
      assert(header.querySelector('nav').getAttribute('aria-expanded') === 'false', 'Escape closes mobile menu');
      assert(document.activeElement === hamburger, 'Mobile Escape restores menu-button focus');
    }
    signedOut = false;
    main.id = 'ux-authored-main';
    await decorateHeader(headerBlock);
    await wait();
    assert(header.querySelector('.skip-link').hash === '#ux-authored-main', 'Authored main IDs are retained');
    assert(header.querySelectorAll('.skip-link').length === 1, 'Rerender does not duplicate skip links');
    const account = header.querySelector('.nav-account .nav-tool-button');
    if (window.innerWidth < 900) checkTarget(account, 'Mobile account');
    account.click();
    account.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    assert(account.getAttribute('aria-expanded') === 'false', 'Account Escape closes the popover');
    assert(document.activeElement === account, 'Account Escape restores focus');
    if (window.innerWidth < 900) {
      assert(document.documentElement.scrollWidth <= window.innerWidth, 'Signed-in mobile shell does not overflow');
    }

    const field = (id, fieldType = 'text', extra = {}) => ({
      id, name: id, fieldType, label: { value: id }, ...extra,
    });
    const definition = {
      action: '/tests/ux-submit',
      items: [
        field('ux-firstname', 'text', { name: 'firstName', required: true, description: '<em>Authored help</em>' }),
        field('ux-lastname', 'text', { name: 'lastName' }),
        field('ux-email', 'email', { name: 'email', required: true }),
        field('ux-choice', 'radio-group', {
          required: true, enum: ['one', 'two'], properties: {},
        }),
        field('ux-checks', 'checkbox-group', {
          required: true, enum: ['one', 'two'], properties: {},
        }),
        field('ux-submit', 'button', { buttonType: 'submit', label: { value: 'Send fixture' } }),
      ],
    };
    const { form } = await createForm(definition, null, 'sheet');
    const formContainer = document.createElement('div');
    formContainer.className = 'form-wrapper';
    const formHost = document.createElement('div');
    const formBlock = document.createElement('div');
    formBlock.className = 'form';
    fixture.append(formHost);
    formHost.append(formContainer);
    formContainer.append(formBlock);
    formBlock.append(form);
    if (window.innerWidth >= 900) {
      assert(parseFloat(getComputedStyle(formContainer).paddingTop) === 24, 'Direct flat-form fixtures receive compact desktop padding');
    }
    const sourceRow = document.createElement('div');
    const sourceCell = document.createElement('div');
    const sourceParagraph = document.createElement('p');
    sourceRow.append(sourceCell);
    sourceCell.append(sourceParagraph);
    sourceParagraph.append(form);
    formBlock.append(sourceRow);
    if (window.innerWidth >= 900) {
      assert(parseFloat(getComputedStyle(formContainer).paddingTop) === 24, 'Real authored nested forms receive compact desktop padding');
    }
    const headingFixture = document.createElement('main');
    const savedTitle = document.title;
    document.body.append(headingFixture);
    try {
      headingFixture.innerHTML = '<div class="form-wrapper"><div class="form"><div><div><p></p></div></div></div></div>';
      const headingForm = document.createElement('form');
      await generateFormRendition({ items: [field('ux-heading-field')] }, headingForm, 'ux-heading');
      headingFixture.querySelector('p').append(headingForm);
      const headingBlock = headingFixture.querySelector('.form');
      document.title = 'Feedback | Tech Council';
      ensureFormPageHeading(headingBlock, headingForm);
      const formTitle = headingFixture.querySelector('h1');
      const titleBounds = formTitle?.getBoundingClientRect();
      assert(formTitle?.textContent === 'Feedback' && titleBounds.width > 2 && titleBounds.height > 2, 'Anonymous nested forms gain a visible authored page title');
      ensureFormPageHeading(headingBlock, headingForm);
      assert(headingFixture.querySelectorAll('h1').length === 1, 'Visible form titles are not duplicated');
      formTitle.className = 'visually-hidden';
      document.title = 'Add a Tool | Tech Council';
      ensureFormPageHeading(headingBlock, headingForm);
      assert(formTitle.textContent === 'Add a Tool' && !formTitle.classList.contains('visually-hidden'), 'Generated hidden titles are reused as visible form titles');
      formTitle.remove();
      const heroTitle = document.createElement('h2');
      heroTitle.textContent = 'Existing speaker or proposal title';
      headingFixture.prepend(heroTitle);
      ensureFormPageHeading(headingBlock, headingForm);
      assert(!headingFixture.querySelector('h1'), 'Forms with an existing visible hero title keep it without a duplicate');
      heroTitle.remove();
      const speakerHero = document.createElement('div');
      speakerHero.className = 'hero-quote';
      speakerHero.innerHTML = '<p class="hero-quote-quotation">Lead the Conversation</p>';
      headingFixture.prepend(speakerHero);
      ensureFormPageHeading(headingBlock, headingForm);
      assert(!headingFixture.querySelector('h1'), 'Speaker hero quotations do not acquire a redundant form-panel title');
      const hiddenTitle = document.createElement('h1');
      hiddenTitle.className = 'visually-hidden';
      hiddenTitle.textContent = 'Call For Speaker';
      headingFixture.prepend(hiddenTitle);
      ensureFormPageHeading(headingBlock, headingForm);
      assert(hiddenTitle.classList.contains('visually-hidden') && !headingFixture.querySelector('.form-page-title'), 'Speaker hero context preserves the existing hidden page H1 without exposing a duplicate title');
    } finally {
      headingFixture.remove();
      document.title = savedTitle;
    }
    const first = form.querySelector('#ux-firstname');
    const email = form.querySelector('#ux-email');
    const last = form.querySelector('#ux-lastname');
    assert(first.autocomplete === 'given-name' && last.autocomplete === 'family-name', 'Personal name fields expose semantic autocomplete');
    assert(email.autocomplete === 'email', 'Personal email exposes semantic autocomplete');
    const firstBounds = first.getBoundingClientRect();
    const lastBounds = last.getBoundingClientRect();
    if (window.innerWidth >= 900) {
      assert(Math.abs(firstBounds.top - lastBounds.top) < 1, 'Desktop personal names share a row');
      assert(firstBounds.height >= 44 && lastBounds.height >= 44, 'Compact form controls retain accessible hit areas');
      assert(parseFloat(getComputedStyle(form).rowGap) <= 16, 'Desktop flat forms use compact field spacing');
    } else {
      assert(lastBounds.top > firstBounds.bottom, 'Mobile personal names remain stacked');
    }
    const button = form.querySelector('button');
    const radios = [...form.querySelectorAll('input[type="radio"]')];
    const checks = [...form.querySelectorAll('input[type="checkbox"]')];
    first.setAttribute('aria-describedby', `${first.id}-description ux-extra-help`);
    const extraHelp = document.createElement('span');
    extraHelp.id = 'ux-extra-help';
    extraHelp.hidden = true;
    fixture.append(extraHelp);
    const submit = () => handleSubmit({ preventDefault() {}, submitter: button }, form);
    await submit();
    assert(postCount === 0 && !button.disabled, 'Invalid submission never starts or disables the button');
    assert(document.activeElement === first, 'Empty submission focuses the first invalid input');
    assert(scrollCalls.at(-1)?.behavior === (reduced ? 'instant' : 'smooth'), 'Invalid-field scrolling respects reduced motion');
    const error = first.closest('.field-wrapper').querySelector('.field-error');
    assert(first.getAttribute('aria-invalid') === 'true', 'Invalid fields expose their state');
    assert(first.getAttribute('aria-describedby').split(' ').includes(error.id), 'Error is associated with its field');
    assert(form.querySelector(`#${first.id}-description em`), 'Authored help remains intact');
    [radios, checks].forEach((group) => {
      const ids = group.map((input) => input.getAttribute('aria-describedby'));
      assert(group.every((input) => input.getAttribute('aria-invalid') === 'true'), 'Every grouped control exposes invalid state');
      assert(ids[0] && ids.every((id) => id === ids[0]), 'Grouped controls share their error description');
    });
    first.value = 'Fixture';
    first.dispatchEvent(new Event('change', { bubbles: true }));
    assert(!first.hasAttribute('aria-invalid') && !error.isConnected, 'Correcting a field clears its error state');
    assert(
      first.getAttribute('aria-describedby') === `${first.id}-description ux-extra-help`,
      'Recovery preserves all pre-existing description IDs',
    );
    ['ui+review@example.com', 'user@long-domain.technology'].forEach((value) => {
      email.value = value;
      assert(email.validity.valid, `Native email validation accepts ${value}`);
    });
    email.value = 'not-an-email';
    assert(!email.validity.valid, 'Native email validation rejects invalid email');
    email.value = 'ui+review@example.com';
    email.dispatchEvent(new Event('change', { bubbles: true }));
    [radios, checks].forEach((group) => {
      group[1].checked = true;
      group[1].dispatchEvent(new Event('change', { bubbles: true }));
      assert(group.every((input) => !input.hasAttribute('aria-invalid')), 'Grouped recovery clears every control');
      assert(group.every((input) => !input.hasAttribute('aria-describedby')), 'Grouped recovery removes only generated descriptions');
    });
    const constrained = document.createElement('form');
    await generateFormRendition({
      items: [
        field('ux-constrained', 'email', { pattern: '.+@example\\.com' }),
        field('firstName', 'text', { autoComplete: 'off', properties: { colspan: 8 } }),
        field('lastName'),
        field('fullName'),
        field('leadFullName'),
        field('leadEmail', 'email'),
        field('ux-lead-override', 'email', { name: 'leadEmail', autoComplete: 'off' }),
        field('search', 'search'),
        field('topic'),
        field('commitment', 'checkbox', { enum: ['yes'], label: { value: 'I can commit to this proposal.' } }),
      ],
    }, constrained, 'ux-constraints');
    fixture.append(constrained);
    const constrainedEmail = constrained.querySelector('input');
    constrainedEmail.value = 'person@other.com';
    assert(constrainedEmail.validity.patternMismatch, 'An explicit authored email pattern is preserved');
    constrainedEmail.value = 'person@example.com';
    assert(constrainedEmail.validity.valid, 'Email matching the authored constraint is valid');
    assert(constrained.querySelector('[name="firstName"]').autocomplete === 'off', 'Explicit authored autocomplete is retained');
    assert(constrained.querySelector('[name="fullName"]').autocomplete === 'name', 'Full names expose name autocomplete');
    assert(constrained.querySelector('[name="leadFullName"]').autocomplete === 'name', 'Known proposal lead names expose name autocomplete');
    assert(constrained.querySelector('[name="leadEmail"]').autocomplete === 'email', 'Known proposal lead emails expose email autocomplete');
    assert(constrained.querySelector('#ux-lead-override').autocomplete === 'off', 'Proposal lead autocomplete honors explicit authored choices');
    assert(constrained.querySelector('[name="search"]').autocomplete === 'off', 'Search autocomplete stays disabled');
    assert(constrained.querySelector('[name="topic"]').autocomplete === 'off', 'Other text fields do not acquire personal autocomplete');
    assert(!constrained.querySelector('.personal-name-pair'), 'Authored column widths prevent automatic name pairing');
    const commitment = constrained.querySelector('[data-id="commitment"] label');
    formBlock.append(constrained);
    assert(contrast(getComputedStyle(commitment).color, getComputedStyle(formContainer).backgroundColor) >= 4.5, 'Commitment text meets normal-text AA contrast');
    const panelForm = document.createElement('form');
    await generateFormRendition({
      items: [field('ux-panel', 'panel', { items: [field('firstName'), field('lastName')] })],
    }, panelForm, 'ux-panel');
    assert(!panelForm.classList.contains('desktop-compact') && !panelForm.querySelector('.personal-name-pair'), 'Panel layouts are excluded from flat-form density changes');
    const pending = submit();
    await wait();
    assert(form.getAttribute('aria-busy') === 'true' && button.disabled, 'Valid requests expose busy state and disable submit');
    assert(button.textContent === 'Submitting…', 'Pending button announces its action');
    assert(formContainer.querySelector('.pending-message[role="status"]'), 'Pending feedback has a live status outside the busy form');
    await submit();
    assert(postCount === 1, 'Repeated pending submission does not send duplicate requests');
    assert(lastPayload.data.email === email.value, 'Request payload retains entered field values');
    resolvePost(new Response('Fixture unavailable', { status: 503 }));
    await pending;
    const failure = form.querySelector('.error-message');
    assert(failure?.getAttribute('role') === 'alert', 'Failure is announced accessibly');
    assert(document.activeElement === failure, 'Failure receives focus');
    assert(scrollCalls.at(-1)?.behavior === (reduced ? 'instant' : 'smooth'), 'Feedback scrolling respects reduced motion');
    assert(failure.textContent.includes('try again'), 'Failure provides retry guidance');
    assert(first.value === 'Fixture' && email.value === 'ui+review@example.com', 'Failure retains all entered data');
    assert(!button.disabled && button.textContent === 'Send fixture', 'Failure restores the original submit control');
    assert(form.getAttribute('aria-busy') === 'false', 'Failure clears busy state');
    const retry = submit();
    await wait();
    assert(!form.querySelector('.error-message'), 'Retry removes stale errors');
    rejectPost(new TypeError('Fixture offline'));
    await retry;
    assert(form.querySelectorAll('.error-message').length === 1, 'Network failure does not duplicate feedback');
    const success = submit();
    await wait();
    resolvePost(new Response('{}', { status: 200 }));
    await success;
    await wait();
    assert(formContainer.querySelector('.success-message[role="status"]'), 'Inline success has accessible status semantics');
    assert(!button.disabled && form.getAttribute('aria-busy') === 'false', 'Success clears pending state');
    assert(formContainer.querySelector('form').dataset.source === 'sheet', 'Reset preserves the submission source');
    const formBounds = formContainer.getBoundingClientRect();
    assert(formBounds.width <= 840, 'Desktop forms are restrained to a readable surface width');
    assert(
      Math.abs((formBounds.left + formBounds.right) / 2 - window.innerWidth / 2) <= 1,
      'The form surface remains centered',
    );
    if (window.innerWidth >= 900) {
      assert(formBounds.width >= 760, 'Desktop form width makes good use of the narrow surface');
      assert(formContainer.querySelector('input').getBoundingClientRect().width <= 760, 'Inputs do not stretch across the page');
    }

    const headingWrapper = document.createElement('div');
    headingWrapper.className = 'section-heading-wrapper';
    headingWrapper.innerHTML = '<div class="section-heading block"><div><div>Fixture communities</div></div></div>';
    decorateHeading(headingWrapper.firstElementChild);
    const communityWrapper = document.createElement('div');
    communityWrapper.className = 'communities-card-list-wrapper';
    const communities = document.createElement('div');
    communities.className = 'communities-card-list block';
    communities.innerHTML = `
      <div><div>Full community</div><div><ul><li>First lead</li><li>Second lead</li></ul>
        <p>Complete authored description.</p>
        <p><a href="https://example.com/wiki">Wiki</a>
        <a href="https://adobe.slack.com/archives/fixture">fixture</a></p></div></div>
      <div><div>Sparse community</div><div>
        <p><a href="https://adobe.slack.com/archives/sparse">sparse</a></p></div></div>`;
    communityWrapper.append(communities);
    fixture.append(headingWrapper, communityWrapper);
    await decorateCommunities(communities);
    const communityCards = [...communities.querySelectorAll('.communities-card-list-card')];
    const sectionTitle = headingWrapper.querySelector('h2');
    const cardTitle = communityCards[0].querySelector('h3');
    assert(
      parseFloat(getComputedStyle(sectionTitle).fontSize)
        > parseFloat(getComputedStyle(cardTitle).fontSize),
      'Section titles are visibly stronger than card titles',
    );
    assert(
      communityCards[1].getBoundingClientRect().height
        < communityCards[0].getBoundingClientRect().height,
      'Sparse community cards keep their natural content height',
    );
    assert(
      /0px 0px 0px 1px/.test(getComputedStyle(communityCards[1]).boxShadow),
      'Shared card boundaries use a crisp one-pixel ring',
    );
    assert(
      getComputedStyle(communityWrapper).backgroundColor
        !== getComputedStyle(communityCards[1]).backgroundColor,
      'White cards are separated from their neutral widget inset',
    );
    assert(getComputedStyle(headingWrapper).borderTopWidth === '1px', 'Widget shells have a visible outer boundary');
    assert(
      Math.abs(headingWrapper.getBoundingClientRect().bottom
        - communityWrapper.getBoundingClientRect().top) <= 1,
      'Widget heading and body remain joined without a gap',
    );
    if (window.innerWidth >= 900) {
      widgetMarker.classList.remove('doc-search-container');
      if (!main.querySelector(':scope > .doc-search-container')) {
        assert(parseFloat(getComputedStyle(headingWrapper.firstElementChild).marginTop) >= 32, 'Directory headings have breathing room after preceding content');
      }
      widgetMarker.classList.add('doc-search-container');
      assert(getComputedStyle(headingWrapper.firstElementChild).marginTop === '0px', 'Homepage headings retain attached panel spacing');
    }
    const searchPanel = document.createElement('div');
    searchPanel.className = 'content-ai-search-ai-panel';
    searchPanel.innerHTML = '<div class="content-ai-search-answer-text">Readable fixture answer.</div>';
    fixture.append(searchPanel);
    const panelStyle = getComputedStyle(searchPanel);
    const answerStyle = getComputedStyle(searchPanel.firstElementChild);
    assert(panelStyle.borderTopWidth === '1px' && parseFloat(panelStyle.borderRadius) >= 8, 'AI answers use the shared rounded boundary');
    assert(parseFloat(answerStyle.lineHeight) >= parseFloat(answerStyle.fontSize) * 1.6, 'AI answers have comfortable line spacing');
    assert(searchPanel.firstElementChild.getBoundingClientRect().width <= 900, 'AI answer text has a readable maximum line length');

    const tools = document.createElement('div');
    tools.className = 'tools block';
    fixture.append(tools);
    const renderTools = async () => {
      tools.innerHTML = '<div><div>/tests/ux-tools.json</div></div>';
      await decorateTools(tools);
    };
    window.history.replaceState(null, '', '/resources?keep=yes&type=app&q=Review#fixture');
    await renderTools();
    assert(tools.querySelector('.tools-search').value === 'Review', 'Resources search restores from the URL');
    assert(tools.querySelector('[data-value="app"]').getAttribute('aria-pressed') === 'true', 'Resources type restores from the URL');
    assert(tools.querySelectorAll('.tools-card').length === 1, 'Restored resource filters constrain results');
    const appBadge = tools.querySelector('.tools-card-type[data-type="app"]');
    assert(contrast(getComputedStyle(appBadge).color, getComputedStyle(appBadge).backgroundColor) >= 4.5, 'App badge meets normal-text AA contrast');
    const toolStyle = getComputedStyle(tools.querySelector('.tools-card-inner'));
    assert(toolStyle.borderTopWidth === '1px' && toolStyle.borderRadius === '10px', 'Resource cards share the site boundary and radius');
    const lastTool = tools.querySelector('.tools-card');
    lastTool.style.setProperty('--i', '70');
    const delay = parseFloat(getComputedStyle(lastTool).animationDelay);
    assert(delay <= 0.18, 'Resource entry delays remain capped for long directories');
    let search = tools.querySelector('.tools-search');
    search.focus();
    search.value = 'nonexistent-tool-audit';
    search.dispatchEvent(new Event('input'));
    await wait(220);
    assert(document.activeElement === search, 'Search updates retain keyboard focus');
    assert(new URL(window.location.href).searchParams.get('q') === search.value, 'Search synchronizes to URL');
    assert(new URL(window.location.href).searchParams.get('type') === 'app', 'Searching preserves selected type');
    assert(tools.querySelector('[role="status"]').textContent.includes('No tools'), 'Empty results are announced');
    await renderTools();
    search = tools.querySelector('.tools-search');
    assert(search.value === 'nonexistent-tool-audit', 'Rerender restores search like a reload');
    assert(tools.querySelector('[data-value="app"]').getAttribute('aria-pressed') === 'true', 'Rerender restores type');
    search.value = '';
    search.dispatchEvent(new Event('input'));
    await wait(220);
    const all = tools.querySelector('[data-value="all"]');
    all.focus();
    all.click();
    assert(document.activeElement === all, 'Type updates retain keyboard focus');
    const resetURL = new URL(window.location.href);
    assert(!resetURL.searchParams.has('q') && !resetURL.searchParams.has('type'), 'Default resource filters remove owned query parameters');
    assert(resetURL.searchParams.get('keep') === 'yes' && resetURL.hash === '#fixture', 'Resource updates preserve unrelated query and hash');
    assert(tools.querySelector('[role="status"]').textContent === '3 tools found.', 'Results count is announced');
    const agentBadge = tools.querySelector('.tools-card-type[data-type="agent"]');
    assert(contrast(getComputedStyle(agentBadge).color, getComputedStyle(agentBadge).backgroundColor) >= 4.5, 'Agent badge meets normal-text AA contrast');
    window.history.replaceState(null, '', '/resources?type=invalid');
    await renderTools();
    assert(tools.querySelector('[data-value="all"]').getAttribute('aria-pressed') === 'true', 'Invalid resource types safely restore All');

    window.history.replaceState(null, '', '/recordings');
    const recordings = document.createElement('div');
    recordings.className = 'recordings block';
    fixture.append(recordings);
    await decorateRecordings(recordings);
    const listingHeading = recordings.querySelector('.recordings-page-title');
    assert(listingHeading?.textContent === 'Recordings', 'Listing has a visible page heading');
    assert(getComputedStyle(listingHeading).position !== 'absolute' && listingHeading.getBoundingClientRect().height > 30, 'Listing heading participates in visible layout');
    assert(main.querySelectorAll('h1').length === 1, 'Listing preserves one page H1');
    assert(recordings.querySelector('.recordings-overview .recordings-status')
      && recordings.querySelector('.recordings-overview .recordings-learning-link'), 'Result count and talk collections are grouped above the list');
    assert(recordings.querySelector('.recordings-title')?.tagName === 'H2', 'Listing cards use H2 beneath the page H1');
    assert(fixture.scrollWidth <= fixture.clientWidth + 1, 'Visual fixtures do not create horizontal overflow');
    return [
      'Skip navigation and existing main IDs',
      'Mobile menu, sign-in/account hit areas and Escape focus',
      'Validation state, help preservation and radio/checkbox recovery',
      'Native email validation and authored constraints',
      'Intercepted pending, 503/network recovery and accessible success',
      'Resource query restoration, focus preservation and result announcements',
      'Recording listing heading hierarchy',
      'Joined widget layers, stronger headings, compact communities and narrow forms',
      'Shared resource/AI boundaries, readable answers and bounded motion',
    ];
  } finally {
    window.fetch = originalFetch;
    window.history.replaceState(null, '', originalURL);
    fixture.remove();
    widgetMarker.remove();
    if (originalHeader) header.replaceWith(originalHeader);
    else header.remove();
    navMeta.content = originalNavContent;
    if (!originalNavMeta) navMeta.remove();
    mainAttributes.forEach(([name, value]) => {
      if (value === null) main.removeAttribute(name);
      else main.setAttribute(name, value);
    });
    document.body.style.overflowY = originalOverflow;
    Element.prototype.scrollIntoView = originalScrollIntoView;
    window.scrollTo({ top: originalScroll, behavior: 'instant' });
  }
}
