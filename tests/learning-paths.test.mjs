import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  LEARNING_PATHS, resolveLearningPaths, learningPathUrl, learningTalkUrl,
} from '../utils/learning-paths.js';

test('collections retain authored groupings and missing talks, matching exact normalized titles', () => {
  const { steps } = LEARNING_PATHS[0];
  const recording = { title: `  ${steps[1].title.toUpperCase().replaceAll(' ', '  ')}  ` };
  const [path] = resolveLearningPaths([recording, { title: 'Unrelated MCP talk' }, null]);
  assert.deepEqual(path.steps.map((step) => step.id), steps.map((step) => step.id));
  assert.equal(path.steps[0].recording, null);
  assert.equal(path.steps[1].recording, recording);
  assert.equal(path.steps[2].recording, null);
  assert.equal(LEARNING_PATHS[0].steps[1].recording, undefined);
});

test('collection routes preserve exact titles, collection identity, and query-string boundaries', () => {
  const path = LEARNING_PATHS[0];
  const recording = { title: 'Tools & agents? q=#path' };
  const url = new URL(learningTalkUrl(path, recording), 'https://example.com');
  assert.equal(url.pathname, '/recordings');
  assert.equal(url.searchParams.get('talk'), recording.title);
  assert.equal(url.searchParams.get('collection'), path.id);
  assert.equal(url.searchParams.has('path'), false);
  assert.equal(url.hash, '');
  assert.equal(new URL(learningPathUrl(path), url).searchParams.get('collection'), path.id);
});
