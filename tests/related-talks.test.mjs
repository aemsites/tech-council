import assert from 'node:assert/strict';
import { test } from 'node:test';
import getRelatedTalks, { getTalkDate } from '../utils/related-talks.js';

test('shared tags outrank category and title matches, with case-insensitive matching', () => {
  const current = { title: 'MCP quality engineering', tags: 'AI, MCP, ai', category: 'Tech Talks' };
  const rows = [
    { title: 'MCP quality', date: '2026-12-01' },
    { title: 'Workflow automation', category: 'tech talks', date: '2026-12-02' },
    { title: 'Agent architecture', tags: 'ai', date: '2026-12-03' },
    { title: 'Tool discovery', tags: 'mcp, AI', date: '2026-01-01' },
  ];
  assert.deepEqual(
    getRelatedTalks(rows, current).map(({ recording }) => recording.title),
    ['Tool discovery', 'Agent architecture', 'Workflow automation', 'MCP quality'],
  );
  assert.deepEqual(getRelatedTalks(rows, current)[0].sharedTags, ['mcp', 'AI']);
});

test('the current talk, duplicate routes, and missing titles are excluded', () => {
  const current = { title: ' Our Recording ', tags: 'MCP' };
  const rows = [
    current,
    { title: 'our   recording', tags: 'MCP' },
    { title: 'Next talk', tags: 'MCP' },
    { title: ' NEXT TALK ', tags: 'mcp' },
    null,
    { title: 0, tags: 'MCP' },
    { title: '0', tags: 'MCP' },
  ];
  assert.deepEqual(getRelatedTalks(rows, current).map(({ recording }) => recording.title), ['Next talk']);
  assert.deepEqual(getRelatedTalks(rows, null), []);
});

test('title topics provide relevant recommendations when tags and category are absent', () => {
  const current = { title: 'Semantic evaluation for regional quality' };
  const rows = [
    { title: 'An introduction to our tech talks', date: '2026-12-03' },
    { title: 'Quality engineering with AI', date: '2026-10-01' },
    { title: 'Semantic evaluation for AI systems', date: '2026-09-01' },
  ];
  assert.deepEqual(
    getRelatedTalks(rows, current).map(({ recording }) => recording.title),
    ['Semantic evaluation for AI systems', 'Quality engineering with AI'],
  );
});

test('unrelated talks do not pad a short relevant selection', () => {
  const current = { title: 'Current recording', tags: 'MCP' };
  const rows = [
    { title: 'Transport protocols', tags: 'MCP', date: '2026-10-01' },
    { title: 'Prompt testing', tags: 'Evals', date: '2026-12-01' },
  ];
  assert.equal(getRelatedTalks(rows, current).length, 1);
});

test('without topic matches the fallback is four recent recordings, not a false relationship', () => {
  const current = { title: 'Unknown subject', tags: '0', category: 0 };
  const rows = [1, 2, 3, 4, 5].map((day) => ({
    title: `Recording ${day}`, date: `2026-12-0${day}`,
  }));
  const matches = getRelatedTalks(rows, current);
  assert.deepEqual(matches.map(({ recording }) => recording.title), [
    'Recording 5', 'Recording 4', 'Recording 3', 'Recording 2',
  ]);
  assert(matches.every((match) => match.relevance === 0));
});

test('recommendation dates accept sheet serials and ISO dates but omit empty/invalid values', () => {
  assert.equal(getTalkDate('46056').toISOString().slice(0, 10), '2026-02-03');
  assert.equal(getTalkDate('2026-12-03').toISOString().slice(0, 10), '2026-12-03');
  [null, 0, '0', '', 'not a date', '2026-02-31']
    .forEach((value) => assert.equal(getTalkDate(value), null));
});
