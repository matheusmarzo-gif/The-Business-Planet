import assert from 'node:assert/strict';
import test from 'node:test';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import CityZoneEditor from './CityZoneEditor.js';
import type { CityAssembly } from '../types/city.js';

const city: CityAssembly = {
  id: 'city-id',
  name: 'Cidade de Teste',
  centerX: 100,
  centerY: 100,
  minimumWage: 1,
  population: 0,
  wellbeing: 0,
  economy: 0,
  zones: [
    {
      id: 'zone-urban',
      cityId: 'city-id',
      type: 'urban',
      minX: 2310,
      minY: 1942,
      maxX: 2312,
      maxY: 1951,
    },
    {
      id: 'zone-rural',
      cityId: 'city-id',
      type: 'rural',
      minX: 2400,
      minY: 2000,
      maxX: 2410,
      maxY: 2010,
    },
  ],
};

test('marks the selected municipal zone in the editor list', () => {
  const markup = renderToStaticMarkup(
    createElement(CityZoneEditor, {
      city,
      drawingType: null,
      selectedZoneId: 'zone-urban',
      isSaving: false,
      error: '',
      onDraw: () => undefined,
      onSelect: () => undefined,
      onDelete: () => undefined,
      onClose: () => undefined,
    }),
  );

  assert.match(markup, /city-zone-row selected/);
  assert.match(markup, /aria-pressed="true"[^>]*>X 2310–2312 · Y 1942–1951/);
  assert.match(markup, /aria-pressed="false"[^>]*>X 2400–2410 · Y 2000–2010/);
});
