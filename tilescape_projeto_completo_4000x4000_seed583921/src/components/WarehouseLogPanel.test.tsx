import assert from 'node:assert/strict';
import test from 'node:test';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import WarehouseLogPanel from './WarehouseLogPanel.js';

test('recovers the destination of legacy Galpão supply records without showing its false balance', () => {
  const markup = renderToStaticMarkup(
    createElement(WarehouseLogPanel, {
      days: [{ day: '2026-12-11', workPoints: 10_000 }],
      events: [{
        day: '2026-12-11',
        linkedId: 'factory-id',
        buildingType: 'furniture_factory',
        productId: 'wood',
        direction: 'in',
        wanted: 3_803,
        moved: 32,
        workPoints: 520,
        phase: 'galpao_to_production',
        sourceId: 'galpao-id',
        sourceType: 'galpao',
        destinationId: 'galpao-id',
        destinationType: 'galpao',
        sourceStockBefore: 113,
        sourceStockAfter: 81,
        destinationStockBefore: 113,
        destinationStockAfter: 145,
        reason: 'no_work_points',
      }],
      isLoading: false,
      error: '',
      onClose: () => undefined,
    }),
  );

  assert.match(markup, /Galpão → Fábrica de Móveis/);
  assert.match(markup, /Galpão #galpao-i → Fábrica de Móveis #factory-/);
  assert.match(markup, /Galpão #galpao-i: 113 → 81/);
  assert.match(markup, /Saldo de destino incorreto no registro original/);
  assert.doesNotMatch(markup, /113 → 145/);
});
