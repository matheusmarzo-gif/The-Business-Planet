import assert from 'node:assert/strict';
import test from 'node:test';
import { allocateFestivalImmigrants } from './immigration.js';
import { RESIDENCES } from './residence.js';

const residenceType = Object.values(RESIDENCES)
  .find((definition) => definition.kind === 'residence')?.type;
if (!residenceType) throw new Error('Nenhuma residência está configurada para os testes.');

test('festival immigration requires an open job and an available residence', () => {
  const home = {
    id: 'home-1',
    type: residenceType,
    status: 'completed' as const,
    rent: 1,
    occupants: 0,
  };

  assert.deepEqual(allocateFestivalImmigrants([home], 0), new Map());
  assert.deepEqual(allocateFestivalImmigrants([home], 1), new Map([['home-1', 1]]));

  const capacity = RESIDENCES[residenceType].capacity;
  assert.deepEqual(
    allocateFestivalImmigrants([{ ...home, occupants: capacity }], 1),
    new Map(),
  );
});
