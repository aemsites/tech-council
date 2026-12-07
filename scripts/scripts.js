import {
  buildBlock,
  loadHeader,
  loadFooter,
  decorateButtons,
  decorateIcons,
  decorateSections,
  decorateBlocks,
  decorateTemplateAndTheme,
  waitForFirstImage,
  loadSection,
  loadCSS,
  sampleRUM,
} from './aem.js';
import updatePageMetadata from '../utils/metadata.js';
import initMotion from './motion.js';
import initTooltips from './tooltips.js';

/**
 * Highlights occurrences of the `highlight` query parameter in the given root element.
 * Safely walks text nodes (no innerHTML replacement), handles spaces/special characters,
 * and scrolls to the first highlight if there is no location hash.
 * @param {Element} root The container element within which to highlight
 */
function highlightFromQuery(root) {
  try {
    const params = new URLSearchParams(window.location.search);
    let term = params.get('highlight');
    if (!term) return;

    // URLSearchParams decodes %XX, but not '+', so treat '+' as space defensively
    term = term.replace(/\+/g, ' ').trim();
    if (!term) return;

    // Escape regex special characters to match literal input
    const escaped = term.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const regex = new RegExp(escaped, 'gi');

    const highlights = [];
    const isSkippableContainer = (el) => {
      if (!el) return true;
      const tag = el.tagName;
      return ['SCRIPT', 'STYLE', 'NOSCRIPT', 'IFRAME', 'OBJECT', 'EMBED', 'SVG'].includes(tag)
        || el.closest('.hlx-highlight, .visually-hidden, [inert], [hidden]');
    };

    const walker = document.createTreeWalker(
      root,
      NodeFilter.SHOW_TEXT,
      {
        acceptNode(node) {
          const parent = node.parentElement;
          if (!parent || isSkippableContainer(parent)) return NodeFilter.FILTER_REJECT;
          if (!node.nodeValue) return NodeFilter.FILTER_SKIP;
          // Using test will advance lastIndex when global; reset immediately after
          const hasMatch = regex.test(node.nodeValue);
          regex.lastIndex = 0;
          return hasMatch ? NodeFilter.FILTER_ACCEPT : NodeFilter.FILTER_SKIP;
        },
      },
    );

    const replacementSpans = [];
    while (walker.nextNode()) {
      const textNode = walker.currentNode;
      const textContent = textNode.nodeValue;
      // eslint-disable-next-line no-continue -- pre-existing, TECHCOM-104
      if (!textContent) continue;

      const fragment = document.createDocumentFragment();
      let lastIndex = 0;
      regex.lastIndex = 0;
      let match;
      // eslint-disable-next-line no-cond-assign -- pre-existing, TECHCOM-104
      while ((match = regex.exec(textContent))) {
        const matchStart = match.index;
        const matchEnd = match.index + match[0].length;
        if (matchStart > lastIndex) {
          fragment.appendChild(document.createTextNode(textContent.slice(lastIndex, matchStart)));
        }
        const span = document.createElement('span');
        span.className = 'hlx-highlight';
        span.style.backgroundColor = 'yellow';
        // eslint-disable-next-line prefer-destructuring -- pre-existing, TECHCOM-104
        span.textContent = match[0];
        fragment.appendChild(span);
        highlights.push(span);
        replacementSpans.push(span);
        lastIndex = matchEnd;
      }
      if (lastIndex < textContent.length) {
        fragment.appendChild(document.createTextNode(textContent.slice(lastIndex)));
      }
      if (textNode.parentNode) {
        textNode.parentNode.replaceChild(fragment, textNode);
      }
    }

    if (highlights.length > 0 && !window.location.hash) {
      let disclosure = highlights[0].closest('details');
      while (disclosure) {
        disclosure.open = true;
        disclosure = disclosure.parentElement?.closest('details');
      }
      highlights[0].scrollIntoView({
        behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth',
        block: 'center',
      });
    }
  } catch (e) {
    // eslint-disable-next-line no-console
    console.warn('Highlighting failed:', e);
  }
}

/**
 * Builds hero block and prepends to main in a new section.
 * @param {Element} main The container element
 */
function buildHeroBlock(main) {
  const h1 = main.querySelector('h1');
  const picture = main.querySelector('picture');
  // eslint-disable-next-line no-bitwise
  if (h1 && picture && (h1.compareDocumentPosition(picture) & Node.DOCUMENT_POSITION_PRECEDING)) {
    const section = document.createElement('div');
    section.append(buildBlock('hero', { elems: [picture, h1] }));
    main.prepend(section);
  }
}

/**
 * load fonts.css and set a session storage flag
 */
async function loadFonts() {
  await loadCSS(`${window.hlx.codeBasePath}/styles/fonts.css`);
  try {
    if (!window.location.hostname.includes('localhost')) sessionStorage.setItem('fonts-loaded', 'true');
  } catch (e) {
    // do nothing
  }
}

function autolinkModals(element) {
  element.addEventListener('click', async (e) => {
    const origin = e.target.closest('a');

    if (origin && origin.href && origin.href.includes('/modals/')) {
      e.preventDefault();
      const { openModal } = await import(`${window.hlx.codeBasePath}/blocks/modal/modal.js`);
      openModal(origin.href);
    }
  });
}

/**
 * Builds all synthetic blocks in a container element.
 * @param {Element} main The container element
 */
function buildAutoBlocks(main) {
  try {
    buildHeroBlock(main);
    if (main.querySelector('.hero-quote') && main.querySelector('.doc-search')
      && !main.querySelector('.learning-paths')) {
      const paths = buildBlock('learning-paths', '');
      paths.classList.add('compact');
      const heading = buildBlock('section-heading', 'Talk collections');
      const events = main.querySelector('.events');
      if (events?.parentElement?.parentElement === main) events.after(heading, paths);
      else {
        const section = document.createElement('div');
        section.append(heading, paths);
        main.append(section);
      }
    }
  } catch (error) {
    // eslint-disable-next-line no-console
    console.error('Auto Blocking failed', error);
  }
}

/**
 * Decorates the main element.
 * @param {Element} main The main element
 */
// eslint-disable-next-line import/prefer-default-export
export function decorateMain(main) {
  main.querySelectorAll('.fjsearch').forEach((block) => {
    if (!block.children.length && !block.textContent.trim()) block.remove();
  });
  // hopefully forward compatible button decoration
  decorateButtons(main);
  decorateIcons(main);
  buildAutoBlocks(main);
  decorateSections(main);
  decorateBlocks(main);
}

function ensurePageHeading(main, doc) {
  if (main.querySelector('h1')) return;
  const heading = doc.createElement('h1');
  heading.className = 'visually-hidden';
  heading.textContent = doc.title || 'Tech Council';
  (main.querySelector('.section > div') || main).prepend(heading);
}

/**
 * Loads everything needed to get to LCP.
 * @param {Element} doc The container element
 */
async function loadEager(doc) {
  document.documentElement.lang = 'en';
  decorateTemplateAndTheme();
  const main = doc.querySelector('main');
  if (main) {
    decorateMain(main);
    document.body.classList.add('appear');
    await loadSection(main.querySelector('.section'), waitForFirstImage);
  }

  try {
    /* if desktop (proxy for fast connection) or fonts already loaded, load fonts.css */
    if (window.innerWidth >= 900 || sessionStorage.getItem('fonts-loaded')) {
      loadFonts();
    }
  } catch (e) {
    // do nothing
  }
}

/**
 * Loads everything that doesn't need to be delayed.
 * @param {Element} doc The container element
 */
async function loadLazy(doc) {
  autolinkModals(doc);

  const main = doc.querySelector('main');

  // Header and footer are not in the LCP path; kick them off up front so they
  // load in parallel with the section content instead of queued behind it.
  loadHeader(doc.querySelector('header'));
  loadFooter(doc.querySelector('footer'));

  // Reserve space for every below-the-fold section up front with a skeleton
  // placeholder, then load them all concurrently and swap each skeleton for its
  // real content as soon as it is ready ("show data as it loads"). Because each
  // section already holds its slot in document order, a faster lower section
  // simply fills its own reserved space -- it can never pop in above a slower
  // section that sits above it (no reordering, minimal layout shift). The
  // skeleton itself only appears if a section takes longer than ~200ms (see the
  // .section-loading CSS), so fast sections show content directly with no flash.
  const pending = [...main.querySelectorAll('.section')]
    .filter((section) => section.dataset.sectionStatus !== 'loaded');
  pending.forEach((section) => {
    section.style.display = '';
    section.classList.add('section-loading');
    section.setAttribute('aria-busy', 'true');
  });
  await Promise.all(pending.map((section, i) => loadSection(section).then(() => {
    section.classList.remove('section-loading');
    section.removeAttribute('aria-busy');
    if (i === 0 && sampleRUM.enhance) sampleRUM.enhance();
  })));

  if (main.querySelector('.talk-block')) {
    const { decorateTalkOutline } = await import('../utils/talk-blocks.js');
    decorateTalkOutline(main);
  }

  updatePageMetadata({}, doc);
  ensurePageHeading(main, doc);

  // Highlight and optionally scroll to matches from ?highlight= query param
  if (main) highlightFromQuery(main);

  const { hash } = window.location;
  const element = hash ? doc.getElementById(hash.substring(1)) : false;
  if (hash && element) element.scrollIntoView();

  loadCSS(`${window.hlx.codeBasePath}/styles/lazy-styles.css`);
  initMotion(main);
  initTooltips();
  loadFonts();

  // Back-to-top button
  try {
    const existing = document.querySelector('.back-to-top');
    if (!existing) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'back-to-top';
      btn.setAttribute('aria-label', 'Back to top');
      btn.textContent = '↑';
      document.body.append(btn);

      const prefersReducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      btn.addEventListener('click', () => {
        window.scrollTo({ top: 0, behavior: prefersReducedMotion ? 'auto' : 'smooth' });
      });

      const toggle = () => {
        const threshold = 300;
        if (window.scrollY > threshold) btn.classList.add('visible');
        else btn.classList.remove('visible');
      };
      window.addEventListener('scroll', toggle, { passive: true });
      toggle();
    }
  } catch (e) {
    // eslint-disable-next-line no-console
    console.warn('Back-to-top setup failed:', e);
  }
}

/**
 * Loads everything that happens a lot later,
 * without impacting the user experience.
 */
function loadDelayed() {
  // eslint-disable-next-line import/no-cycle
  window.setTimeout(() => import('./delayed.js'), 3000);
  // load anything that can be postponed to the latest here
}

async function loadPage() {
  await loadEager(document);
  await loadLazy(document);
  loadDelayed();
}

loadPage();
