import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  getRecordingCategory, getRecordingTags, getRecordingSpeakers, getSpeakerName,
} from '../utils/recording-fields.js';

test('legacy tag remains a category, never a topic tag', () => {
  const row = { tag: ' Tech Talks ' };
  assert.equal(getRecordingCategory(row), 'Tech Talks');
  assert.deepEqual(getRecordingTags(row), []);
});

test('category and comma-separated tags remain independent', () => {
  const row = { category: ' MCP Community ', tag: 'Old category', tags: ' AI, MCP,, AI , mcp, C++ ' };
  assert.equal(getRecordingCategory(row), 'MCP Community');
  assert.deepEqual(getRecordingTags(row), ['AI', 'MCP', 'C++']);
});

test('an explicitly empty category does not restore a legacy category', () => {
  assert.equal(getRecordingCategory({ category: '', tag: 'Old category', tags: 'AI' }), '');
});

test('missing and Excel-empty fields do not become tags', () => {
  [undefined, null, '', '0', 0].forEach((value) => {
    assert.equal(getRecordingCategory({ category: value }), '');
    assert.deepEqual(getRecordingTags({ tags: value }), []);
    assert.deepEqual(getRecordingSpeakers({ speaker: value }), []);
  });
});

test('individual speakers split outside affiliations and deduplicate by name', () => {
  assert.deepEqual(getRecordingSpeakers({
    speaker: 'Ada (Research Manager, Lab; Team), Bea & Cal; Dana\nada (Another organization)',
  }), ['Ada (Research Manager, Lab; Team)', 'Bea', 'Cal', 'Dana']);
});

test('speaker identities retain names but not talk-specific affiliations', () => {
  assert.equal(getSpeakerName('  Ada   Lovelace (Research, Lab) '), 'Ada Lovelace');
  assert.equal(getSpeakerName("Cal O'Neil"), "Cal O'Neil");
});
