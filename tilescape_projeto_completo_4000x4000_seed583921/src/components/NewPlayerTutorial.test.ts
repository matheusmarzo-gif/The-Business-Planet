import assert from 'node:assert/strict';
import test from 'node:test';
import { getNextHiringNoon } from './NewPlayerTutorial.js';

test('schedules the next hiring noon in the same game day when before noon', () => {
  assert.equal(
    getNextHiringNoon('2026-01-02T10:00:00.000Z'),
    '2026-01-02T12:00:00.000Z',
  );
});

test('schedules the following day when the hiring noon has passed', () => {
  assert.equal(
    getNextHiringNoon('2026-01-02T12:00:01.000Z'),
    '2026-01-03T12:00:00.000Z',
  );
});

test('does not schedule a hiring time for invalid world clock values', () => {
  assert.equal(getNextHiringNoon(null), null);
  assert.equal(getNextHiringNoon('not-a-date'), null);
});
