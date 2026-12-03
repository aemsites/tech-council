/** Progressive, top-layer tooltips for existing icon-only controls. */
export default function initTooltips() {
  if (!HTMLElement.prototype.showPopover) return () => {};
  const selector = [
    '.talk-section-link',
    '.recordings-summary-toggle',
    '.recordings-transcript-copy',
    '.content-ai-search-copy',
    '.modal .close-button',
  ].join(', ');
  const tooltip = document.createElement('div');
  tooltip.id = 'tc-control-tooltip';
  tooltip.className = 'tc-control-tooltip';
  tooltip.setAttribute('role', 'tooltip');
  tooltip.setAttribute('popover', 'manual');
  document.body.append(tooltip);
  let control;
  let originalTitle;
  let timer;
  const hide = () => {
    clearTimeout(timer);
    tooltip.hidePopover();
    document.body.append(tooltip);
    if (control) {
      const ids = (control.getAttribute('aria-describedby') || '').split(/\s+/)
        .filter((id) => id && id !== tooltip.id);
      if (ids.length) control.setAttribute('aria-describedby', ids.join(' '));
      else control.removeAttribute('aria-describedby');
      if (originalTitle !== null && !control.hasAttribute('title')) control.title = originalTitle;
    }
    control = null;
  };
  const show = (target) => {
    hide();
    if (!target.isConnected || !target.getClientRects().length) return;
    const label = target.getAttribute('aria-label');
    if (!label) return;
    control = target;
    originalTitle = control.getAttribute('title');
    control.removeAttribute('title');
    tooltip.textContent = label;
    const ids = (control.getAttribute('aria-describedby') || '').split(/\s+/).filter(Boolean);
    control.setAttribute('aria-describedby', [...ids, tooltip.id].join(' '));
    // A popover outside a modal remains inert, even when it is in the top layer.
    (control.closest('dialog[open]') || document.body).append(tooltip);
    tooltip.showPopover();
    const bounds = control.getBoundingClientRect();
    const { width, height } = tooltip.getBoundingClientRect();
    const left = Math.max(8, Math.min(
      bounds.left + (bounds.width - width) / 2,
      window.innerWidth - width - 8,
    ));
    const top = bounds.top >= height + 16 ? bounds.top - height - 8 : bounds.bottom + 8;
    tooltip.style.left = `${left}px`;
    tooltip.style.top = `${Math.max(8, Math.min(top, window.innerHeight - height - 8))}px`;
  };
  const enter = (event) => {
    if (tooltip.contains(event.target)) {
      clearTimeout(timer);
      return;
    }
    const target = event.target.closest(selector);
    if (!target || target.contains(event.relatedTarget) || target === control) return;
    hide();
    control = target;
    originalTitle = control.getAttribute('title');
    control.removeAttribute('title');
    timer = setTimeout(() => show(target), 800);
  };
  const leave = (event) => {
    const target = event.target.closest(selector);
    if (!target && !tooltip.contains(event.target)) return;
    if (target?.contains(event.relatedTarget) || tooltip.contains(event.relatedTarget)
      || (control && document.activeElement === control)) return;
    clearTimeout(timer);
    timer = setTimeout(hide, 120);
  };
  const focus = (event) => {
    const target = event.target.closest(selector);
    if (target) show(target);
    else hide();
  };
  const blur = (event) => {
    if (event.target === control) hide();
  };
  const escape = (event) => {
    if (event.key === 'Escape') hide();
  };
  const listeners = [
    ['pointerover', enter],
    ['pointerout', leave],
    ['focusin', focus],
    ['focusout', blur],
    ['keydown', escape],
    ['click', hide],
    ['scroll', hide, true],
    ['close', hide, true],
  ];
  listeners.forEach(([type, handler, capture]) => {
    document.addEventListener(type, handler, capture);
  });
  window.addEventListener('resize', hide);
  const stop = () => {
    hide();
    tooltip.remove();
    listeners.forEach(([type, handler, capture]) => {
      document.removeEventListener(type, handler, capture);
    });
    window.removeEventListener('resize', hide);
    window.removeEventListener('pagehide', stop);
  };
  window.addEventListener('pagehide', stop);
  return stop;
}
