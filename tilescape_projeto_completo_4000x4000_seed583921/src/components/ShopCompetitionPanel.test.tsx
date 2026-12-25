import assert from 'node:assert/strict';
import test from 'node:test';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import ShopCompetitionPanel from './ShopCompetitionPanel.js';

test('renders fractional competition values and a view action for each shop', () => {
  const markup = renderToStaticMarkup(
    createElement(ShopCompetitionPanel, {
      summary: {
        productId: 'alcohol',
        shops: [{
          id: 'shop-id',
          type: 'shop_alcohol',
          buildingNumber: 2,
          ownerName: 'Jogador Exemplo',
          price: 3.5,
          stockAvailable: 4,
          capacityAvailable: 2.75,
          offer: 2.75,
          averageAssociatedBenefit: 0.123456789123,
          associatedBenefitVariance: 0.25,
          associatedBenefitVarianceAroundCenter: 0.75,
          potentialDemand: 3.70370367369,
        }],
      },
      isLoading: false,
      error: '',
      onViewBuilding: () => undefined,
      onClose: () => undefined,
    }),
  );

  assert.match(markup, /Benefício médio/);
  assert.match(markup, /Demanda potencial/);
  assert.match(markup, /<th scope="col">Dono<\/th>/);
  assert.match(markup, /Jogador Exemplo/);
  assert.match(markup, /0,123456789123/);
  assert.match(markup, /Variância: 0,25/);
  assert.match(markup, /Variância em torno do centro \(1\): 0,75/);
  assert.match(markup, /3,70370367369/);
  assert.match(markup, />Ver</);
});
