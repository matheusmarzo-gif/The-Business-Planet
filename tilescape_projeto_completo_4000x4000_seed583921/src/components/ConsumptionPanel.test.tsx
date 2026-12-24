import assert from 'node:assert/strict';
import test from 'node:test';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import type { BasketType } from '../types/commerce.js';
import ConsumptionPanel, { type ProductConsumption } from './ConsumptionPanel.js';

function renderPanel(
  scope: 'RESIDÊNCIA' | 'CIDADE',
  options: {
    consumption?: Map<string, ProductConsumption>;
    commerceBasketCosts?: Partial<Record<BasketType, number>> | null;
    baseConsumptionByProduct?: Record<string, number>;
    wellbeingContributionByProduct?: Record<string, number>;
    wellbeingContributionDetailsByProduct?: Record<
      string,
      { ownContribution: number; substitutions: { productId: string; contribution: number }[] }
    >;
  } = {},
) {
  return renderToStaticMarkup(
    createElement(ConsumptionPanel, {
      consumption: new Map(),
      ...options,
      isLoading: false,
      error: '',
      scope,
      onClose: () => undefined,
    }),
  );
}

test('shows per-person basket costs in the last-day and monthly-average columns for residences', () => {
  const consumption = new Map<string, ProductConsumption>([
    [
      'rice',
      {
        productId: 'rice',
        lastDayPerPerson: 2,
        lastDayDesiredPerPerson: 2,
        monthPerPerson: 1,
        monthDesiredPerPerson: 1,
        lastDayAveragePrice: 3,
        monthAveragePrice: 4,
      },
    ],
    [
      'wheat',
      {
        productId: 'wheat',
        lastDayPerPerson: 0.5,
        lastDayDesiredPerPerson: 0.5,
        monthPerPerson: 0.25,
        monthDesiredPerPerson: 0.25,
        lastDayAveragePrice: 8,
        monthAveragePrice: 4,
      },
    ],
  ]);
  const commerceBasketCosts: Record<BasketType, number> = {
    basic: 12,
    intermediate: 13,
    advanced: 14,
    goods: 15,
    noble: 16,
    goodsIntermediate: 17,
    goodsAdvanced: 18,
    goodsNoble: 19,
  };
  const residenceMarkup = renderPanel('RESIDÊNCIA', {
    consumption,
    commerceBasketCosts,
  });

  assert.match(
    residenceMarkup,
    /<div class="consumption-basket-group"><span>Cesta básica<\/span><span class="consumption-basket-cost"[^>]*>C\$ 10<\/span><span class="consumption-basket-cost"[^>]*>C\$ 5<\/span><span><\/span><span class="consumption-basket-reference-cost"[^>]*>C\$ 12<\/span>/,
  );
  const basketRows = [...residenceMarkup.matchAll(
    /<div class="consumption-basket-group">([\s\S]*?)<\/div>/g,
  )];
  assert.deepEqual(
    basketRows.map(([, row]) =>
      row?.match(/class="consumption-basket-reference-cost"[^>]*>([^<]*)/)?.[1] ?? null,
    ),
    ['C$ 12', 'C$ 13', 'C$ 14', 'C$ 16', 'C$ 15', 'C$ 17', 'C$ 18', 'C$ 19'],
  );
  assert.doesNotMatch(
    renderPanel('CIDADE', {
      consumption,
      commerceBasketCosts,
    }),
    /class="consumption-basket-(?:cost|reference-cost)"/,
  );
});

test('shows the configured base consumption tooltip for municipal product icons only', () => {
  assert.match(
    renderPanel('CIDADE', { baseConsumptionByProduct: { rice: 0.03 } }),
    /title="Consumo base: 0,03 un\. por morador\/dia"/,
  );
  assert.doesNotMatch(renderPanel('RESIDÊNCIA'), /title="Consumo base:/);
});

test('shows the current household wellbeing contribution on product icons only', () => {
  assert.match(
    renderPanel('RESIDÊNCIA', {
      wellbeingContributionByProduct: { rice: 25 },
      wellbeingContributionDetailsByProduct: {
        rice: {
          ownContribution: 12.5,
          substitutions: [{ productId: 'red_meat', contribution: 12.5 }],
        },
      },
    }),
    /title="Contribuição atual ao bem-estar: 25 pontos nos últimos 30 dias\. Contribuição própria: 12,5 pontos\. Contribui com 12,5 pontos para Carne vermelha\."/,
  );
  assert.doesNotMatch(
    renderPanel('CIDADE', { wellbeingContributionByProduct: { rice: 6.25 } }),
    /title="Contribuição atual ao bem-estar:/,
  );
});
