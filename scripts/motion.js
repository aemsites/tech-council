/**
 * Reveal below-fold blocks once, without hiding content before enhancement.
 * The existing EDS layout and above-fold/LCP content stay untouched.
 * @param {Element} root Main content container
 * @returns {Function} Disconnect observers and cancel in-flight animations
 */
export default function initMotion(root) {
  const preference = window.matchMedia('(prefers-reduced-motion: reduce)');
  if (!root || preference.matches || !window.IntersectionObserver || !root.animate) return () => {};

  const animations = new Map();
  const observer = new IntersectionObserver((entries) => {
    entries.forEach(({ target, isIntersecting }) => {
      if (!isIntersecting) return;
      observer.unobserve(target);
      if (!target.isConnected || preference.matches) return;

      const animation = target.animate([
        { opacity: 0, transform: 'translateY(12px)' },
        { opacity: 1, transform: 'translateY(0)' },
      ], {
        duration: 360,
        easing: 'cubic-bezier(0.16, 1, 0.3, 1)',
      });
      animations.set(target, animation);
      const finished = () => animations.delete(target);
      animation.finished.then(finished, finished);
    });
  }, { threshold: 0, rootMargin: '0px 0px -24px 0px' });

  root.querySelectorAll('.block').forEach((block) => {
    const bounds = block.getBoundingClientRect();
    if (bounds.top >= window.innerHeight && bounds.height > 0) observer.observe(block);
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
