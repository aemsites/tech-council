import { createModal } from '../blocks/modal/modal.js';

// Run in a local preview: await (await import('/tests/interactions.browser.js')).default()
export default async function testInteractions() {
  const assert = (condition, message) => {
    if (!condition) throw new Error(message);
  };
  const wait = (ms) => new Promise((resolve) => { setTimeout(resolve, ms); });
  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const opener = document.createElement('button');
  opener.textContent = 'Interaction test';
  document.body.append(opener);
  const description = document.createElement('span');
  description.id = 'interaction-test-description';
  description.hidden = true;
  description.textContent = 'Existing description';
  const content = document.createElement('div');
  const copy = document.createElement('button');
  copy.type = 'button';
  copy.className = 'recordings-transcript-copy';
  copy.setAttribute('aria-label', 'Copy recording link');
  copy.setAttribute('aria-describedby', description.id);
  copy.title = 'Copy recording link';
  copy.textContent = 'Copy';
  content.append(description, copy);
  let modal;
  try {
    opener.focus();
    modal = await createModal([content]);
    modal.showModal();
    const dialog = modal.block.querySelector('dialog');
    assert(dialog.matches(':modal'), 'Native modal focus containment is retained');
    assert(reduced || dialog.getAnimations().length > 0, 'Dialog entrance animates');
    await wait(220);
    copy.focus();
    const tooltip = document.querySelector('#tc-control-tooltip');
    if (HTMLElement.prototype.showPopover) {
      assert(tooltip?.matches(':popover-open'), 'Focus immediately opens the top-layer tooltip');
      assert(tooltip.textContent === copy.getAttribute('aria-label'), 'Tooltip uses the existing label');
      assert(!copy.hasAttribute('title'), 'Native title is suppressed while tooltip is visible');
      assert(
        copy.getAttribute('aria-describedby').split(' ').includes(description.id),
        'Existing accessible description is preserved',
      );
      assert(dialog.contains(tooltip), 'Tooltip remains interactive inside the modal inert boundary');
      const bounds = tooltip.getBoundingClientRect();
      assert(bounds.left >= 0 && bounds.right <= window.innerWidth, 'Tooltip stays within viewport');
      document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
      assert(!tooltip.matches(':popover-open'), 'Escape dismisses the tooltip');
      assert(copy.getAttribute('aria-describedby') === description.id, 'Description is restored');
      assert(copy.title === 'Copy recording link', 'Native title is restored');
    }
    const cancel = new Event('cancel', { cancelable: true });
    dialog.dispatchEvent(cancel);
    assert(cancel.defaultPrevented, 'Escape waits for the optional exit animation');
    assert(reduced ? !dialog.open : dialog.open, 'Exit timing respects reduced motion');
    await wait(200);
    assert(!modal.block.isConnected, 'Closed modal is removed after exit');
    assert(document.activeElement === opener, 'Focus returns to the invoker');

    opener.focus();
    modal = await createModal([document.createTextNode('Close button check')]);
    modal.showModal();
    modal.block.querySelector('.close-button').click();
    await wait(200);
    assert(!modal.block.isConnected, 'Close button safely interrupts an active entrance');
    assert(!document.body.classList.contains('modal-open'), 'Modal body state is cleared');
    return ['Modal entrance/exit, Escape, focus restoration, tooltips and accessible descriptions'];
  } finally {
    modal?.block.querySelector('dialog')?.close();
    modal?.block.remove();
    opener.remove();
  }
}
