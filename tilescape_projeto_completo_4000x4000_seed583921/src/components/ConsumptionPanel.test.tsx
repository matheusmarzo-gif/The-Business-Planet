import assert from 'node:assert/strict';
import test from 'node:test';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import ConsumptionPanel from './ConsumptionPanel.js';

function renderPanel(
  scope: 'RESIDÊNCIA' | 'CIDADE',
  options: {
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
