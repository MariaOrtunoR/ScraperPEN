
'use strict';

const DATA_URL = 'data/datos_resumen.json';
const GEO_URL = 'data/malaga.geojson';

const {
  municipalitiesWithPostalData,
  postalCodesForMunicipality,
  resolvePostalSelection,
  postalRowsForLocation,
  locationForPostalCode
} = window.LocationFilter;

const { computeKpiVariations, formatKpiVariation } = window.KpiVariation;

const state = {
  data: [], geojson: null, map: null, mapBounds: null, geoLayer: null, mapLoading: false,
  mapLegendCP: '', mapSelectionPanel: null,
  view: 'resumen',
  summaryPeriod: '', municipio: 'Málaga', cp: '29010', cpPeriod: '',
  summaryMetric: 'importe_medio',
  cpMetric: 'importe_medio',
  mapMetric: 'importe_medio',
  simulation: {
    salary: 1800,
    fixedExpenses: 0,
    savings: 25000,
    maxRatio: 35,
    years: 30,
    rate: 3,
    financed: 80,
    itpRate: 7,
    fixedPurchaseCosts: 1500,
    priceMin: 180000,
    priceMax: 280000,
    priceStep: 10000
  }
};

const $ = id => document.getElementById(id);
const numberFormat = new Intl.NumberFormat('es-ES', {
  maximumFractionDigits: 0,
  useGrouping: 'always'
});
const currencyFormat = new Intl.NumberFormat('es-ES', {
  style: 'currency',
  currency: 'EUR',
  maximumFractionDigits: 0,
  useGrouping: 'always'
});
const centsCurrencyFormat = new Intl.NumberFormat('es-ES', {
  style: 'currency',
  currency: 'EUR',
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
  useGrouping: 'always'
});
const decimalFormat = new Intl.NumberFormat('es-ES', {
  maximumFractionDigits: 1,
  useGrouping: 'always'
});

const metricConfig = {
  precio_m2: {
    label: 'Precio medio por m²',
    subtitle: 'Serie mensual · euros por metro cuadrado',
    format: value => `${numberFormat.format(value)} €/m²`
  },
  compraventas: {
    label: 'Compraventas',
    subtitle: 'Serie mensual · número de operaciones',
    format: value => numberFormat.format(value)
  },
  importe_medio: {
    label: 'Importe medio',
    subtitle: 'Serie mensual · euros por operación',
    format: value => currencyFormat.format(value)
  }
};

const kpiVariationTargets = {
  summary: {
    importe_medio: 'summary-ticket-variation',
    compraventas: 'summary-sales-variation',
    precio_m2: 'summary-price-variation',
    superficie: 'summary-size-variation'
  },
  cp: {
    importe_medio: 'cp-ticket-variation',
    compraventas: 'cp-sales-variation',
    precio_m2: 'cp-price-variation',
    superficie: 'cp-size-variation'
  }
};

function rowsForCP(cp = state.cp, municipio = state.municipio) {
  return postalRowsForLocation(state.data, municipio, cp);
}

function applyPostalSelection({ municipio, cp }) {
  state.municipio = municipio;
  state.cp = cp;
  state.cpPeriod = availablePeriods(rowsForCP())[0] || '';
}

function provincialRows() {
  return state.data
    .filter(row =>
      row.tipo_ambito === 'provincia' &&
      row.municipio === 'Málaga' &&
      row.cp === 'Todos'
    )
    .sort((a, b) => a.periodo.localeCompare(b.periodo));
}

function numeric(rows, key) {
  return rows.map(row => row[key]).filter(value =>
    typeof value === 'number' && Number.isFinite(value)
  );
}

function average(rows, key) {
  const values = numeric(rows, key);
  return values.length
    ? values.reduce((a, b) => a + b, 0) / values.length
    : null;
}

function total(rows, key) {
  const values = numeric(rows, key);
  return values.length
    ? values.reduce((a, b) => a + b, 0)
    : null;
}

function fmtPrice(value) {
  return value === null ? 'Sin datos' : `${numberFormat.format(value)} €/m²`;
}

function fmtMoney(value) {
  return value === null ? 'Sin datos' : currencyFormat.format(value);
}

function fmtMoneyCents(value) {
  return value === null ? 'Sin datos' : centsCurrencyFormat.format(value);
}

function fmtNumber(value) {
  return value === null ? 'Sin datos' : numberFormat.format(value);
}

function formatPeriod(period) {
  if (!period) return 'Sin datos';

  const [year, month] = period.split('-').map(Number);

  return new Intl.DateTimeFormat('es-ES', {
    month: 'long',
    year: 'numeric'
  }).format(new Date(year, month - 1, 1));
}

function shortPeriod(period) {
  if (!period) return 'Sin datos';

  const [year, month] = period.split('-');

  return `${
    ['Ene.', 'Feb.', 'Mar.', 'Abr.', 'May.', 'Jun.',
     'Jul.', 'Ago.', 'Sep.', 'Oct.', 'Nov.', 'Dic.'][Number(month) - 1]
  } ${year}`;
}

let closeKpiInfoHelp = () => {};

function updateKpiVariation(element, variation) {
  if (!element) return;

  const presentation = formatKpiVariation(variation);
  const arrow = element.querySelector('.kpi-variation-arrow');
  const amount = element.querySelector('.kpi-variation-amount');

  if (!presentation) {
    closeKpiInfoHelp(element);
    element.hidden = true;
    element.className = 'kpi-variation';

    if (arrow) {
      arrow.hidden = true;
      arrow.textContent = '';
    }

    if (amount) amount.textContent = '';
    return;
  }

  element.className = `kpi-variation kpi-variation--${presentation.direction}`;
  element.hidden = false;

  if (arrow) {
    arrow.textContent = presentation.arrow;
    arrow.hidden = !presentation.arrow;
  }

  if (amount) amount.textContent = presentation.text;
}

function hideKpiVariations(prefix) {
  const targets = kpiVariationTargets[prefix];

  if (!targets) return;

  Object.values(targets).forEach(id => updateKpiVariation($(id), null));
}

function renderKpiVariations(prefix, rows, period) {
  const targets = kpiVariationTargets[prefix];

  if (!targets) return;

  const variations = computeKpiVariations(rows, period);

  Object.entries(targets).forEach(([key, id]) => {
    updateKpiVariation($(id), variations[key]);
  });
}

function selectedRows(rows, period) {
  return rows.filter(row => row.periodo === period);
}

function availablePeriods(rows) {
  return [...new Set(rows.map(row => row.periodo))].sort().reverse();
}

function setupPicker({
  rootId,
  triggerId,
  menuId,
  chipId,
  getOptions,
  getSelected,
  setSelected,
  formatOption,
  onChange
}) {
  const root = $(rootId);
  const trigger = $(triggerId);
  const menu = $(menuId);
  const chip = $(chipId);

  if (!root || !trigger || !menu || !chip) return;

  trigger.setAttribute('aria-controls', menuId);

  const format = formatOption || shortPeriod;

  // Mantiene el listbox dentro del ancho visible aunque el selector esté
  // pegado a un borde de la pantalla en móvil.
  const fitMenu = () => {
    if (!root.classList.contains('open')) return;

    menu.style.left = '';
    menu.style.right = '';

    const rootRect = root.getBoundingClientRect();
    const menuRect = menu.getBoundingClientRect();
    const viewportWidth = document.documentElement.clientWidth;
    const margin = 8;
    let left = menuRect.left;

    if (left < margin) {
      left = margin;
    }

    if (left + menuRect.width > viewportWidth - margin) {
      left = Math.max(
        margin,
        viewportWidth - margin - menuRect.width
      );
    }

    menu.style.left = `${Math.round(left - rootRect.left)}px`;
    menu.style.right = 'auto';
  };

  const setOpen = open => {
    root.classList.toggle('open', open);
    trigger.setAttribute('aria-expanded', String(open));

    if (open) {
      fitMenu();
    } else {
      optionButtons().forEach(button => button.classList.remove('active'));
    }
  };

  const optionButtons = () =>
    [...menu.querySelectorAll('.period-option')];

  const focusOption = button => {
    if (!button) return;

    optionButtons().forEach(item => {
      item.classList.toggle('active', item === button);
    });

    button.focus();

    if (typeof button.scrollIntoView === 'function') {
      button.scrollIntoView({ block: 'nearest' });
    }
  };

  const openWithFocus = direction => {
    setOpen(true);

    const buttons = optionButtons();

    if (!buttons.length) return;

    const selected = buttons.find(
      button => button.getAttribute('aria-selected') === 'true'
    );

    const target =
      selected || (direction < 0 ? buttons[buttons.length - 1] : buttons[0]);

    focusOption(target);
  };

  const selectOption = value => {
    setOpen(false);
    setSelected(value);
    refresh();
    trigger.focus();
    onChange();
  };

  const refresh = () => {
    const options = getOptions();
    const selected = getSelected();

    chip.textContent = format(selected);

    menu.replaceChildren();

    options.forEach((value, index) => {
      const button = document.createElement('button');

      button.type = 'button';
      button.id = `${menuId}-option-${index}`;
      button.className = `period-option${value === selected ? ' selected' : ''}`;
      button.tabIndex = -1;
      button.dataset.value = value;

      button.setAttribute('role', 'option');
      button.setAttribute('aria-selected', String(value === selected));

      button.textContent = format(value);

      button.addEventListener('click', () => selectOption(value));

      menu.appendChild(button);
    });
  };

  trigger.addEventListener('click', () => {
    if (root.classList.contains('open')) {
      setOpen(false);
    } else {
      openWithFocus(1);
    }
  });

  trigger.addEventListener('keydown', event => {
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault();
      openWithFocus(event.key === 'ArrowDown' ? 1 : -1);
      return;
    }

    if (event.key === 'Escape' && root.classList.contains('open')) {
      event.preventDefault();
      setOpen(false);
      return;
    }

    if (event.key === 'Tab' && root.classList.contains('open')) {
      setOpen(false);
    }
  });

  menu.addEventListener('keydown', event => {
    const buttons = optionButtons();
    const index = buttons.indexOf(document.activeElement);

    if (event.key === 'Escape') {
      event.preventDefault();
      setOpen(false);
      trigger.focus();
      return;
    }

    if (event.key === 'Tab') {
      setOpen(false);
      return;
    }

    if (event.key === 'Enter' || event.key === ' ' || event.key === 'Spacebar') {
      event.preventDefault();

      if (index >= 0) {
        selectOption(buttons[index].dataset.value);
      }

      return;
    }

    if (!['ArrowDown', 'ArrowUp', 'Home', 'End'].includes(event.key)) {
      return;
    }

    event.preventDefault();

    if (!buttons.length) return;

    let next;

    if (event.key === 'Home') {
      next = 0;
    } else if (event.key === 'End') {
      next = buttons.length - 1;
    } else if (event.key === 'ArrowDown') {
      next = index < 0 ? 0 : (index + 1) % buttons.length;
    } else {
      next = index < 0
        ? buttons.length - 1
        : (index - 1 + buttons.length) % buttons.length;
    }

    focusOption(buttons[next]);
  });

  document.addEventListener('click', event => {
    if (!root.contains(event.target)) {
      setOpen(false);
    }
  });

  window.addEventListener('resize', fitMenu);

  refresh();

  return refresh;
}

let refreshCPPeriod = () => {};
let refreshCPPicker = () => {};
let refreshMunicipalityPicker = () => {};

function setupPickers() {
  setupPicker({
    rootId: 'period-picker-resumen',
    triggerId: 'period-trigger-resumen',
    menuId: 'period-menu-resumen',
    chipId: 'period-chip-resumen',

    getOptions: () => availablePeriods(provincialRows()),
    getSelected: () => state.summaryPeriod,
    setSelected: value => state.summaryPeriod = value,

    onChange: renderSummary
  });

  refreshMunicipalityPicker = setupPicker({
    rootId: 'municipio-picker',
    triggerId: 'municipio-trigger',
    menuId: 'municipio-menu',
    chipId: 'municipio-chip',

    formatOption: value => value,

    getOptions: () => municipalitiesWithPostalData(state.data),
    getSelected: () => state.municipio,

    setSelected: value => {
      hideMapLegend();
      applyPostalSelection(
        resolvePostalSelection(state.data, value, state.cp)
      );

      refreshCPPicker();
    },

    onChange: renderPostal
  });

  refreshCPPicker = setupPicker({
    rootId: 'cp-picker',
    triggerId: 'cp-trigger',
    menuId: 'cp-menu',
    chipId: 'cp-chip',

    formatOption: value => value,

    getOptions: () => postalCodesForMunicipality(state.data, state.municipio),
    getSelected: () => state.cp,

    setSelected: value => {
      hideMapLegend();
      state.cp = value;

      const periods = availablePeriods(rowsForCP());
      state.cpPeriod = periods[0] || '';

      refreshCPPeriod();
    },

    onChange: renderPostal
  });

  refreshCPPeriod = setupPicker({
    rootId: 'period-picker-codigos',
    triggerId: 'period-trigger-codigos',
    menuId: 'period-menu-codigos',
    chipId: 'period-chip-codigos',

    getOptions: () => availablePeriods(rowsForCP()),
    getSelected: () => state.cpPeriod,
    setSelected: value => state.cpPeriod = value,

    onChange: renderPostal
  });
}

function setupMetricButtons(selector, stateKey, renderFn) {
  document.querySelectorAll(selector).forEach(button => {
    button.addEventListener('click', () => {
      state[stateKey] =
        button.dataset.metric ||
        button.dataset.cpMetric ||
        button.dataset.mapMetric;

      document.querySelectorAll(selector).forEach(item => {
        const active =
          (item.dataset.metric ||
           item.dataset.cpMetric ||
           item.dataset.mapMetric) === state[stateKey];

        item.classList.toggle('active', active);
        item.setAttribute('aria-pressed', String(active));
      });

      renderFn();
    });
  });
}

function setupNavigation() {
  document.querySelectorAll('[data-view]').forEach(button => {
    button.addEventListener('click', () => activateView(button.dataset.view));
  });

  document.querySelectorAll('[data-go]').forEach(button => {
    button.addEventListener('click', () => activateView(button.dataset.go));
  });
}

function activateView(name) {
  state.view = name;

  const mainArea = document.querySelector('.main-area');

  mainArea.dataset.currentView = name;
  mainArea.scrollTop = 0;

  document.querySelectorAll('.view').forEach(view => {
    view.classList.toggle('active', view.id === `view-${name}`);
  });

  document.querySelectorAll('.nav-link').forEach(button => {
    const active = button.dataset.view === name;

    button.classList.toggle('active', active);

    if (active) {
      button.setAttribute('aria-current', 'page');

      if (typeof button.scrollIntoView === 'function') {
        button.scrollIntoView({ block: 'nearest', inline: 'nearest' });
      }
    } else {
      button.removeAttribute('aria-current');
    }
  });

  if (name === 'codigos') {
    if (!state.map && !state.mapLoading) {
      setTimeout(() => {
        initMap().catch(error => {
          state.mapLoading = false;
          console.error('Error al cargar el mapa:', error);

          showEmpty(
            $('postal-map'),
            `No se ha podido cargar el mapa: ${error.message}`
          );
        });
      }, 100);

    } else if (state.map) {
      // No se vuelve a encuadrar: se respeta el zoom que dejó el usuario.
      setTimeout(() => {
        state.map.invalidateSize();
      }, 100);
    }
  }
}

function centeredAverage(series) {
  if (series.length < 3) return [];

  return series.slice(1, -1).flatMap((point, index) => {
    const values = [
      series[index].value,
      point.value,
      series[index + 2].value
    ];

    return values.every(value =>
      typeof value === 'number' && Number.isFinite(value)
    )
      ? [{
          label: point.label,
          value: values.reduce((a, b) => a + b, 0) / 3
        }]
      : [];
  });
}

function monthlySeries(rows, key) {
  if (!rows.length) return [];

  const byPeriod = new Map(rows.map(row => [row.periodo, row[key]]));

  const [startYear, startMonth] = rows[0].periodo.split('-').map(Number);
  const [endYear, endMonth] = rows[rows.length - 1].periodo.split('-').map(Number);

  const start = startYear * 12 + startMonth - 1;
  const end = endYear * 12 + endMonth - 1;

  const result = [];

  for (let n = start; n <= end; n++) {
    const year = Math.floor(n / 12);
    const month = n % 12 + 1;

    const period = `${year}-${String(month).padStart(2, '0')}`;
    const value = byPeriod.get(period);

    result.push({
      label: period,
      value: typeof value === 'number' && Number.isFinite(value)
        ? value
        : null
    });
  }

  return result;
}

// Calcula un paso redondo (1, 2 o 5 por una potencia de 10) y un límite
// superior estrictamente mayor que el máximo de la serie, de modo que queden
// entre 4 y 6 marcas legibles sin que el dato más alto toque el borde.
function niceAxisScale(maxValue) {
  const max = Math.max(1, Number(maxValue) || 0);
  let best = null;

  for (let exponent = 0; exponent <= 15; exponent++) {
    const magnitude = 10 ** exponent;

    for (const multiplier of [1, 2, 5]) {
      const step = multiplier * magnitude;
      const upper = (Math.floor(max / step + 1e-9) + 1) * step;
      const tickCount = Math.round(upper / step) + 1;

      if (tickCount < 4 || tickCount > 6) continue;

      const score = Math.abs(tickCount - 5);

      if (
        !best ||
        score < best.score ||
        (score === best.score && step < best.step)
      ) {
        best = { step, upper, score };
      }
    }
  }

  if (!best) {
    const step = Math.max(1, Math.round(max / 2));
    best = {
      step,
      upper: (Math.floor(max / step) + 1) * step,
      score: 0
    };
  }

  const count = Math.round(best.upper / best.step);
  const values = [];

  for (let i = 0; i <= count; i++) {
    values.push(Number((i * best.step).toPrecision(12)));
  }

  return { step: best.step, upper: best.upper, values };
}

function drawLine(element, series, metric, trend = []) {
  if (!element) return;

  if (
    !series.length ||
    !series.some(item => typeof item.value === 'number')
  ) {
    showEmpty(element, 'No hay valores disponibles para esta selección.');
    return;
  }

  // El SVG se construye con el tamaño real del contenedor: así las etiquetas
  // mantienen su tamaño en píxeles en cualquier pantalla en lugar de escalarse
  // con un viewBox fijo de 760px.
  const rect = element.getBoundingClientRect();

  const width = Math.max(Math.round(rect.width) || 760, 300);
  const height = Math.max(Math.round(rect.height) || 330, 200);
  const narrow = width < 480;

  const valid = series.filter(item =>
    typeof item.value === 'number' && Number.isFinite(item.value)
  );

  const max = Math.max(...valid.map(item => item.value), 1);
  const scale = niceAxisScale(max);
  const high = scale.upper;
  const tickLabels = scale.values.map(value => numberFormat.format(value));
  const longestTick = Math.max(...tickLabels.map(label => label.length));

  const margin = {
    left: narrow ? Math.max(54, Math.round(longestTick * 6.4) + 16) : 74,
    right: 16,
    top: 16,
    bottom: narrow ? 34 : 42
  };

  const x = i =>
    margin.left +
    (series.length === 1
      ? 0
      : i * (width - margin.left - margin.right) / (series.length - 1));

  const y = v =>
    height - margin.bottom -
    v / high * (height - margin.top - margin.bottom);

  const ticks = scale.values.map((value, index) => {
    const yy = y(value);

    return `
      <line class="chart-grid"
        x1="${margin.left}" y1="${yy}"
        x2="${width - margin.right}" y2="${yy}"/>
      <text class="chart-label"
        x="${margin.left - 9}" y="${yy + 3}"
        text-anchor="end">${tickLabels[index]}</text>
    `;
  }).join('');

  // Etiquetas repartidas uniformemente, incluyendo siempre la última:
  // así nunca se solapan dos fechas contiguas.
  const maxLabels = Math.max(2, Math.floor(width / (narrow ? 80 : 92)));
  const labelCount = Math.max(1, Math.min(series.length, maxLabels));
  const labelIndices = new Set();

  for (let k = 0; k < labelCount; k++) {
    labelIndices.add(
      labelCount === 1
        ? 0
        : Math.round(k * (series.length - 1) / (labelCount - 1))
    );
  }

  const labels = series.map((item, i) => {
    if (!labelIndices.has(i)) {
      return '';
    }

    // La primera y la última se anclan al borde para que no se salgan.
    const anchor =
      i === 0
        ? 'start'
        : i === series.length - 1
          ? 'end'
          : 'middle';

    return `
      <text class="chart-label"
        x="${x(i)}" y="${height - (narrow ? 9 : 12)}"
        text-anchor="${anchor}">
        ${escapeHtml(shortPeriod(item.label))}
      </text>
    `;
  }).join('');

  const segments = [];
  let segment = [];

  series.forEach((item, i) => {
    if (typeof item.value === 'number' && Number.isFinite(item.value)) {
      segment.push(`${x(i)},${y(item.value)}`);
    } else if (segment.length) {
      if (segment.length > 1) segments.push(segment.join(' '));
      segment = [];
    }
  });

  if (segment.length > 1) {
    segments.push(segment.join(' '));
  }

  const lines = segments.map(points =>
    `<polyline class="chart-line" points="${points}"/>`
  ).join('');

  const dots = series.map((item, i) => {
    if (typeof item.value !== 'number' || !Number.isFinite(item.value)) {
      return '';
    }

    return `
      <circle class="chart-point"
        tabindex="0"
        data-index="${i}"
        cx="${x(i)}"
        cy="${y(item.value)}"
        r="4"
        aria-label="${escapeHtml(shortPeriod(item.label))}: ${escapeHtml(metric.format(item.value))}"/>
    `;
  }).join('');

  const trendPoints = trend.map(item => {
    const i = series.findIndex(p => p.label === item.label);

    return i < 0 ? null : `${x(i)},${y(item.value)}`;
  }).filter(Boolean).join(' ');

  const trendLine = trendPoints
    ? `<polyline class="chart-trend-line" points="${trendPoints}"/>`
    : '';

  element.innerHTML = `
    <svg viewBox="0 0 ${width} ${height}"
      preserveAspectRatio="xMidYMid meet"
      role="img"
      aria-label="${escapeHtml(metric.label)} por periodo">

      <defs>
        <linearGradient id="${element.id}-gradient"
          x1="0" x2="0" y1="0" y2="1">
          <stop class="chart-gradient-start" offset="0" stop-opacity=".22"/>
          <stop class="chart-gradient-end" offset="1" stop-opacity="0"/>
        </linearGradient>
      </defs>

      ${ticks}
      ${lines}
      ${trendLine}
      ${dots}
      ${labels}
    </svg>
  `;

  const tooltip = document.createElement('div');
  tooltip.className = 'chart-tooltip';

  element.appendChild(tooltip);

  const svg = element.querySelector('svg');
  const points = [...element.querySelectorAll('.chart-point')];

  // Coloca el tooltip junto al punto activo y lo mantiene dentro del gráfico.
  const showPoint = point => {
    const item = series[Number(point.dataset.index)];

    if (!item) return;

    tooltip.innerHTML = `
      ${escapeHtml(formatPeriod(item.label))}
      <strong>${escapeHtml(metric.format(item.value))}</strong>
    `;

    tooltip.style.display = 'block';

    const er = element.getBoundingClientRect();
    const pr = point.getBoundingClientRect();
    const maxLeft = Math.max(4, er.width - tooltip.offsetWidth - 4);
    const maxTop = Math.max(4, er.height - tooltip.offsetHeight - 4);

    tooltip.style.left = `${
      Math.max(4, Math.min(pr.left - er.left, maxLeft))
    }px`;

    tooltip.style.top = `${
      Math.max(
        4,
        Math.min(pr.top - er.top - tooltip.offsetHeight - 9, maxTop)
      )
    }px`;
  };

  points.forEach(point => {
    point.addEventListener('mouseenter', () => showPoint(point));
    point.addEventListener('focus', () => showPoint(point));

    point.addEventListener('mouseleave', () => {
      tooltip.style.display = 'none';
    });

    point.addEventListener('blur', () => {
      tooltip.style.display = 'none';
    });
  });

  // Exploración táctil/lápiz: al deslizar el dedo sobre el gráfico se resalta
  // el punto válido más cercano en horizontal y se actualiza su tooltip.
  // El ratón conserva el hover y el teclado de los puntos.
  const pointPositions = points.map(point => {
    const index = Number(point.dataset.index);

    return { point, x: x(index) };
  });

  let activeTouch = null;
  let activePoint = null;

  const clearActivePoint = () => {
    if (activePoint) activePoint.classList.remove('active');
    activePoint = null;
    tooltip.style.display = 'none';
  };

  const nearestPoint = clientX => {
    if (!svg || !pointPositions.length) return null;

    const svgRect = svg.getBoundingClientRect();

    if (!svgRect.width) return null;

    const localX = (clientX - svgRect.left) * (width / svgRect.width);
    let nearest = null;
    let nearestDistance = Infinity;

    pointPositions.forEach(item => {
      const distance = Math.abs(item.x - localX);

      if (distance < nearestDistance) {
        nearestDistance = distance;
        nearest = item.point;
      }
    });

    return nearest;
  };

  const setActivePoint = point => {
    if (!point) {
      clearActivePoint();
      return;
    }

    if (activePoint !== point) {
      if (activePoint) activePoint.classList.remove('active');
      activePoint = point;
      activePoint.classList.add('active');
    }

    showPoint(point);
  };

  const stopTouch = event => {
    if (!activeTouch || (event && event.pointerId !== activeTouch.id)) return;

    const { id, captured } = activeTouch;
    activeTouch = null;

    if (captured && svg && typeof svg.releasePointerCapture === 'function') {
      try {
        svg.releasePointerCapture(id);
      } catch (error) {
        // La captura ya puede haberse liberado al cancelar el gesto.
      }
    }

    clearActivePoint();
  };

  if (svg) {
    svg.addEventListener('pointerdown', event => {
      if (event.pointerType === 'mouse' || event.isPrimary === false) return;
      if (event.button !== undefined && event.button !== 0) return;
      if (activeTouch) return;

      const point = nearestPoint(event.clientX);

      if (!point) return;

      activeTouch = {
        id: event.pointerId,
        startX: event.clientX,
        startY: event.clientY,
        axis: null,
        captured: false
      };

      setActivePoint(point);
    });

    svg.addEventListener('pointermove', event => {
      if (!activeTouch || event.pointerId !== activeTouch.id) return;

      const dx = event.clientX - activeTouch.startX;
      const dy = event.clientY - activeTouch.startY;

      if (!activeTouch.axis && Math.max(Math.abs(dx), Math.abs(dy)) >= 6) {
        if (Math.abs(dx) >= Math.abs(dy)) {
          activeTouch.axis = 'x';

          if (typeof svg.setPointerCapture === 'function') {
            try {
              svg.setPointerCapture(event.pointerId);
              activeTouch.captured = true;
            } catch (error) {
              // Sin captura el gesto sigue funcionando dentro del gráfico.
            }
          }
        } else {
          // Gesto principalmente vertical: se deja que la página se desplace.
          stopTouch(event);
          return;
        }
      }

      if (activeTouch.axis === 'y') return;

      const point = nearestPoint(event.clientX);

      if (point) setActivePoint(point);
    });

    svg.addEventListener('pointerup', stopTouch);
    svg.addEventListener('pointercancel', stopTouch);
    svg.addEventListener('lostpointercapture', stopTouch);
  }
}

const chartWatchers = new Map();

let chartObserver = null;

// Vuelve a dibujar el gráfico cuando cambia el tamaño de su contenedor
// (giro de móvil, cambio de ancho de ventana, cambio de vista).
function watchChart(element, render) {
  if (!element || !window.ResizeObserver) return;

  chartWatchers.set(element, render);

  if (!chartObserver) {
    chartObserver = new ResizeObserver(entries => {
      const redraw = new Set();

      entries.forEach(entry => {
        const renderChart = chartWatchers.get(entry.target);

        if (renderChart && entry.contentRect.width > 0) {
          redraw.add(renderChart);
        }
      });

      redraw.forEach(renderChart => renderChart());
    });
  }

  chartObserver.observe(element);
}

function showEmpty(element, message) {
  if (!element) return;

  element.replaceChildren();

  const div = document.createElement('div');
  div.className = 'empty-state';
  div.textContent = message;

  element.appendChild(div);
}

function escapeHtml(value) {
  return String(value).replace(/[&<>"']/g, char => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#39;'
  }[char]));
}

function drawRanking(element, items) {
  if (!items.length) {
    showEmpty(element, 'No hay datos disponibles para este periodo.');
    return;
  }

  const max = items[0].value || 1;

  element.innerHTML = items.map((item, index) => `
    <div class="rank-row">
      <span class="rank-number">${index + 1}</span>

      <div class="rank-content">
        <div class="rank-name">${escapeHtml(item.label)}</div>

        <div class="rank-track">
          <span style="width:${Math.max(2, item.value / max * 100)}%"></span>
        </div>
      </div>

      <span class="rank-value">
        ${numberFormat.format(item.value)} €/m²
      </span>
    </div>
  `).join('');
}

function clampNumber(value, min, max) {
  const numeric = Number(value);

  if (!Number.isFinite(numeric)) return min;

  return Math.min(max, Math.max(min, numeric));
}

function buildSimulationRows(options) {
  const min = Math.max(0, Math.round(Number(options.priceMin) || 0));
  const max = Math.max(0, Math.round(Number(options.priceMax) || 0));
  const step = Math.max(1000, Math.round(Number(options.priceStep) || 1000));

  const availableSalary = Math.max(
    0,
    (Number(options.salary) || 0) - Math.max(0, Number(options.fixedExpenses) || 0)
  );

  const maxPayment =
    availableSalary * clampNumber(options.maxRatio, 0, 40) / 100;

  if (max < min) {
    return { rows: [], total: 0, truncated: false, min, max, step };
  }

  const total = Math.floor((max - min) / step) + 1;
  const limit = 60;
  const count = Math.min(total, limit);

  const months = Math.max(
    1,
    Math.round(clampNumber(options.years, 1, 40) * 12)
  );
  const monthlyRate = clampNumber(options.rate, 0, 30) / 100 / 12;
  const financedRatio = clampNumber(options.financed, 0, 100) / 100;
  const itpRate = clampNumber(options.itpRate, 0, 30) / 100;
  const fixedPurchaseCosts = Math.max(
    0,
    Number(options.fixedPurchaseCosts) || 0
  );
  const currentSavings = Math.max(0, Number(options.savings) || 0);

  const rows = [];

  for (let index = 0; index < count; index++) {
    const price = min + index * step;
    const mortgage = price * financedRatio;
    const entry = price - mortgage;
    const purchaseCosts = price * itpRate + fixedPurchaseCosts;
    const savings = entry + purchaseCosts;

    const payment = mortgage <= 0
      ? 0
      : monthlyRate > 0
        ? mortgage * monthlyRate /
          (1 - Math.pow(1 + monthlyRate, -months))
        : mortgage / months;

    rows.push({
      price,
      entry,
      purchaseCosts,
      mortgage,
      payment,
      viablePayment: payment <= maxPayment + 0.005,
      savings,
      viableSavings: savings <= currentSavings + 0.005
    });
  }

  return {
    rows,
    total,
    truncated: total > limit,
    min,
    max,
    step
  };
}

function renderSimulation() {
  const tbody = $('simulation-rows');

  if (!tbody) return;

  const plan = buildSimulationRows(state.simulation);
  const rows = plan.rows;

  if (!plan.total) {
    $('simulation-subtitle').textContent =
      'El precio máximo debe ser mayor o igual que el mínimo.';
  } else if (plan.truncated) {
    $('simulation-subtitle').textContent =
      `Mostrando ${plan.rows.length} de ${numberFormat.format(plan.total)} escenarios · ajusta el salto · verde = viable.`;
  } else {
    $('simulation-subtitle').textContent =
      `${numberFormat.format(plan.total)} escenarios entre ${fmtMoney(plan.min)} y ${fmtMoney(rows[rows.length - 1].price)} · verde = viable.`;
  }

  if (!rows.length) {
    tbody.innerHTML = `
      <tr class="simulation-empty-row">
        <td class="simulation-empty" colspan="6">
          Ajusta el rango de precios para generar la simulación.
        </td>
      </tr>
    `;

    return;
  }

  tbody.innerHTML = rows.map(row => `
    <tr>
      <td data-label="Vivienda">${fmtMoney(row.price)}</td>
      <td data-label="Entrada">${fmtMoney(row.entry)}</td>
      <td data-label="Gastos de compra">${fmtMoney(row.purchaseCosts)}</td>
      <td data-label="Hipoteca">${fmtMoney(row.mortgage)}</td>
      <td data-label="Cuota mensual" title="${row.viablePayment ? 'Viable por cuota' : 'No viable por cuota'}" class="result-${row.viablePayment ? 'ok' : 'no'}">${fmtMoneyCents(row.payment)}</td>
      <td data-label="Ahorro mínimo" title="${row.viableSavings ? 'Viable por ahorro' : 'No viable por ahorro'}" class="result-${row.viableSavings ? 'ok' : 'no'}">${fmtMoney(row.savings)}</td>
    </tr>
  `).join('');
}

function setupInfoHelp() {
  const buttons = [...document.querySelectorAll('[data-sim-help], [data-kpi-help]')];

  if (!buttons.length) return;

  const entries = buttons.map(button => ({
    button,
    help: $(button.getAttribute('aria-controls')),
    pinned: false
  })).filter(entry => entry.help);

  let active = null;

  const position = entry => {
    if (!entry.help || entry.help.hidden) return;

    const buttonRect = entry.button.getBoundingClientRect();
    const field = entry.button.closest('.simulation-field, .kpi-main');
    const fieldRect = field
      ? field.getBoundingClientRect()
      : buttonRect;
    const helpRect = entry.help.getBoundingClientRect();
    const viewportWidth = document.documentElement.clientWidth || window.innerWidth;
    const viewportHeight = document.documentElement.clientHeight || window.innerHeight;
    const margin = 8;
    const maxLeft = Math.max(
      margin,
      viewportWidth - helpRect.width - margin
    );
    const rightSide = buttonRect.right + 8;
    const leftSide = buttonRect.left - helpRect.width - 8;
    let left;
    let top;

    // El popover nace pegado al icono de información. Si a la derecha no
    // cabe, se coloca a su izquierda; en pantallas muy estrechas cae debajo
    // (o encima) del campo, siempre sin desplazar el formulario.
    if (rightSide + helpRect.width <= viewportWidth - margin) {
      left = rightSide;
      top = buttonRect.top + buttonRect.height / 2 - 18;
    } else if (leftSide >= margin) {
      left = leftSide;
      top = buttonRect.top + buttonRect.height / 2 - 18;
    } else {
      left = Math.min(Math.max(margin, buttonRect.left - 8), maxLeft);
      top = fieldRect.bottom + 6;

      if (top + helpRect.height > viewportHeight - margin) {
        const above = fieldRect.top - helpRect.height - 6;
        top = above >= margin
          ? above
          : Math.max(margin, viewportHeight - helpRect.height - margin);
      }
    }

    top = Math.max(
      margin,
      Math.min(top, viewportHeight - helpRect.height - margin)
    );

    entry.help.style.left = `${Math.round(left)}px`;
    entry.help.style.top = `${Math.round(top)}px`;
  };

  const closeEntry = entry => {
    if (!entry) return;

    entry.help.hidden = true;
    entry.button.setAttribute('aria-expanded', 'false');
    entry.pinned = false;
    entry.help.style.left = '';
    entry.help.style.top = '';

    if (active === entry) active = null;
  };

  closeKpiInfoHelp = element => {
    if (active && element && element.contains(active.button)) {
      closeEntry(active);
    }
  };

  const openEntry = (entry, pinned) => {
    if (!entry) return;

    entries.forEach(other => {
      if (other !== entry) closeEntry(other);
    });

    entry.pinned = Boolean(pinned);
    entry.help.hidden = false;
    entry.button.setAttribute('aria-expanded', 'true');
    active = entry;
    position(entry);
  };

  entries.forEach(entry => {
    const { button, help } = entry;

    button.addEventListener('mouseenter', () => {
      if (!entry.pinned) openEntry(entry, false);
    });

    button.addEventListener('mouseleave', () => {
      if (!entry.pinned) closeEntry(entry);
    });

    button.addEventListener('focus', () => {
      if (!entry.pinned) openEntry(entry, false);
    });

    button.addEventListener('blur', () => {
      closeEntry(entry);
    });

    button.addEventListener('click', event => {
      event.preventDefault();
      event.stopPropagation();

      if (entry.pinned) {
        closeEntry(entry);
      } else {
        openEntry(entry, true);
      }
    });

    button.addEventListener('keydown', event => {
      if (event.key === 'Escape') {
        event.preventDefault();
        closeEntry(entry);
      }
    });
  });

  document.addEventListener('click', event => {
    if (active && !event.target.closest('[data-sim-help], [data-kpi-help]')) {
      closeEntry(active);
    }
  });

  document.addEventListener('keydown', event => {
    if (event.key === 'Escape' && active) {
      closeEntry(active);
    }
  });

  const reposition = () => {
    if (active && !active.help.hidden) {
      position(active);
    }
  };

  window.addEventListener('resize', reposition);
  window.addEventListener('scroll', reposition, { passive: true, capture: true });
}

function setupSimulation() {
  const fields = [
    { id: 'sim-salary', key: 'salary', min: 0 },
    { id: 'sim-fixed-expenses', key: 'fixedExpenses', min: 0 },
    { id: 'sim-savings', key: 'savings', min: 0 },
    { id: 'sim-max-ratio', key: 'maxRatio', min: 0, max: 40 },
    { id: 'sim-years', key: 'years', min: 1, max: 40 },
    { id: 'sim-rate', key: 'rate', min: 0, max: 30 },
    { id: 'sim-financed', key: 'financed', min: 0, max: 100 },
    { id: 'sim-itp-rate', key: 'itpRate', min: 0, max: 30 },
    { id: 'sim-fixed-costs', key: 'fixedPurchaseCosts', min: 0 },
    { id: 'sim-price-min', key: 'priceMin', min: 0 },
    { id: 'sim-price-max', key: 'priceMax', min: 0 },
    { id: 'sim-price-step', key: 'priceStep', min: 1000 }
  ];

  const rangeOutputs = {
    'sim-max-ratio': 'sim-max-ratio-value',
    'sim-years': 'sim-years-value'
  };

  const updateRangeOutput = input => {
    const output = $(rangeOutputs[input.id] || '');

    if (output) {
      output.textContent = input.value;
    }

    if (input.type === 'range') {
      const min = Number(input.min) || 0;
      const max = Number(input.max) || 100;
      const progress = max > min
        ? (Number(input.value) - min) / (max - min) * 100
        : 0;

      input.style.setProperty(
        '--range-progress',
        `${Math.max(0, Math.min(100, progress))}%`
      );
    }
  };

  fields.forEach(field => {
    const input = $(field.id);

    if (!input) return;

    input.value = state.simulation[field.key];
    updateRangeOutput(input);

    input.addEventListener('input', () => {
      const raw = input.value.trim().replace(',', '.');
      const value = Number(raw);

      if (raw === '' || !Number.isFinite(value)) {
        renderSimulation();
        return;
      }

      state.simulation[field.key] = value;
      updateRangeOutput(input);
      renderSimulation();
    });

    input.addEventListener('blur', () => {
      const raw = input.value.trim().replace(',', '.');
      const value = Number(raw);

      if (raw === '' || !Number.isFinite(value)) {
        input.value = state.simulation[field.key];
        updateRangeOutput(input);
        return;
      }

      const normalized = clampNumber(
        value,
        field.min,
        field.max ?? Number.MAX_SAFE_INTEGER
      );

      state.simulation[field.key] = normalized;
      input.value = normalized;
      updateRangeOutput(input);
      renderSimulation();
    });
  });

  renderSimulation();
}

function renderSummary() {
  const rows = provincialRows();

  if (!state.summaryPeriod) {
    state.summaryPeriod = availablePeriods(rows)[0] || '';
  }

  const latest = selectedRows(rows, state.summaryPeriod)[0] || {};

  const p = typeof latest.precio_m2 === 'number'
    ? latest.precio_m2
    : null;

  const sales = typeof latest.compraventas === 'number'
    ? latest.compraventas
    : null;

  const ticket = typeof latest.importe_medio === 'number'
    ? latest.importe_medio
    : null;

  $('summary-ticket').textContent = fmtMoney(ticket);
  $('summary-sales').textContent = fmtNumber(sales);
  $('summary-price').textContent = fmtPrice(p);

  $('summary-size').textContent =
    ticket !== null && p !== null && p > 0
      ? `${decimalFormat.format(ticket / p)} m²`
      : 'Sin datos';

  renderKpiVariations('summary', rows, state.summaryPeriod);

  const metric = metricConfig[state.summaryMetric];

  $('summary-chart-subtitle').textContent = metric.subtitle;

  const series = monthlySeries(rows, state.summaryMetric);

  const trend = state.summaryMetric === 'compraventas'
    ? centeredAverage(series)
    : [];

  drawLine($('summary-trend'), series, metric, trend);

  watchChart($('summary-trend'), renderSummary);

  const byCP = new Map();

  state.data
    .filter(row =>
      row.tipo_ambito === 'cp' &&
      row.periodo === state.summaryPeriod &&
      typeof row.precio_m2 === 'number'
    )
    .forEach(row => {
      const key = `${row.municipio}\u0000${row.cp}`;

      if (!byCP.has(key)) {
        byCP.set(key, {
          cp: String(row.cp),
          municipio: row.municipio,
          values: []
        });
      }

      byCP.get(key).values.push(row.precio_m2);
    });

  const top = [...byCP.values()]
    .map(item => ({
      label: `${item.cp} - ${item.municipio}`,
      value: item.values.reduce((a, b) => a + b, 0) / item.values.length
    }))
    .sort((a, b) => b.value - a.value)
    .slice(0, 5);

  drawRanking($('summary-ranking'), top);
}

function renderPostal() {
  const rows = rowsForCP();

  if (!rows.length) {
    ['cp-ticket', 'cp-sales', 'cp-price', 'cp-size'].forEach(id => {
      $(id).textContent = 'Sin datos';
    });

    hideKpiVariations('cp');

    showEmpty(
      $('cp-trend'),
      state.cp
        ? `No hay datos para el código postal ${state.cp} de ${state.municipio}.`
        : state.municipio
          ? `No hay códigos postales con datos para ${state.municipio}.`
          : 'No hay códigos postales con datos disponibles.'
    );

    refreshCPPeriod();
    renderMap();

    return;
  }

  if (
    !state.cpPeriod ||
    !rows.some(row => row.periodo === state.cpPeriod)
  ) {
    state.cpPeriod = availablePeriods(rows)[0] || '';
  }

  const latest = selectedRows(rows, state.cpPeriod)[0] || {};

  const p = typeof latest.precio_m2 === 'number'
    ? latest.precio_m2
    : null;

  const sales = typeof latest.compraventas === 'number'
    ? latest.compraventas
    : null;

  const ticket = typeof latest.importe_medio === 'number'
    ? latest.importe_medio
    : null;

  $('cp-ticket').textContent = fmtMoney(ticket);
  $('cp-sales').textContent = fmtNumber(sales);
  $('cp-price').textContent = fmtPrice(p);

  $('cp-size').textContent =
    ticket !== null && p !== null && p > 0
      ? `${decimalFormat.format(ticket / p)} m²`
      : 'Sin datos';

  renderKpiVariations('cp', rows, state.cpPeriod);

  const metric = metricConfig[state.cpMetric];

  $('cp-chart-subtitle').textContent = metric.subtitle;

  const series = monthlySeries(rows, state.cpMetric);

  const trend = state.cpMetric === 'compraventas'
    ? centeredAverage(series)
    : [];

  drawLine($('cp-trend'), series, metric, trend);

  watchChart($('cp-trend'), renderPostal);

  if (refreshCPPeriod) refreshCPPeriod();

  renderMap();
}

function mapValues(period, key = state.mapMetric) {
  const grouped = new Map();

  state.data
    .filter(row =>
      row.tipo_ambito === 'cp' &&
      row.periodo === period &&
      typeof row[key] === 'number' &&
      Number.isFinite(row[key])
    )
    .forEach(row => {
      const cp = String(row.cp);

      if (!grouped.has(cp)) {
        grouped.set(cp, new Map());
      }

      const byMunicipio = grouped.get(cp);

      if (!byMunicipio.has(row.municipio)) {
        byMunicipio.set(row.municipio, []);
      }

      byMunicipio.get(row.municipio).push(row[key]);
    });

  const values = new Map();

  grouped.forEach((byMunicipio, cp) => {
    // Un CP puede existir en varios municipios. Se usa el municipio activo;
    // si no tiene datos, solo se pinta cuando la ubicación es inequívoca.
    const selected = byMunicipio.has(state.municipio)
      ? byMunicipio.get(state.municipio)
      : byMunicipio.size === 1
        ? [...byMunicipio.values()][0]
        : null;

    if (!selected) return;

    values.set(
      cp,
      selected.reduce((a, b) => a + b, 0) / selected.length
    );
  });

  return values;
}

function themeColor(name, fallback) {
  if (typeof getComputedStyle !== 'function') return fallback;

  const value = getComputedStyle(document.documentElement)
    .getPropertyValue(name)
    .trim();

  return value || fallback;
}

function parseHexColor(value) {
  const raw = String(value || '').trim().replace(/^#/, '');
  const hex = /^[0-9a-fA-F]{3}$/.test(raw)
    ? raw.split('').map(char => char + char).join('')
    : /^[0-9a-fA-F]{6}$/.test(raw)
      ? raw
      : '808080';

  return [0, 2, 4].map(index => parseInt(hex.slice(index, index + 2), 16));
}

function interpolateColor(value, max) {
  if (value === null || !Number.isFinite(value)) {
    return themeColor('--map-nodata', '#e7edef');
  }

  const t = Math.max(0, Math.min(1, value / (max || 1)));

  const stops = [
    { at: 0, c: parseHexColor(themeColor('--map-stop-0', '#167f78')) },
    { at: 0.58, c: parseHexColor(themeColor('--map-stop-1', '#e0b570')) },
    { at: 1, c: parseHexColor(themeColor('--map-stop-2', '#be5346')) }
  ];

  let a = stops[0];
  let b = stops[1];

  for (let i = 1; i < stops.length; i++) {
    if (t <= stops[i].at) {
      a = stops[i - 1];
      b = stops[i];
      break;
    }

    a = stops[i - 1];
    b = stops[i];
  }

  const ratio = (t - a.at) / (b.at - a.at);

  const rgb = a.c.map((v, i) =>
    Math.round(v + (b.c[i] - v) * ratio)
  );

  return `rgb(${rgb.join(',')})`;
}

function featureCP(feature) {
  return String(feature?.properties?.COD_POSTAL ?? '').padStart(5, '0');
}

function usesTouchMapLegend() {
  return typeof window.matchMedia === 'function' &&
    window.matchMedia('(hover: none), (pointer: coarse)').matches;
}

function hideMapLegend() {
  state.mapLegendCP = '';

  if (state.mapSelectionPanel) {
    state.mapSelectionPanel.hidden = true;
  }
}

function updateMapLegendPanel(values, metric) {
  const panel = state.mapSelectionPanel;
  const cp = state.mapLegendCP;

  if (!panel) return;

  if (!cp) {
    panel.hidden = true;
    return;
  }

  const value = values.has(cp) ? values.get(cp) : null;

  panel.querySelector('.map-selection-title').textContent = `CP ${cp}`;
  panel.querySelector('.map-selection-value').textContent = value === null
    ? 'Sin datos'
    : metric.format(value);
  panel.hidden = false;
}

function createMapLegendPanel(container) {
  const panel = document.createElement('div');
  panel.className = 'map-selection';
  panel.hidden = true;
  panel.setAttribute('role', 'status');
  panel.setAttribute('aria-live', 'polite');

  const title = document.createElement('strong');
  title.className = 'map-selection-title';

  const close = document.createElement('button');
  close.type = 'button';
  close.className = 'map-selection-close';
  close.setAttribute('aria-label', 'Cerrar leyenda del código postal');
  close.textContent = '×';

  const value = document.createElement('span');
  value.className = 'map-selection-value';

  const header = document.createElement('div');
  header.className = 'map-selection-header';
  header.append(title, close);
  panel.append(header, value);

  close.addEventListener('click', event => {
    event.stopPropagation();
    hideMapLegend();
  });

  L.DomEvent.disableClickPropagation(panel);
  L.DomEvent.disableScrollPropagation(panel);
  container.appendChild(panel);

  return panel;
}

function renderMap() {
  if (!state.map || !state.geojson) return;

  const metric = metricConfig[state.mapMetric];

  const values = mapValues(state.cpPeriod, state.mapMetric);
  const max = Math.max(0, ...values.values());

  // Mostrar el periodo representado en lugar del título del gráfico.
  $('map-title').textContent = shortPeriod(state.cpPeriod);

  $('map-max-label').textContent = metric.format(max);
  $('map-min-label').textContent = metric.format(0);

  if (state.geoLayer) {
    state.map.removeLayer(state.geoLayer);
  }

  const styleFor = feature => {
    const cp = featureCP(feature);
    const value = values.has(cp) ? values.get(cp) : null;
    const selected = Boolean(state.cp) && cp === String(state.cp);

    return {
      color: selected
        ? themeColor('--map-hover', '#153d47')
        : themeColor('--map-border', '#ffffff'),
      weight: selected ? 2.4 : 0.8,
      opacity: 1,
      fillColor: interpolateColor(value, max),
      fillOpacity: selected ? 0.96 : 0.88
    };
  };

  state.geoLayer = L.geoJSON(state.geojson, {
    style: styleFor,
    bubblingMouseEvents: false,

    onEachFeature: (feature, layer) => {
      if (layer.options) {
        layer.options.bubblingMouseEvents = false;
      }

      const cp = featureCP(feature);

      const value = values.has(cp)
        ? values.get(cp)
        : null;

      layer.bindTooltip(
        `<strong>CP ${escapeHtml(cp)}</strong><br>${
          value === null
            ? 'Sin datos'
            : escapeHtml(metric.format(value))
        }`,
        {
          sticky: true,
          direction: 'auto'
        }
      );

      layer.on({
        mouseover: event => {
          event.target.setStyle({
            weight: 2.2,
            color: themeColor('--map-hover', '#153d47'),
            fillOpacity: 1
          });
        },

        mouseout: event => {
          event.target.setStyle(styleFor(event.target.feature));
        },

        click: event => {
          if (
            event &&
            event.originalEvent &&
            typeof event.originalEvent.stopPropagation === 'function'
          ) {
            event.originalEvent.stopPropagation();
          }

          const touch = usesTouchMapLegend();
          const location = locationForPostalCode(
            state.data,
            cp,
            state.municipio
          );

          if (!location) {
            if (touch) {
              state.mapLegendCP = cp;
              updateMapLegendPanel(values, metric);
            }

            return;
          }

          state.mapLegendCP = touch ? cp : '';

          applyPostalSelection(location);

          refreshMunicipalityPicker();
          refreshCPPicker();
          renderPostal();
        }
      });
    }
  }).addTo(state.map);

  updateMapLegendPanel(values, metric);
}

async function initMap() {
  if (state.map || state.mapLoading) return;

  state.mapLoading = true;

  if (!window.L) {
    state.mapLoading = false;

    showEmpty(
      $('postal-map'),
      'No se ha podido cargar la librería cartográfica.'
    );

    return;
  }

  const geoUrl = new URL(GEO_URL, document.baseURI);
  const response = await fetch(geoUrl);

  if (!response.ok) {
    throw new Error(
      `No se pudo cargar ${geoUrl.pathname} (HTTP ${response.status}). Comprueba que malaga.geojson está dentro de data.`
    );
  }

  state.geojson = await response.json();

  if (
    !state.geojson.features ||
    !Array.isArray(state.geojson.features)
  ) {
    throw new Error(
      'El archivo malaga.geojson no contiene un GeoJSON FeatureCollection válido.'
    );
  }

  // Mapa temático sin teselas:
  // solo se dibujan los límites postales del GeoJSON de Málaga.
  state.map = L.map('postal-map', {
    scrollWheelZoom: true,
    zoomControl: false,
    attributionControl: false,
    doubleClickZoom: true,
    boxZoom: true,
    keyboard: true,
    dragging: true,
    touchZoom: true,
    minZoom: 7,
    maxZoom: 15
  }).setView([36.72, -4.55], 8);

  const container = state.map.getContainer();
  const wheelScope = container.parentElement || container;

  state.mapSelectionPanel = createMapLegendPanel(container);

  state.map.on('click', () => {
    if (state.mapLegendCP || (state.mapSelectionPanel && !state.mapSelectionPanel.hidden)) {
      hideMapLegend();
    }
  });

  // La rueda y el trackpad solo amplían con Ctrl/⌘ (la pinza táctil también
  // envía Ctrl). Sin modificador el evento no llega a Leaflet y la página
  // se desplaza con normalidad aunque el puntero esté sobre el mapa.
  wheelScope.addEventListener('wheel', event => {
    if (!container.contains(event.target)) return;

    if (!event.ctrlKey && !event.metaKey) {
      event.stopPropagation();
    }
  }, { capture: true, passive: true });

  // Al pulsar, el mapa recibe el foco para las teclas + / − y flechas;
  // preventScroll evita que la página salte al enfocar.
  container.addEventListener('click', () => {
    container.focus({ preventScroll: true });
  });

  const bounds = L.geoJSON(state.geojson).getBounds();

  state.mapBounds = bounds;

  if (bounds.isValid()) {
    state.map.fitBounds(bounds, { padding: [8, 8] });
  }

  addMapControls(state.map);

  renderMap();
}

// Controles de zoom y de reinicio de la vista provincial.
function addMapControls(map) {
  L.control.zoom({ position: 'bottomright' }).addTo(map);

  const Reset = L.Control.extend({
    options: { position: 'bottomright' },

    onAdd() {
      const box = L.DomUtil.create(
        'div',
        'leaflet-bar leaflet-control map-reset-control'
      );

      const button = L.DomUtil.create('button', '', box);

      button.type = 'button';
      button.title = 'Ver toda la provincia';
      button.setAttribute('aria-label', 'Ver toda la provincia');
      button.innerHTML = `
        <svg viewBox="0 0 24 24" fill="none"
          stroke="currentColor" stroke-width="2.2" stroke-linecap="round"
          stroke-linejoin="round" aria-hidden="true" focusable="false">
          <path d="M3 12a9 9 0 1 0 9-9 9.75 9.75 0 0 0-6.74 2.74L3 8"/>
          <path d="M3 3v5h5"/>
        </svg>`;

      L.DomEvent.on(button, 'click', event => {
        L.DomEvent.stop(event);

        if (state.mapBounds && state.mapBounds.isValid()) {
          map.fitBounds(state.mapBounds, { padding: [8, 8] });
        }
      });

      return box;
    }
  });

  new Reset().addTo(map);
}

async function init() {
  setupSimulation();
  setupInfoHelp();

  try {
    const [dataResponse] = await Promise.all([
      fetch(DATA_URL, { cache: 'no-store' })
    ]);

    if (!dataResponse.ok) {
      throw new Error(`Error HTTP ${dataResponse.status}`);
    }

    const json = await dataResponse.json();

    if (!Array.isArray(json.datos)) {
      throw new Error('El JSON no contiene el array datos.');
    }

    state.data = json.datos;

    const selection = resolvePostalSelection(
      state.data,
      state.municipio,
      state.cp
    );

    applyPostalSelection(selection);

    state.summaryPeriod = availablePeriods(provincialRows())[0] || '';

    setupPickers();

    setupMetricButtons('[data-metric]', 'summaryMetric', renderSummary);
    setupMetricButtons('[data-cp-metric]', 'cpMetric', renderPostal);
    setupMetricButtons('[data-map-metric]', 'mapMetric', renderMap);

    setupNavigation();

    renderSummary();
    renderPostal();

  } catch (error) {
    console.error('Error al iniciar el dashboard:', error);

    showEmpty(
      $('summary-trend'),
      'No se han podido cargar los datos. Comprueba los archivos de la carpeta data.'
    );

    showEmpty(
      $('postal-map'),
      'No se ha podido cargar el mapa. Comprueba que data/malaga.geojson está disponible.'
    );
  }
}

document.addEventListener('DOMContentLoaded', init);

window.addEventListener('resize', () => {
  if (state.map) {
    state.map.invalidateSize();
  }
});

document.addEventListener(
  (window.ScraperTheme && window.ScraperTheme.CHANGE_EVENT) ||
    'scraperpen:themechange',
  () => {
    if (state.map) {
      renderMap();
    }
  }
);
