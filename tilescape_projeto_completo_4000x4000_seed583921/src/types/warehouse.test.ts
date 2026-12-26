import assert from 'node:assert/strict';
import test from 'node:test';
import {
  DEFAULT_WAREHOUSE_AUTOMATION_SETTINGS,
  getFirstWarehouseStartingStock,
  parseWarehouseAutomationSettings,
  supportsWarehouseSupplier,
} from './warehouse.js';

test('only the first free warehouse receives starting materials', () => {
  assert.deepEqual(getFirstWarehouseStartingStock(true), [
    { productId: 'wood', quantity: 200 },
    { productId: 'stone', quantity: 100 },
  ]);
  assert.deepEqual(getFirstWarehouseStartingStock(false), []);
});

test('warehouse automation settings require explicit boolean options', () => {
  assert.deepEqual(
    parseWarehouseAutomationSettings({
      collectorActive: true,
      supplierActive: false,
      equalizationActive: true,
    }),
    { collectorActive: true, supplierActive: false, equalizationActive: true },
  );
  assert.deepEqual(DEFAULT_WAREHOUSE_AUTOMATION_SETTINGS, {
    collectorActive: false,
    supplierActive: false,
    equalizationActive: false,
  });
  assert.equal(
    parseWarehouseAutomationSettings({
      collectorActive: true,
      supplierActive: false,
    }),
    null,
  );
  assert.equal(
    parseWarehouseAutomationSettings({
      collectorActive: 1,
      supplierActive: false,
      equalizationActive: false,
    }),
    null,
  );
  assert.equal(parseWarehouseAutomationSettings(null), null);
});

test('active suppliers are supported by warehouses and silos only', () => {
  assert.equal(supportsWarehouseSupplier('warehouse'), true);
  assert.equal(supportsWarehouseSupplier('silo'), true);
  assert.equal(supportsWarehouseSupplier('farm_wheat'), false);
});
