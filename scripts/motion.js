/** Keep native dialog focus/Escape behavior, delaying teardown until exit finishes. */
export function dialogMotion(dialog) {
  const preference = window.matchMedia('(prefers-reduced-motion: reduce)');
  let animation;
  let closing = false;
  const finishImmediately = () => animation?.finish();
  const cancel = () => {
    animation?.cancel();
    animation = null;
    preference.removeEventListener('change', finishImmediately);
  };
  const play = (frames, duration, done = () => {}) => {
    cancel();
    if (preference.matches || !dialog.animate) {
      done();
      return;
    }
    const current = dialog.animate(frames, {
      duration,
      easing: 'cubic-bezier(0.16, 1, 0.3, 1)',
    });
    animation = current;
    const finish = () => {
      if (animation !== current) return;
      preference.removeEventListener('change', finishImmediately);
      animation = null;
      done();
    };
    current.finished.then(finish, finish);
    preference.addEventListener('change', finishImmediately);
  };
  const close = () => {
    if (!dialog.open || closing) return;
    closing = true;
    play([
      { opacity: 1, scale: '1' },
      { opacity: 0, scale: '0.985' },
    ], 140, () => {
      closing = false;
      dialog.close();
    });
  };
  dialog.addEventListener('cancel', (event) => {
    event.preventDefault();
    close();
  });
  dialog.addEventListener('close', () => {
    closing = false;
    cancel();
  });
  return {
    close,
    showModal: () => {
      if (dialog.open) return;
      dialog.showModal();
      play([
        { opacity: 0, scale: '0.985' },
        { opacity: 1, scale: '1' },
      ], 180);
    },
  };
}

/**
 * Reveal cards in small staggered groups and below-fold content once.
 * Content stays visible when JavaScript or motion support is unavailable.
 * @param {Element} root Main content container
 * @returns {Function} Disconnect observers and cancel in-flight animations
 */
export default function initMotion(root) {
  const preference = window.matchMedia('(prefers-reduced-motion: reduce)');
  if (!root || preference.matches || !window.IntersectionObserver || !root.animate) return () => {};

  const animations = new Map();
  const cards = [...root.querySelectorAll('.related-talks-card, .communities-card-list-card')];
  const cardSet = new Set(cards);
  const observer = new IntersectionObserver((entries) => {
    let order = 0;
    entries.forEach(({ target, isIntersecting }) => {
      if (!isIntersecting) return;
      observer.unobserve(target);
      if (!target.isConnected || preference.matches) return;

      const card = cardSet.has(target);
      const delay = card ? Math.min(order, 3) * 65 : 0;
      if (card) order += 1;
      const animation = target.animate([
        { opacity: 0, transform: `translateY(${card ? 20 : 12}px)` },
        { opacity: 1, transform: 'translateY(0)' },
      ], {
        duration: card ? 440 : 360,
        easing: 'cubic-bezier(0.16, 1, 0.3, 1)',
        ...(card ? { delay, fill: 'backwards' } : {}),
      });
      animations.set(target, animation);
      const finished = () => animations.delete(target);
      animation.finished.then(finished, finished);
    });
  }, { threshold: 0, rootMargin: '0px 0px -24px 0px' });

  root.querySelectorAll('.block').forEach((block) => {
    if (cards.some((card) => block.contains(card))) return;
    const bounds = block.getBoundingClientRect();
    if (bounds.top >= window.innerHeight && bounds.height > 0) observer.observe(block);
  });
  cards.forEach((card) => {
    if (card.getBoundingClientRect().height > 0) observer.observe(card);
  });

  const onFocus = ({ target }) => {
    animations.forEach((animation, block) => {
      if (block.contains(target)) animation.cancel();
    });
  };
  const stop = () => {
    observer.disconnect();
    animations.forEach((animation) => animation.cancel());
    animations.clear();
    root.removeEventListener('focusin', onFocus);
    preference.removeEventListener('change', stop);
    window.removeEventListener('pagehide', stop);
  };
  root.addEventListener('focusin', onFocus);
  preference.addEventListener('change', stop);
  window.addEventListener('pagehide', stop);
  return stop;
}
