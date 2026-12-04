import assert from 'node:assert/strict';
import test from 'node:test';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import ConsumptionPanel from './ConsumptionPanel.js';

function renderPanel(scope: 'RESIDÊNCIA' | 'CIDADE') {
  return renderToStaticMarkup(
    createElement(ConsumptionPanel, {
      consumption: new Map(),
      baseConsumptionByProduct: { rice: 0.03 },
      isLoading: false,
      error: '',
      scope,
      onClose: () => undefined,
    }),
  );
}

test('shows the configured base consumption tooltip for municipal product icons only', () => {
  assert.match(renderPanel('CIDADE'), /title="Consumo base: 0,03 un\. por morador\/dia"/);
  assert.doesNotMatch(renderPanel('RESIDÊNCIA'), /title="Consumo base:/);
});
