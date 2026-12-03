import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  LEARNING_PATHS, resolveLearningPaths, readProgress, saveProgress, learningPathUrl, learningTalkUrl,
} from '../utils/learning-paths.js';

test('curation retains sequence and missing talks, matching case and whitespace without guessing', () => {
  const steps = LEARNING_PATHS[0].steps;
  const recording = { title: `  ${steps[1].title.toUpperCase().replaceAll(' ', '  ')}  ` };
  const [path] = resolveLearningPaths([recording, { title: 'Unrelated MCP talk' }, null]);
  assert.deepEqual(path.steps.map((step) => step.id), steps.map((step) => step.id));
  assert.equal(path.steps[0].recording, null);
  assert.equal(path.steps[1].recording, recording);
  assert.equal(path.steps[2].recording, null);
  assert.equal(LEARNING_PATHS[0].steps[1].recording, undefined);
});

test('completion round-trips per path and ignores stale or duplicate step IDs', () => {
  const data = new Map();
  const storage = {
    getItem: (key) => data.get(key),
    setItem: (key, value) => data.set(key, value),
  };
  const [path, other] = LEARNING_PATHS;
  assert.equal(saveProgress(path, new Set(['foundations', 'removed-step']), storage), true);
  assert.deepEqual([...readProgress(path, storage).completed], ['foundations']);
  assert.deepEqual([...readProgress(other, storage).completed], []);
  const key = [...data.keys()][0];
  data.set(key, '["discovery","discovery","stale",null]');
  assert.deepEqual([...readProgress(path, storage).completed], ['discovery']);
  saveProgress(path, new Set(), storage);
  assert.equal(readProgress(path, storage).completed.size, 0);
});

test('blocked storage and malformed stored data never break the learning experience', () => {
  const path = LEARNING_PATHS[0];
  ['{broken', '{}', 'null', '42'].forEach((value) => {
    const state = readProgress(path, { getItem: () => value });
    assert.equal(state.completed.size, 0);
    assert.equal(state.persistent, false);
  });
  const blocked = {
    getItem: () => { throw new Error('Storage disabled'); },
    setItem: () => { throw new Error('Quota exceeded'); },
  };
  assert.equal(readProgress(path, blocked).persistent, false);
  assert.equal(saveProgress(path, new Set(['foundations']), blocked), false);
  assert.equal(readProgress(path, null).persistent, false);
});

test('learning routes preserve exact titles, path identity, and query-string boundaries', () => {
  const path = LEARNING_PATHS[0];
  const recording = { title: 'Tools & agents? q=#path' };
  const url = new URL(learningTalkUrl(path, recording), 'https://example.com');
  assert.equal(url.pathname, '/recordings');
  assert.equal(url.searchParams.get('talk'), recording.title);
  assert.equal(url.searchParams.get('path'), path.id);
  assert.equal(url.hash, '');
  assert.equal(new URL(learningPathUrl(path), url).searchParams.get('path'), path.id);
});
