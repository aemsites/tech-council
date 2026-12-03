import assert from 'node:assert/strict';
import { test } from 'node:test';
import initMotion, { dialogMotion } from '../scripts/motion.js';

function events() {
  const listeners = new Map();
  return {
    addEventListener(type, handler) { listeners.set(type, handler); },
    removeEventListener(type, handler) {
      if (listeners.get(type) === handler) listeners.delete(type);
    },
    dispatch(type, event = {}) { listeners.get(type)?.(event); },
    listeners,
  };
}

function setup(t, { reduced = false, supported = true } = {}) {
  const preference = { ...events(), matches: reduced };
  const observers = [];
  class Observer {
    constructor(callback) {
      this.callback = callback;
      this.targets = new Set();
      this.disconnected = false;
      observers.push(this);
    }

    observe(target) { this.targets.add(target); }

    unobserve(target) { this.targets.delete(target); }

    disconnect() { this.disconnected = true; this.targets.clear(); }
  }
  const windowBefore = globalThis.window;
  const observerBefore = globalThis.IntersectionObserver;
  globalThis.window = {
    ...events(),
    innerHeight: 800,
    matchMedia: () => preference,
    IntersectionObserver: supported ? Observer : undefined,
  };
  globalThis.IntersectionObserver = Observer;
  t.after(() => {
    if (windowBefore === undefined) delete globalThis.window;
    else globalThis.window = windowBefore;
    if (observerBefore === undefined) delete globalThis.IntersectionObserver;
    else globalThis.IntersectionObserver = observerBefore;
  });
  const blocks = [];
  const cards = [];
  const root = {
    ...events(),
    animate() {},
    querySelectorAll: (selector) => (selector === '.block' ? blocks : cards),
  };
  function block(top, height = 100, card = false) {
    const calls = [];
    const target = {
      isConnected: true,
      getBoundingClientRect: () => ({ top, height }),
      contains: (node) => node === target,
      animate(frames, options) {
        let finish;
        const animation = {
          cancelled: false,
          finished: new Promise((resolve) => { finish = resolve; }),
          cancel() { this.cancelled = true; finish(); },
          finish: () => finish(),
        };
        calls.push({ frames, options, animation });
        return animation;
      },
      calls,
    };
    (card ? cards : blocks).push(target);
    return target;
  }
  return {
    root, block, preference, observers,
  };
}

test('motion enhancement is optional and reduced motion never starts an observer', (t) => {
  const { root, preference, observers } = setup(t, { reduced: true });
  assert.doesNotThrow(() => initMotion(null)());
  initMotion(root)();
  assert.equal(observers.length, 0);
  preference.matches = false;
  window.IntersectionObserver = undefined;
  initMotion(root)();
  assert.equal(observers.length, 0);
});

test('already visible and hidden blocks are not revealed again', (t) => {
  const { root, block, observers } = setup(t);
  block(100);
  block(799);
  block(1000, 0);
  const belowFold = block(1000);
  const stop = initMotion(root);
  assert.deepEqual([...observers[0].targets], [belowFold]);
  stop();
});

test('only entering connected blocks animate and are then unobserved', async (t) => {
  const { root, block, observers } = setup(t);
  const target = block(1000);
  const removed = block(1200);
  removed.isConnected = false;
  const stop = initMotion(root);
  const observer = observers[0];
  observer.callback([{ target, isIntersecting: false }]);
  assert.equal(target.calls.length, 0);
  observer.callback([{ target, isIntersecting: true }, { target: removed, isIntersecting: true }]);
  assert.equal(target.calls.length, 1);
  assert.equal(removed.calls.length, 0);
  assert.equal(observer.targets.size, 0);
  assert.equal(target.calls[0].options.duration, 360);
  assert.equal(target.calls[0].options.fill, undefined, 'No persistent animation style');
  target.calls[0].animation.finish();
  await Promise.resolve();
  stop();
  assert.equal(target.calls[0].animation.cancelled, false, 'Finished animations are released');
});

test('focusing content cancels its entrance rather than obscuring keyboard focus', (t) => {
  const { root, block, observers } = setup(t);
  const target = block(1000);
  const stop = initMotion(root);
  observers[0].callback([{ target, isIntersecting: true }]);
  root.dispatch('focusin', { target });
  assert.equal(target.calls[0].animation.cancelled, true);
  stop();
});

test('changing to reduced motion cancels animation and removes all listeners', (t) => {
  const {
    root, block, preference, observers,
  } = setup(t);
  const target = block(1000);
  initMotion(root);
  observers[0].callback([{ target, isIntersecting: true }]);
  preference.matches = true;
  preference.dispatch('change', { matches: true });
  assert.equal(target.calls[0].animation.cancelled, true);
  assert.equal(observers[0].disconnected, true);
  assert.equal(root.listeners.size, 0);
  assert.equal(preference.listeners.size, 0);
  assert.equal(window.listeners.size, 0);
});

test('visible cards stagger on entry without also animating their containing block', (t) => {
  const { root, block, observers } = setup(t);
  const container = block(1000);
  const cards = [100, 100, 400, 400, 700].map((top) => block(top, 100, true));
  block(100, 0, true);
  container.contains = (target) => cards.includes(target);
  const stop = initMotion(root);
  const observer = observers[0];
  assert.deepEqual([...observer.targets], cards);
  observer.callback(cards.map((target) => ({ target, isIntersecting: true })));
  assert.deepEqual(cards.map((card) => card.calls[0].options.delay), [0, 65, 130, 195, 195]);
  assert(cards.every((card) => card.calls[0].options.fill === 'backwards'));
  assert.equal(observer.targets.size, 0);
  assert.equal(container.calls.length, 0);
  root.dispatch('focusin', { target: cards[2] });
  assert.equal(cards[2].calls[0].animation.cancelled, true);
  stop();
});

function setupDialog(t, options) {
  const { block, preference } = setup(t, options);
  const dialog = Object.assign(block(0), events(), {
    open: false,
    closeCount: 0,
    showModal() { this.open = true; },
    close() {
      this.open = false;
      this.closeCount += 1;
      this.dispatch('close');
    },
  });
  return { dialog, preference, motion: dialogMotion(dialog) };
}

test('dialog exit keeps the modal open until finished and ignores repeated closes', async (t) => {
  const { dialog, motion, preference } = setupDialog(t);
  motion.showModal();
  assert.equal(dialog.open, true);
  motion.close();
  motion.close();
  assert.equal(dialog.calls.length, 2);
  assert.equal(dialog.calls[0].animation.cancelled, true);
  assert.equal(dialog.open, true);
  // The cancelled entrance must not remove the exit's preference listener.
  await Promise.resolve();
  assert.equal(preference.listeners.size, 1);
  dialog.calls[1].animation.finish();
  await Promise.resolve();
  assert.equal(dialog.open, false);
  assert.equal(dialog.closeCount, 1);
  assert.equal(preference.listeners.size, 0);
});

test('Escape follows the same animated close path and restores native close events', async (t) => {
  const { dialog, motion } = setupDialog(t);
  motion.showModal();
  let prevented = false;
  dialog.dispatch('cancel', { preventDefault() { prevented = true; } });
  assert.equal(prevented, true);
  assert.equal(dialog.open, true);
  dialog.calls.at(-1).animation.finish();
  await Promise.resolve();
  assert.equal(dialog.closeCount, 1);
});

test('dialog reduced-motion and unsupported-animation fallbacks close immediately', (t) => {
  const { dialog, motion, preference } = setupDialog(t, { reduced: true });
  motion.showModal();
  motion.close();
  assert.equal(dialog.calls.length, 0);
  assert.equal(dialog.open, false);
  preference.matches = false;
  dialog.animate = undefined;
  motion.showModal();
  motion.close();
  assert.equal(dialog.closeCount, 2);
});

test('switching to reduced motion during exit completes it without stranding the modal', async (t) => {
  const { dialog, motion, preference } = setupDialog(t);
  motion.showModal();
  motion.close();
  preference.matches = true;
  preference.dispatch('change');
  await Promise.resolve();
  assert.equal(dialog.open, false);
  assert.equal(dialog.closeCount, 1);
  assert.equal(preference.listeners.size, 0);
});
