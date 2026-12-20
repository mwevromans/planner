import { expect, it } from 'vitest';
import { cardPatch } from '../src/services/cards.js';
import { profilePatch } from '../src/services/profiles.js';
import { recurrencePatch } from '../src/services/recurrences.js';
import { rewardPatch } from '../src/services/rewards.js';

it.each([
  ['card', cardPatch], ['profile', profilePatch], ['recurrence', recurrencePatch], ['reward', rewardPatch],
])('lege %s-patch vult geen standaardwaarden in', (_naam, schema) => {
  expect(schema.parse({})).toEqual({});
});
