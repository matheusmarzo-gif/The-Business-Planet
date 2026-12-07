import assert from 'node:assert/strict';
import test from 'node:test';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import LocalDemandPanel from './LocalDemandPanel.js';
import { CONSUMPTION_PRODUCT_IDS } from '../types/commerceDemand.js';
import { calculateLocalDemandSummary } from '../types/localDemand.js';

test('shows local indicators and baskets in consumption order', () => {
  const summary = calculateLocalDemandSummary(
    [{
      id: 'home',
      occupants: 12,
      activeResidents: 8,
      dependentResidents: 4,
      employed: 5,
      wageTotal: 50,
      wellbeingContributionByProduct: new Map(
        CONSUMPTION_PRODUCT_IDS.map((productId) => [
          productId,
          productId === 'rice' ? 12.5 : 0,
        ] as const),
      ),
    }],
    [],
    3,
    new Map(CONSUMPTION_PRODUCT_IDS.map((productId) => [productId, 0.03] as const)),
  );
  const markup = renderToStaticMarkup(
    createElement(LocalDemandPanel, {
      summary,
      isLoading: false,
      error: '',
      onClose: () => undefined,
    }),
  );

  assert.match(markup, /Moradores ativos/);
  assert.match(markup, /Moradores dependentes/);
  assert.match(markup, /Moradores empregados/);
  assert.match(markup, /Vagas de emprego/);
  assert.match(markup, /Salário médio diário/);
  const basketNames = [
    'Cesta básica',
    'Cesta intermediária',
    'Cesta avançada',
    'Cesta nobre',
    'Cesta básica de bens',
    'Cesta intermediária de bens',
    'Cesta avançada de bens',
    'Cesta nobre de bens',
  ];
  const basketPositions = basketNames.map((name) => markup.indexOf(name));
  assert.ok(basketPositions.every((position) => position >= 0));
  assert.deepEqual(basketPositions, [...basketPositions].sort((a, b) => a - b));
  assert.match(markup, /Demanda Potencial Total/);
  assert.match(markup, /Oferta total/);
  assert.match(markup, /100% para as necessidades/);
  assert.match(markup, /Preço ponderado/);
  assert.match(markup, /Bem-estar médio/);
  assert.match(markup, /12,5 pts/);
});
