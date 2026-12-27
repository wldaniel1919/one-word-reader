import test from 'node:test';
import assert from 'node:assert/strict';
import { line, speakable } from '../voice/speakable.js';

test('normalizes punctuation into readable speech', () => {
  assert.equal(line(['Hello,', 'world!']).text, 'Hello, world!');
});

test('keeps a printed word mapped to a spoken word group', () => {
  const result = line(['2026']);
  assert.equal(result.w.length, 1);
  assert.ok(result.w[0] > 0);
  assert.match(speakable('2026'), /twenty/);
});

test('allocates more reading time to longer, multisyllabic words', () => {
  assert.ok(line(['beautiful']).w[0] > line(['cat']).w[0]);
});

test('adds a pause weight for sentence punctuation', () => {
  assert.ok(line(['hello,']).w[0] > line(['hello']).w[0]);
  assert.ok(line(['hello!']).w[0] > line(['hello']).w[0]);
});
