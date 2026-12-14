import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const {
  municipalitiesWithPostalData,
  postalCodesForMunicipality,
  resolvePostalSelection,
  postalRowsForLocation,
  locationForPostalCode
} = require('../web/assets/js/location-filter.js');

const rows = [
  {
    municipio: 'Málaga',
    cp: '29010',
    tipo_ambito: 'cp',
    periodo: '2026-09',
    precio_m2: 3000
  },
  {
    municipio: 'Málaga',
    cp: '29001',
    tipo_ambito: 'cp',
    periodo: '2026-08',
    precio_m2: 2800
  },
  {
    municipio: 'Ronda',
    cp: '29400',
    tipo_ambito: 'cp',
    periodo: '2026-09',
    precio_m2: 1500
  },
  {
    municipio: 'Álora',
    cp: '29500',
    tipo_ambito: 'cp',
    periodo: '2026-09',
    precio_m2: 1200
  },
  {
    municipio: 'Málaga',
    cp: 'Todos',
    tipo_ambito: 'provincia',
    periodo: '2026-09',
    precio_m2: 2400
  }
];

const homonyms = [
  {
    municipio: 'Marbella',
    cp: '29600',
    tipo_ambito: 'cp',
    periodo: '2026-09',
    precio_m2: 3500
  },
  {
    municipio: 'Ojén',
    cp: '29600',
    tipo_ambito: 'cp',
    periodo: '2026-09',
    precio_m2: 2500
  }
];

test('los municipios del selector salen de las filas de CP y se ordenan alfabéticamente', () => {
  assert.deepEqual(
    municipalitiesWithPostalData(rows),
    ['Álora', 'Málaga', 'Ronda']
  );
});

test('cada municipio solo ofrece sus propios códigos postales', () => {
  assert.deepEqual(
    postalCodesForMunicipality(rows, 'Málaga'),
    ['29001', '29010']
  );

  assert.deepEqual(
    postalCodesForMunicipality(rows, 'Ronda'),
    ['29400']
  );
});

test('el CP se conserva si pertenece al municipio y se corrige si no', () => {
  assert.deepEqual(
    resolvePostalSelection(rows, 'Málaga', '29010'),
    {
      municipio: 'Málaga',
      cp: '29010'
    }
  );

  assert.deepEqual(
    resolvePostalSelection(rows, 'Ronda', '29010'),
    {
      municipio: 'Ronda',
      cp: '29400'
    }
  );
});

test('sin datos para el municipio, la selección queda vacía y explicable', () => {
  assert.deepEqual(
    resolvePostalSelection([], 'Málaga', '29010'),
    {
      municipio: '',
      cp: ''
    }
  );
});

test('sin 29010, la preselección cae al primer CP de Málaga y luego al primer municipio', () => {
  const withoutDefault = rows.filter(row => row.cp !== '29010');

  assert.deepEqual(
    resolvePostalSelection(withoutDefault, 'Málaga', '29010'),
    {
      municipio: 'Málaga',
      cp: '29001'
    }
  );

  assert.deepEqual(
    resolvePostalSelection([rows[2]], 'Málaga', '29010'),
    {
      municipio: 'Ronda',
      cp: '29400'
    }
  );
});

test('las filas se filtran por municipio y CP, sin mezclar homónimos', () => {
  const selected = postalRowsForLocation(homonyms, 'Marbella', '29600');

  assert.equal(selected.length, 1);
  assert.equal(selected[0].municipio, 'Marbella');
});

test('al pulsar el mapa se prefiere el municipio actual si comparte el CP', () => {
  assert.deepEqual(
    locationForPostalCode(homonyms, '29600', 'Ojén'),
    { municipio: 'Ojén', cp: '29600' }
  );

  assert.deepEqual(
    locationForPostalCode(rows, '29400', 'Málaga'),
    { municipio: 'Ronda', cp: '29400' }
  );

  assert.equal(locationForPostalCode(rows, '99999', 'Málaga'), null);
});
