import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const {
  computeKpiVariations,
  comparisonWindows,
  formatKpiVariation
} = require('../web/assets/js/kpi-variation.js');

const indexHtml = readFileSync(new URL('../web/index.html', import.meta.url), 'utf8');
const appScript = readFileSync(new URL('../web/assets/js/app.js', import.meta.url), 'utf8');
const stylesCss = readFileSync(new URL('../web/assets/css/styles.css', import.meta.url), 'utf8');

function assertClose(actual, expected, message) {
  assert.equal(typeof actual, 'number', message || 'debe devolver un número');
  assert.ok(Number.isFinite(actual), message || 'debe devolver un número finito');
  assert.ok(
    Math.abs(actual - expected) < 1e-9,
    message || `se esperaba ${expected} y se obtuvo ${actual}`
  );
}

function allNull() {
  return {
    importe_medio: null,
    compraventas: null,
    precio_m2: null,
    superficie: null
  };
}

function monthKey(index) {
  const year = Math.floor(index / 12);
  const month = index % 12 + 1;

  return `${year}-${String(month).padStart(2, '0')}`;
}

function monthsBetween(start, count) {
  const [year, month] = String(start).split('-').map(Number);
  const startIndex = year * 12 + month - 1;

  return Array.from({ length: count }, (_, index) => monthKey(startIndex + index));
}

function buildRows(periods, createValues) {
  return periods.map((periodo, index) => ({
    periodo,
    ...createValues(periodo, index)
  }));
}

function makeValidRows() {
  return buildRows(monthsBetween('2025-01', 12), () => ({
    compraventas: 10,
    importe_medio: 200000,
    precio_m2: 2000
  }));
}

// Dataset con ponderaciones y valores distintos en cada mes para comprobar
// que las medias de precio no son medias simples.
const referenceRows = [
  { periodo: '2025-01', compraventas: 10, importe_medio: 200000, precio_m2: 2000 },
  { periodo: '2025-02', compraventas: 30, importe_medio: 100000, precio_m2: 3000 },
  { periodo: '2025-03', compraventas: 20, importe_medio: 150000, precio_m2: 2500 },
  { periodo: '2025-04', compraventas: 40, importe_medio: 120000, precio_m2: 2000 },
  { periodo: '2025-05', compraventas: 50, importe_medio: 180000, precio_m2: 2200 },
  { periodo: '2025-06', compraventas: 50, importe_medio: 200000, precio_m2: 2100 }
];

const currentRows = [
  { periodo: '2025-07', compraventas: 40, importe_medio: 180000, precio_m2: 2400 },
  { periodo: '2025-08', compraventas: 60, importe_medio: 210000, precio_m2: 2500 },
  { periodo: '2025-09', compraventas: 30, importe_medio: 250000, precio_m2: 2600 },
  { periodo: '2025-10', compraventas: 20, importe_medio: 260000, precio_m2: 2700 },
  { periodo: '2025-11', compraventas: 50, importe_medio: 190000, precio_m2: 2300 },
  { periodo: '2025-12', compraventas: 80, importe_medio: 230000, precio_m2: 2800 }
];

const weightedRows = [...referenceRows, ...currentRows];

test('las ventanas comparan los seis meses seleccionados con los seis anteriores', () => {
  assert.deepEqual(comparisonWindows('2026-09'), {
    current: ['2026-04', '2026-05', '2026-06', '2026-07', '2026-08', '2026-09'],
    reference: ['2025-10', '2025-11', '2025-12', '2026-01', '2026-02', '2026-03']
  });

  assert.deepEqual(comparisonWindows('2025-12'), {
    current: ['2025-07', '2025-08', '2025-09', '2025-10', '2025-11', '2025-12'],
    reference: ['2025-01', '2025-02', '2025-03', '2025-04', '2025-05', '2025-06']
  });

  assert.equal(comparisonWindows('2025-13'), null);
  assert.equal(comparisonWindows(''), null);
  assert.equal(comparisonWindows(null), null);
});

test('el importe medio se pondera por compraventas en cada ventana', () => {
  const rows = [
    ...buildRows(monthsBetween('2025-01', 6), (periodo, index) => ({
      compraventas: index === 0 ? 10 : 30,
      importe_medio: index === 0 ? 100000 : 300000,
      precio_m2: 2000
    })),
    ...buildRows(monthsBetween('2025-07', 6), () => ({
      compraventas: 10,
      importe_medio: 300000,
      precio_m2: 2000
    }))
  ];

  const result = computeKpiVariations(rows, '2025-12');
  const weightedReference = (10 * 100000 + 5 * 30 * 300000) / (10 + 5 * 30);
  const expected = (300000 - weightedReference) / weightedReference * 100;
  const simpleMean = (100000 + 5 * 300000) / 6;
  const simpleVariation = (300000 - simpleMean) / simpleMean * 100;

  assertClose(result.importe_medio, expected);
  assert.ok(
    Math.abs(result.importe_medio - simpleVariation) > 1,
    'no debe usar una media simple de los meses'
  );
});

test('las compraventas comparan la suma de los seis meses de cada ventana', () => {
  const rows = [
    ...buildRows(monthsBetween('2025-01', 6), () => ({
      compraventas: 10,
      importe_medio: 200000,
      precio_m2: 2000
    })),
    ...buildRows(monthsBetween('2025-07', 6), () => ({
      compraventas: 15,
      importe_medio: 200000,
      precio_m2: 2000
    }))
  ];

  const result = computeKpiVariations(rows, '2025-12');

  assertClose(result.compraventas, (90 - 60) / 60 * 100);
});

test('el precio por m² se pondera por compraventas en cada ventana', () => {
  const rows = [
    ...buildRows(monthsBetween('2025-01', 6), (periodo, index) => ({
      compraventas: index === 0 ? 10 : 30,
      importe_medio: 200000,
      precio_m2: index === 0 ? 1000 : 2000
    })),
    ...buildRows(monthsBetween('2025-07', 6), () => ({
      compraventas: 10,
      importe_medio: 200000,
      precio_m2: 2000
    }))
  ];

  const result = computeKpiVariations(rows, '2025-12');
  const weightedReference = (10 * 1000 + 5 * 30 * 2000) / (10 + 5 * 30);
  const expected = (2000 - weightedReference) / weightedReference * 100;
  const simpleMean = (1000 + 5 * 2000) / 6;
  const simpleVariation = (2000 - simpleMean) / simpleMean * 100;

  assertClose(result.precio_m2, expected);
  assert.ok(
    Math.abs(result.precio_m2 - simpleVariation) > 1,
    'no debe usar una media simple de los meses'
  );
});

test('la superficie estimada se calcula en cada ventana y después se compara', () => {
  const currentSales = currentRows.reduce((sum, row) => sum + row.compraventas, 0);
  const referenceSales = referenceRows.reduce((sum, row) => sum + row.compraventas, 0);
  const currentImporte = currentRows.reduce(
    (sum, row) => sum + row.importe_medio * row.compraventas,
    0
  ) / currentSales;
  const referenceImporte = referenceRows.reduce(
    (sum, row) => sum + row.importe_medio * row.compraventas,
    0
  ) / referenceSales;
  const currentPrecio = currentRows.reduce(
    (sum, row) => sum + row.precio_m2 * row.compraventas,
    0
  ) / currentSales;
  const referencePrecio = referenceRows.reduce(
    (sum, row) => sum + row.precio_m2 * row.compraventas,
    0
  ) / referenceSales;
  const currentSurface = currentImporte / currentPrecio;
  const referenceSurface = referenceImporte / referencePrecio;
  const expected = (currentSurface - referenceSurface) / referenceSurface * 100;

  assertClose(computeKpiVariations(weightedRows, '2025-12').superficie, expected);
});

test('las medias ponderadas, compraventas y superficie usan el dataset completo', () => {
  const result = computeKpiVariations(weightedRows, '2025-12');
  const currentSales = 280;
  const referenceSales = 200;
  const currentImporte = 60400000 / currentSales;
  const referenceImporte = 31800000 / referenceSales;
  const currentPrecio = 717000 / currentSales;
  const referencePrecio = 455000 / referenceSales;

  assertClose(
    result.importe_medio,
    (currentImporte - referenceImporte) / referenceImporte * 100
  );
  assertClose(result.compraventas, (currentSales - referenceSales) / referenceSales * 100);
  assertClose(
    result.precio_m2,
    (currentPrecio - referencePrecio) / referencePrecio * 100
  );
  assertClose(
    result.superficie,
    (
      currentImporte / currentPrecio - referenceImporte / referencePrecio
    ) / (referenceImporte / referencePrecio) * 100
  );
});

test('sin los doce meses necesarios no se calcula ninguna variación', () => {
  const elevenMonths = makeValidRows().filter(row => row.periodo !== '2025-01');

  assert.deepEqual(computeKpiVariations(elevenMonths, '2025-12'), allNull());
  assert.deepEqual(computeKpiVariations(makeValidRows(), '2026-01'), allNull());
  assert.deepEqual(computeKpiVariations([], '2025-12'), allNull());
});

test('un mes ausente o desconocido en el periodo actual anula las variaciones', () => {
  const missingMonth = makeValidRows().filter(row => row.periodo !== '2025-09');

  assert.deepEqual(computeKpiVariations(missingMonth, '2025-12'), allNull());

  const unknownMonth = makeValidRows().map(row =>
    row.periodo === '2025-09'
      ? { periodo: row.periodo, compraventas: null, importe_medio: null, precio_m2: null }
      : row
  );

  assert.deepEqual(computeKpiVariations(unknownMonth, '2025-12'), allNull());
});

test('un mes ausente o desconocido en el periodo de referencia anula las variaciones', () => {
  const missingMonth = makeValidRows().filter(row => row.periodo !== '2025-03');

  assert.deepEqual(computeKpiVariations(missingMonth, '2025-12'), allNull());

  const unknownMonth = makeValidRows().map(row =>
    row.periodo === '2025-03'
      ? { periodo: row.periodo, compraventas: null, importe_medio: null, precio_m2: null }
      : row
  );

  assert.deepEqual(computeKpiVariations(unknownMonth, '2025-12'), allNull());
});

test('la falta de un indicador no impide calcular los demás', () => {
  const rowsWithoutPrice = makeValidRows().map(row =>
    row.periodo === '2025-08' ? { ...row, precio_m2: null } : row
  );
  const withoutPrice = computeKpiVariations(rowsWithoutPrice, '2025-12');

  assertClose(withoutPrice.importe_medio, 0);
  assertClose(withoutPrice.compraventas, 0);
  assert.equal(withoutPrice.precio_m2, null);
  assert.equal(withoutPrice.superficie, null);

  const rowsWithoutImporte = makeValidRows().map(row =>
    row.periodo === '2025-02' ? { ...row, importe_medio: undefined } : row
  );
  const withoutImporte = computeKpiVariations(rowsWithoutImporte, '2025-12');

  assert.equal(withoutImporte.importe_medio, null);
  assertClose(withoutImporte.compraventas, 0);
  assertClose(withoutImporte.precio_m2, 0);
  assert.equal(withoutImporte.superficie, null);
});

test('los denominadores cero no producen variaciones inválidas', () => {
  const zeroReferenceSales = makeValidRows().map(row =>
    row.periodo <= '2025-06' ? { ...row, compraventas: 0 } : row
  );

  assert.deepEqual(computeKpiVariations(zeroReferenceSales, '2025-12'), allNull());

  const zeroReferencePrice = makeValidRows().map(row =>
    row.periodo <= '2025-06' ? { ...row, precio_m2: 0 } : row
  );
  const withoutPriceReference = computeKpiVariations(zeroReferencePrice, '2025-12');

  assertClose(withoutPriceReference.importe_medio, 0);
  assertClose(withoutPriceReference.compraventas, 0);
  assert.equal(withoutPriceReference.precio_m2, null);
  assert.equal(withoutPriceReference.superficie, null);

  const zeroReferenceImporte = makeValidRows().map(row =>
    row.periodo <= '2025-06' ? { ...row, importe_medio: 0 } : row
  );
  const withoutImporteReference = computeKpiVariations(zeroReferenceImporte, '2025-12');

  assert.equal(withoutImporteReference.importe_medio, null);
  assertClose(withoutImporteReference.compraventas, 0);
  assertClose(withoutImporteReference.precio_m2, 0);
  assert.equal(withoutImporteReference.superficie, null);

  const zeroCurrentSales = makeValidRows().map(row =>
    row.periodo > '2025-06' ? { ...row, compraventas: 0 } : row
  );
  const withoutCurrentSales = computeKpiVariations(zeroCurrentSales, '2025-12');

  assert.equal(withoutCurrentSales.importe_medio, null);
  assertClose(withoutCurrentSales.compraventas, -100);
  assert.equal(withoutCurrentSales.precio_m2, null);
  assert.equal(withoutCurrentSales.superficie, null);

  const zeroCurrentPrice = makeValidRows().map(row =>
    row.periodo === '2025-09' ? { ...row, precio_m2: 0 } : row
  );
  const withoutCurrentPrice = computeKpiVariations(zeroCurrentPrice, '2025-12');

  assertClose(withoutCurrentPrice.importe_medio, 0);
  assertClose(withoutCurrentPrice.compraventas, 0);
  assert.equal(withoutCurrentPrice.precio_m2, null);
  assert.equal(withoutCurrentPrice.superficie, null);

  const zeroCurrentImporte = makeValidRows().map(row =>
    row.periodo > '2025-06' ? { ...row, importe_medio: 0 } : row
  );
  const withoutCurrentImporte = computeKpiVariations(zeroCurrentImporte, '2025-12');

  assert.equal(withoutCurrentImporte.importe_medio, null);
  assertClose(withoutCurrentImporte.compraventas, 0);
  assertClose(withoutCurrentImporte.precio_m2, 0);
  assert.equal(withoutCurrentImporte.superficie, null);
});

test('las variaciones positivas, negativas y nulas se calculan sin redondear', () => {
  const positive = computeKpiVariations(weightedRows, '2025-12');

  Object.values(positive).forEach(value => {
    assert.ok(value > 0, 'el dataset ponderado debe producir variaciones positivas');
  });

  const negativeRows = buildRows(monthsBetween('2025-01', 12), (periodo, index) => ({
    compraventas: index < 6 ? 20 : 10,
    importe_medio: index < 6 ? 300000 : 200000,
    precio_m2: index < 6 ? 2500 : 2000
  }));
  const negative = computeKpiVariations(negativeRows, '2025-12');

  Object.values(negative).forEach(value => {
    assert.ok(value < 0, 'con caídas en ambos periodos la variación debe ser negativa');
  });

  const zero = computeKpiVariations(makeValidRows(), '2025-12');

  assert.equal(zero.importe_medio, 0);
  assert.equal(zero.compraventas, 0);
  assert.equal(zero.precio_m2, 0);
  assert.equal(zero.superficie, 0);
});

test('la presentación distingue subidas, bajadas, cero y ausencia de variación', () => {
  assert.deepEqual(formatKpiVariation(12.34), {
    direction: 'up',
    arrow: '↑',
    text: '+12,3 %'
  });
  assert.deepEqual(formatKpiVariation(-17.9), {
    direction: 'down',
    arrow: '↓',
    text: '−17,9 %'
  });
  assert.deepEqual(formatKpiVariation(0), {
    direction: 'flat',
    arrow: '',
    text: '0 %'
  });
  assert.deepEqual(formatKpiVariation(-0), {
    direction: 'flat',
    arrow: '',
    text: '0 %'
  });

  // Las variaciones pequeñas conservan su dirección aunque el redondeo a un
  // decimal las mostraría como cero.
  assert.deepEqual(formatKpiVariation(0.034), {
    direction: 'up',
    arrow: '↑',
    text: '+0,03 %'
  });
  assert.deepEqual(formatKpiVariation(-0.047), {
    direction: 'down',
    arrow: '↓',
    text: '−0,05 %'
  });

  [null, undefined, NaN, Infinity, -Infinity, '1'].forEach(value => {
    assert.equal(formatKpiVariation(value), null, `${String(value)} no debe mostrarse`);
  });
});

test('cambiar el mes seleccionado actualiza las ventanas y las variaciones', () => {
  const rows = buildRows(monthsBetween('2024-07', 18), periodo => ({
    compraventas: 10,
    importe_medio:
      periodo <= '2025-03' ? 100000 : periodo <= '2025-09' ? 200000 : 300000,
    precio_m2: 2000
  }));

  const december = computeKpiVariations(rows, '2025-12');
  const september = computeKpiVariations(rows, '2025-09');
  const june = computeKpiVariations(rows, '2025-06');
  const may = computeKpiVariations(rows, '2025-05');

  assertClose(december.importe_medio, (250000 - 150000) / 150000 * 100);
  assertClose(december.superficie, (250000 - 150000) / 150000 * 100);
  assertClose(december.compraventas, 0);
  assertClose(december.precio_m2, 0);

  assertClose(september.importe_medio, (200000 - 100000) / 100000 * 100);
  assertClose(september.superficie, (200000 - 100000) / 100000 * 100);

  assertClose(june.importe_medio, (150000 - 100000) / 100000 * 100);
  assert.deepEqual(may, allNull(), 'sin histórico suficiente para mayo no hay variaciones');
});

test('la disponibilidad se comprueba por indicador sin valores ausentes como cero', () => {
  const rows = makeValidRows().map(row =>
    row.periodo === '2025-04'
      ? { ...row, compraventas: null }
      : row
  );
  const result = computeKpiVariations(rows, '2025-12');

  assert.deepEqual(result, allNull(), 'sin compraventas válidas no hay KPI calculable');

  const invalidPeriods = ['', null, undefined, '2025-00', '2025-13', '2025'];
  invalidPeriods.forEach(period => {
    assert.deepEqual(computeKpiVariations(makeValidRows(), period), allNull());
  });
});

test('el dashboard integra las variaciones en las tarjetas KPI con etiqueta breve y ayuda accesible', () => {
  const modulePosition = indexHtml.indexOf('assets/js/kpi-variation.js');
  const appPosition = indexHtml.indexOf('assets/js/app.js');

  assert.ok(modulePosition >= 0, 'falta el módulo de variaciones');
  assert.ok(modulePosition < appPosition, 'el módulo debe cargarse antes de app.js');
  assert.ok(appScript.includes('computeKpiVariations'), 'app.js debe usar el módulo compartido');
  assert.ok(appScript.includes('formatKpiVariation'), 'app.js debe presentar las variaciones con el módulo');
  assert.ok(appScript.includes('renderKpiVariations'), 'app.js debe actualizar las variaciones al cambiar de periodo');
  assert.ok(appScript.includes('hideKpiVariations'), 'app.js debe ocultar las variaciones sin datos');
  assert.ok(appScript.includes("querySelector('.kpi-variation-arrow')"), 'app.js debe actualizar la flecha de la variación');
  assert.ok(appScript.includes("querySelector('.kpi-variation-amount')"), 'app.js debe actualizar la cifra de la variación');
  assert.ok(appScript.includes('closeKpiInfoHelp'), 'app.js debe cerrar la ayuda al ocultar una variación');
  assert.ok(indexHtml.includes('% var. semestral'), 'cada variación debe mostrar una etiqueta breve');
  assert.equal(
    (indexHtml.match(/% var\. semestral/g) || []).length,
    8,
    'las ocho tarjetas deben llevar la etiqueta breve'
  );

  [
    'summary-ticket',
    'summary-sales',
    'summary-price',
    'summary-size',
    'cp-ticket',
    'cp-sales',
    'cp-price',
    'cp-size'
  ].forEach(base => {
    const variationId = `${base}-variation`;
    const infoId = `${base}-info`;
    const helpId = `${base}-help`;

    assert.match(
      indexHtml,
      new RegExp(`id="${variationId}"[^>]*hidden`),
      `la zona de variación ${variationId} debe existir oculta por defecto`
    );
    assert.match(
      indexHtml,
      new RegExp(`id="${infoId}"[^>]*data-kpi-help`),
      `falta el icono de información ${infoId}`
    );
    assert.match(
      indexHtml,
      new RegExp(`id="${infoId}"[^>]*aria-label="[^"]+"`),
      `el icono de información ${infoId} debe tener nombre accesible`
    );
    assert.match(
      indexHtml,
      new RegExp(`id="${infoId}"[^>]*aria-expanded="false"`),
      `el icono de información ${infoId} debe declarar su estado`
    );
    assert.match(
      indexHtml,
      new RegExp(`id="${infoId}"[^>]*aria-controls="${helpId}"`),
      `el icono ${infoId} debe controlar su explicación`
    );
    assert.match(
      indexHtml,
      new RegExp(`id="${infoId}"[^>]*aria-describedby="${helpId}"`),
      `el icono ${infoId} debe asociarse a su explicación`
    );
    assert.match(
      indexHtml,
      new RegExp(`id="${helpId}"[^>]*role="tooltip"[^>]*hidden`),
      `falta la explicación ${helpId}`
    );
  });

  assert.equal(
    (indexHtml.match(/data-kpi-help/g) || []).length,
    8,
    'cada tarjeta KPI debe tener su icono de información'
  );
  assert.match(indexHtml, /media ponderada por compraventas/, 'la ayuda debe explicar la ponderación por compraventas');
  assert.match(indexHtml, /suma de compraventas/, 'la ayuda de compraventas debe explicar que se suman');
  assert.match(indexHtml, /importe medio ponderado dividido entre precio por m² ponderado/, 'la ayuda de superficie debe explicar su cálculo por ventana');
  assert.match(indexHtml, /\(actual − referencia\) \/ referencia × 100/, 'la ayuda debe incluir la fórmula de variación');
  assert.match(indexHtml, /Requiere los doce meses/, 'la ayuda debe aclarar que se necesitan los doce meses');

  assert.ok(
    !indexHtml.includes('Valores calculados sobre periodos agregados'),
    'la aclaración extensa debe sustituirse por la etiqueta breve de cada tarjeta'
  );
  assert.ok(!indexHtml.includes('kpi-note'), 'no debe quedar la nota general bajo las tarjetas');
  assert.match(stylesCss, /\.kpi-main\s*\{[\s\S]*?display:\s*flex[\s\S]*?align-items:\s*baseline/, 'la variación comparte la línea del valor principal');
  assert.match(stylesCss, /\.kpi-main\s*\{[\s\S]*?flex-wrap:\s*wrap[\s\S]*?align-items:\s*baseline/, 'la variación debe envolver a otra línea antes que solaparse');
  assert.match(stylesCss, /\.kpi-variation\s*\{[\s\S]*?margin-left:\s*auto/, 'la variación debe quedar alineada a la derecha también si envuelve');
  assert.match(stylesCss, /\.kpi-variation-info\s*\{[\s\S]*?align-self:\s*center/, 'el icono de información debe alinearse con la línea de variación');
  assert.match(stylesCss, /@media \(max-width: 1600px\)\s*\{\s*\.summary-kpis\s*\{\s*grid-template-columns:\s*repeat\(2, minmax\(0, 1fr\)\);/, 'la cuadrícula de KPI debe pasar a dos columnas cuando la fila de cuatro queda estrecha');
  assert.match(stylesCss, /@media \(max-width: 900px\)\s*\{\s*\.kpi-grid\.summary-kpis\s*\{\s*grid-template-columns:\s*1fr;/, 'la cuadrícula de KPI debe pasar a una columna antes de que el valor y la variación se aprieten');
  assert.match(stylesCss, /\.kpi-variation-label\s*\{[\s\S]*?color:\s*var\(--kpi-foot\)/, 'la etiqueta breve debe tener tratamiento secundario');
  assert.match(stylesCss, /\.kpi-variation-arrow\[hidden\]\s*\{[\s\S]*?display:\s*none/, 'la flecha debe ocultarse en variaciones planas');
  assert.match(stylesCss, /\.kpi-variation--up[\s\S]*?--kpi-up/, 'las subidas deben usar el color positivo del tema');
  assert.match(stylesCss, /\.kpi-variation--down[\s\S]*?--kpi-down/, 'las bajadas deben usar el color negativo del tema');
  assert.match(stylesCss, /\.kpi-variation\[hidden\]\s*\{[\s\S]*?display:\s*none/, 'sin variación la zona debe quedar vacía');
  assert.match(stylesCss, /html\[data-theme="dark"\]\s*\{[\s\S]*?--kpi-up:/, 'el tema oscuro debe definir colores de variación');
  assert.match(stylesCss, /\.simulation-help\s*\{[\s\S]*?white-space:\s*normal/, 'la ayuda debe envolver el texto aunque herede nowrap');
});
