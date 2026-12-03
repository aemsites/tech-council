import assert from 'node:assert/strict';
import { test } from 'node:test';
import initMotion from '../scripts/motion.js';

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
  const root = { ...events(), animate() {}, querySelectorAll: () => blocks };
  function block(top, height = 100) {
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
    blocks.push(target);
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
