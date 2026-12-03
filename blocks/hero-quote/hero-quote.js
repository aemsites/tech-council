export default function decorate(block) {
  const rows = [...block.children];
  if (!rows.length) return;

  const carousel = document.createElement('div');
  carousel.className = 'hero-quote-carousel';

  const slidesWrapper = document.createElement('ul');
  slidesWrapper.className = 'hero-quote-slides';
  carousel.append(slidesWrapper);

  rows.forEach((row, idx) => {
    const cells = [...row.children];
    const quoteCell = cells[0];
    const attributionCell = cells[1];

    const slide = document.createElement('li');
    slide.className = 'hero-quote-slide';
    if (idx === 0) slide.classList.add('active');

    const blockquote = document.createElement('blockquote');

    if (quoteCell && quoteCell.textContent.trim()) {
      const q = quoteCell.firstElementChild || document.createElement('p');
      if (!quoteCell.firstElementChild) {
        q.textContent = quoteCell.textContent;
      }
      q.className = 'hero-quote-quotation';
      blockquote.append(q);
    }

    if (attributionCell && attributionCell.textContent.trim()) {
      const a = attributionCell.firstElementChild || document.createElement('p');
      if (!attributionCell.firstElementChild) {
        a.textContent = attributionCell.textContent;
      }
      a.className = 'hero-quote-attribution';
      blockquote.append(a);
    }

    slide.append(blockquote);
    slidesWrapper.append(slide);
  });

  block.innerHTML = '';
  block.append(carousel);

  const slides = [...slidesWrapper.children];
  slides.forEach((slide, index) => {
    slide.inert = index !== 0;
    slide.setAttribute('aria-hidden', String(index !== 0));
  });
  if (slides.length === 1) return;

  carousel.setAttribute('role', 'region');
  carousel.setAttribute('aria-roledescription', 'carousel');
  carousel.setAttribute('aria-label', 'Highlights');
  const controls = document.createElement('div');
  controls.className = 'hero-quote-controls';
  const previous = document.createElement('button');
  previous.type = 'button';
  previous.textContent = 'Previous';
  previous.setAttribute('aria-label', 'Previous highlight');
  const toggle = document.createElement('button');
  toggle.type = 'button';
  const next = document.createElement('button');
  next.type = 'button';
  next.textContent = 'Next';
  next.setAttribute('aria-label', 'Next highlight');
  const status = document.createElement('span');
  status.className = 'visually-hidden';
  status.setAttribute('role', 'status');
  controls.append(previous, toggle, next, status);
  carousel.append(controls);

  const motion = window.matchMedia('(prefers-reduced-motion: reduce)');
  let current = 0;
  let paused = false;
  let playRequested = false;
  let visible = false;
  let hovered = false;
  let intervalId;
  const stop = () => {
    clearInterval(intervalId);
    intervalId = null;
  };
  const showSlide = (index) => {
    current = (index + slides.length) % slides.length;
    slides.forEach((slide, i) => {
      slide.classList.toggle('active', i === current);
      slide.inert = i !== current;
      slide.setAttribute('aria-hidden', String(i !== current));
    });
    status.textContent = `Highlight ${current + 1} of ${slides.length}`;
  };
  const refresh = () => {
    stop();
    toggle.hidden = motion.matches;
    toggle.textContent = paused ? 'Play' : 'Pause';
    toggle.setAttribute('aria-label', `${paused ? 'Play' : 'Pause'} automatic highlights`);
    const playing = block.isConnected && !paused && !motion.matches && visible
      && !document.hidden && (playRequested || (!hovered && !block.matches(':focus-within')));
    slidesWrapper.setAttribute('aria-live', playing ? 'off' : 'polite');
    status.setAttribute('role', playing ? 'none' : 'status');
    if (playing) intervalId = setInterval(() => showSlide(current + 1), 6000);
  };
  [previous, next].forEach((button, index) => {
    button.addEventListener('click', () => {
      paused = true;
      playRequested = false;
      showSlide(current + (index === 0 ? -1 : 1));
      refresh();
    });
  });
  toggle.addEventListener('click', () => {
    paused = !paused;
    playRequested = !paused;
    refresh();
  });
  block.addEventListener('focusin', () => { playRequested = false; refresh(); });
  block.addEventListener('focusout', () => queueMicrotask(refresh));
  block.addEventListener('mouseenter', () => { hovered = true; playRequested = false; refresh(); });
  block.addEventListener('mouseleave', () => { hovered = false; refresh(); });
  motion.addEventListener('change', refresh);
  document.addEventListener('visibilitychange', refresh);
  const observer = new IntersectionObserver((entries) => {
    visible = entries[0].isIntersecting;
    refresh();
  }, { threshold: 0.1 });
  window.addEventListener('pageshow', refresh);
  window.addEventListener('pagehide', (event) => {
    stop();
    if (!event.persisted) {
      observer.disconnect();
      motion.removeEventListener('change', refresh);
      document.removeEventListener('visibilitychange', refresh);
      window.removeEventListener('pageshow', refresh);
    }
  });
  showSlide(0);
  refresh();
  observer.observe(block);
}
