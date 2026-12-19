import assert from 'node:assert/strict';
import test from 'node:test';
import { getRequiredConstructionWorkPoints, RESIDENCES } from './residence.js';

test('reduces Work Points only for the first tutorial residence and shop of each type', () => {
  assert.equal(getRequiredConstructionWorkPoints('house_poor1', 1), 1_000);
  assert.equal(getRequiredConstructionWorkPoints('house_poor1', 2), RESIDENCES.house_poor1.workPoints);
  assert.equal(getRequiredConstructionWorkPoints('shop_rice', 1), 1_000);
  assert.equal(getRequiredConstructionWorkPoints('shop_rice', 2), RESIDENCES.shop_rice.workPoints);
  assert.equal(getRequiredConstructionWorkPoints('shop_fish', 1), 1_000);
  assert.equal(getRequiredConstructionWorkPoints('shop_fish', 2), RESIDENCES.shop_fish.workPoints);
  assert.equal(getRequiredConstructionWorkPoints('house_poor2', 1), RESIDENCES.house_poor2.workPoints);
});

test('rejects invalid construction numbers', () => {
  assert.throws(() => getRequiredConstructionWorkPoints('house_poor1', 0), RangeError);
});
