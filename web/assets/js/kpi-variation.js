(function (root, factory) {
  const api = factory();

  if (typeof module === 'object' && module.exports) {
    module.exports = api;
  }

  if (root) {
    root.KpiVariation = api;
  }
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  const WINDOW_MONTHS = 6;
  const REQUIRED_MONTHS = WINDOW_MONTHS * 2;

  function parsePeriod(period) {
    const match = /^(\d{4})-(\d{2})$/.exec(String(period || ''));

    if (!match) return null;

    const year = Number(match[1]);
    const month = Number(match[2]);

    if (month < 1 || month > 12) return null;

    return year * 12 + (month - 1);
  }

  function formatPeriod(monthIndex) {
    const year = Math.floor(monthIndex / 12);
    const month = monthIndex % 12 + 1;

    return `${String(year).padStart(4, '0')}-${String(month).padStart(2, '0')}`;
  }

  // Ventana actual: seis meses terminados en el mes seleccionado.
  // Referencia: los seis meses inmediatamente anteriores.
  function comparisonWindows(selectedPeriod) {
    const endIndex = parsePeriod(selectedPeriod);

    if (endIndex === null) return null;

    const periods = Array.from({ length: REQUIRED_MONTHS }, (_, offset) =>
      formatPeriod(endIndex - (REQUIRED_MONTHS - 1 - offset))
    );

    return {
      current: periods.slice(WINDOW_MONTHS),
      reference: periods.slice(0, WINDOW_MONTHS)
    };
  }

  function isFiniteNumber(value) {
    return typeof value === 'number' && Number.isFinite(value);
  }

  function isNonNegativeAmount(value) {
    return isFiniteNumber(value) && value >= 0;
  }

  function isPositiveAmount(value) {
    return isFiniteNumber(value) && value > 0;
  }

  function indexByPeriod(rows) {
    const index = new Map();

    (rows || []).forEach(row => {
      if (!row || typeof row.periodo !== 'string' || index.has(row.periodo)) {
        return;
      }

      index.set(row.periodo, row);
    });

    return index;
  }

  function windowRows(index, periods) {
    const result = [];

    for (const period of periods) {
      const row = index.get(period);

      if (!row) return null;

      result.push(row);
    }

    return result;
  }

  // Media ponderada por compraventas mensuales. Se exige un valor positivo en
  // todos los meses de la ventana y un total de compraventas mayor que cero.
  function weightedMean(rows, valueKey) {
    let weightedSum = 0;
    let totalSales = 0;

    for (const row of rows) {
      const value = row[valueKey];
      const sales = row.compraventas;

      if (!isPositiveAmount(value) || !isNonNegativeAmount(sales)) return null;

      weightedSum += value * sales;
      totalSales += sales;
    }

    if (!(totalSales > 0)) return null;

    const mean = weightedSum / totalSales;

    return Number.isFinite(mean) ? mean : null;
  }

  function salesTotal(rows) {
    let total = 0;

    for (const row of rows) {
      if (!isNonNegativeAmount(row.compraventas)) return null;

      total += row.compraventas;
    }

    return total;
  }

  function percentageChange(current, reference) {
    if (!isFiniteNumber(current) || !isFiniteNumber(reference)) return null;
    if (reference === 0) return null;

    const change = (current - reference) / reference * 100;

    if (!Number.isFinite(change)) return null;

    // Normaliza -0 para que una variación nula sea siempre 0.
    return change === 0 ? 0 : change;
  }

  function weightedMeanChange(currentRows, referenceRows, valueKey) {
    const current = weightedMean(currentRows, valueKey);
    const reference = weightedMean(referenceRows, valueKey);

    if (current === null || reference === null) return null;

    return percentageChange(current, reference);
  }

  // La superficie estimada de cada ventana se obtiene del cociente entre
  // el importe medio ponderado y el precio por m² ponderado.
  function estimatedSurface(rows) {
    const importe = weightedMean(rows, 'importe_medio');
    const price = weightedMean(rows, 'precio_m2');

    if (importe === null || price === null || !(price > 0)) return null;

    const surface = importe / price;

    return Number.isFinite(surface) ? surface : null;
  }

  function surfaceChange(currentRows, referenceRows) {
    const current = estimatedSurface(currentRows);
    const reference = estimatedSurface(referenceRows);

    if (current === null || reference === null) return null;

    return percentageChange(current, reference);
  }

  function computeKpiVariations(rows, selectedPeriod) {
    const result = {
      importe_medio: null,
      compraventas: null,
      precio_m2: null,
      superficie: null
    };

    const windows = comparisonWindows(selectedPeriod);

    if (!windows) return result;

    const byPeriod = indexByPeriod(rows);
    const currentRows = windowRows(byPeriod, windows.current);
    const referenceRows = windowRows(byPeriod, windows.reference);

    if (!currentRows || !referenceRows) return result;

    // Cada indicador comprueba por separado sus propios datos.
    result.importe_medio = weightedMeanChange(
      currentRows,
      referenceRows,
      'importe_medio'
    );

    result.compraventas = percentageChange(
      salesTotal(currentRows),
      salesTotal(referenceRows)
    );

    result.precio_m2 = weightedMeanChange(
      currentRows,
      referenceRows,
      'precio_m2'
    );

    result.superficie = surfaceChange(currentRows, referenceRows);

    return result;
  }

  function formatMagnitude(value, fractionDigits) {
    return new Intl.NumberFormat('es-ES', {
      maximumFractionDigits: fractionDigits
    }).format(value);
  }

  // Conserva la dirección de variaciones pequeñas aunque el redondeo a un
  // decimal las mostraría como cero, aumentando la precisión solo si hace falta.
  function formatMagnitudeForVariation(variation) {
    const magnitude = Math.abs(variation);

    for (let digits = 1; digits <= 4; digits++) {
      if (Math.round(magnitude * 10 ** digits) !== 0) {
        return formatMagnitude(magnitude, digits);
      }
    }

    return formatMagnitude(magnitude, 4);
  }

  function formatKpiVariation(variation) {
    if (!isFiniteNumber(variation)) return null;

    if (variation === 0) {
      return { direction: 'flat', arrow: '', text: '0 %' };
    }

    const magnitude = formatMagnitudeForVariation(variation);

    if (variation > 0) {
      return { direction: 'up', arrow: '↑', text: `+${magnitude} %` };
    }

    return { direction: 'down', arrow: '↓', text: `−${magnitude} %` };
  }

  return {
    computeKpiVariations,
    comparisonWindows,
    formatKpiVariation
  };
});
