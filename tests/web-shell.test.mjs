import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';

const indexHtml = readFileSync(new URL('../web/index.html', import.meta.url), 'utf8');
const appScript = readFileSync(new URL('../web/assets/js/app.js', import.meta.url), 'utf8');
const themeScript = readFileSync(new URL('../web/assets/js/theme.js', import.meta.url), 'utf8');
const stylesCss = readFileSync(new URL('../web/assets/css/styles.css', import.meta.url), 'utf8');
const privacyPath = new URL('../web/privacidad.html', import.meta.url);

const BEACON_SRC = 'https://static.cloudflareinsights.com/beacon.min.js';
const TOKEN_PATTERN = /^[a-f0-9]{32}$/;

function readBeaconConfig() {
  const match = indexHtml.match(/data-cf-beacon='([^']+)'/);
  assert.ok(match, 'index.html debe declarar el atributo data-cf-beacon');
  return JSON.parse(match[1]);
}

test('index.html carga el beacon de Cloudflare Web Analytics', () => {
  assert.ok(indexHtml.includes(BEACON_SRC), 'falta el script del beacon');
  assert.ok(
    indexHtml.includes('type="module"') || indexHtml.includes("type='module'"),
    'el beacon debe cargarse como módulo'
  );
});

test('el token del beacon tiene el formato esperado', () => {
  const config = readBeaconConfig();
  assert.match(config.token ?? '', TOKEN_PATTERN, 'el token debe ser un hash hexadecimal de 32 caracteres');
});

test('el beacon se coloca antes del cierre de body', () => {
  const beaconPosition = indexHtml.indexOf(BEACON_SRC);
  const bodyClosePosition = indexHtml.indexOf('</body>');

  assert.ok(beaconPosition > indexHtml.indexOf('<footer'), 'el beacon debe ir después del footer');
  assert.ok(beaconPosition < bodyClosePosition, 'el beacon debe ir antes de </body>');
});

test('el footer enlaza la política de privacidad', () => {
  const footer = indexHtml.slice(indexHtml.indexOf('<footer'), indexHtml.indexOf('</footer>'));

  assert.ok(
    /<a[^>]+href="privacidad\.html"/.test(footer),
    'el footer debe incluir un enlace a privacidad.html'
  );
});

test('la política de privacidad existe y describe a Cloudflare', () => {
  assert.ok(existsSync(privacyPath), 'falta web/privacidad.html');

  const html = readFileSync(privacyPath, 'utf8');
  assert.match(html, /<html[^>]+lang="es"/, 'la página debe declarar el idioma');
  assert.ok(/Cloudflare Web Analytics/.test(html), 'debe nombrar la herramienta utilizada');
  assert.ok(/cookie/i.test(html), 'debe aclarar el uso de cookies');
  assert.ok(/href="index\.html"/.test(html), 'debe ofrecer una vuelta al dashboard');
});

test('la política identifica responsable, base legal, conservación y transferencias', () => {
  const html = readFileSync(privacyPath, 'utf8');

  assert.match(html, /Responsable del tratamiento/, 'debe identificar al responsable');
  assert.match(html, /MariaOrtunoR/, 'debe indicar el responsable del proyecto');
  assert.match(html, /interés legítimo/, 'debe explicar la base legal');
  assert.match(html, /siete días/, 'debe indicar la conservación de los datos sin agregar');
  assert.match(html, /seis meses/, 'debe indicar el periodo consultable en el panel');
  assert.match(html, /Cloudflare, Inc\./, 'debe identificar al destinatario');
  assert.match(html, /encargado del tratamiento/, 'debe aclarar el papel de Cloudflare');
  assert.match(html, /Data Privacy Framework/, 'debe mencionar la garantía de transferencia internacional');
  assert.match(html, /no hay cookies que aceptar ni consentimiento que retirar/, 'debe aclarar que no hay consentimiento que retirar');
  assert.match(html, /Agencia Española de Protección de Datos/, 'debe indicar la vía de reclamación');
});

test('la analítica no usa cookies y solo se guarda la preferencia de tema', () => {
  const forbiddenPattern = /document\.cookie|localStorage|sessionStorage|indexedDB/;

  assert.doesNotMatch(indexHtml, forbiddenPattern, 'index.html no debe usar cookies ni almacenamiento local');
  assert.doesNotMatch(appScript, forbiddenPattern, 'app.js no debe usar cookies ni almacenamiento local');
  assert.doesNotMatch(themeScript, /document\.cookie|sessionStorage|indexedDB/, 'theme.js solo debe guardar la preferencia de tema');

  assert.match(themeScript, /localStorage/, 'theme.js debe guardar la preferencia en localStorage');
  assert.match(themeScript, /scraperpen-theme/, 'la clave de almacenamiento debe estar documentada');
});

test('el tema se aplica antes de los estilos y el control es accesible', () => {
  const themePosition = indexHtml.indexOf('assets/js/theme.js');
  const stylesPosition = indexHtml.indexOf('assets/css/styles.css');

  assert.ok(themePosition >= 0, 'falta el script de tema');
  assert.ok(themePosition < stylesPosition, 'el tema debe fijarse antes de cargar los estilos para evitar destellos');
  assert.match(indexHtml, /id="theme-toggle"[^>]*data-theme-toggle/, 'falta el control de tema');
  assert.match(indexHtml, /data-theme-toggle[^>]*aria-label="Modo oscuro"/, 'el control debe tener un nombre accesible');
  assert.match(themeScript, /const label = dark \? 'Modo claro' : 'Modo oscuro'/, 'en oscuro debe ofrecer el cambio a modo claro');
  assert.match(themeScript, /icon\.textContent = dark \? '☀' : '☾'/, 'en oscuro debe mostrar un sol');
  assert.match(themeScript, /setAttribute\('aria-label', label\)/, 'el nombre accesible debe coincidir con la acción visible');
  assert.match(themeScript, /prefers-color-scheme: dark/, 'debe respetarse la preferencia del sistema');
  assert.match(themeScript, /addEventListener\('change'/, 'debe reaccionar a cambios del sistema sin elección explícita');
  assert.match(stylesCss, /html\[data-theme="dark"\]/, 'los estilos deben incluir el tema oscuro');
});

test('la política de privacidad documenta el almacenamiento de la preferencia de tema', () => {
  const html = readFileSync(privacyPath, 'utf8');

  assert.match(html, /assets\/js\/theme\.js/, 'la página legal debe aplicar el mismo tema');
  assert.match(html, /scraperpen-theme/, 'debe identificar la clave de la preferencia');
  assert.match(html, /localStorage/, 'debe explicar que se guarda en el navegador');
  assert.match(html, /no incluye datos personales/i, 'debe aclarar la naturaleza de la preferencia');
});

test('la navegación incluye el simulador debajo de los códigos postales', () => {
  const postalPosition = indexHtml.indexOf('data-view="codigos"');
  const simulationPosition = indexHtml.indexOf('data-view="simulador"');

  assert.ok(postalPosition >= 0, 'falta el acceso a Códigos postales');
  assert.ok(simulationPosition > postalPosition, 'el simulador debe aparecer después de Códigos postales');
  assert.ok(indexHtml.includes('id="view-simulador"'), 'falta la vista del simulador');
});

test('el simulador declara variables, rango de precios y tabla de resultados', () => {
  const requiredIds = [
    'sim-salary',
    'sim-fixed-expenses',
    'sim-savings',
    'sim-max-ratio',
    'sim-years',
    'sim-rate',
    'sim-financed',
    'sim-itp-rate',
    'sim-fixed-costs',
    'sim-price-min',
    'sim-price-max',
    'sim-price-step',
    'simulation-rows'
  ];

  requiredIds.forEach(id => {
    assert.ok(indexHtml.includes(`id="${id}"`), `falta el control ${id}`);
  });

  assert.ok(appScript.includes('buildSimulationRows'), 'app.js debe calcular los escenarios');
  assert.ok(appScript.includes('setupSimulation'), 'app.js debe conectar el formulario del simulador');

  assert.match(indexHtml, /id="sim-salary"[^>]*value="1800"/, 'el sueldo por defecto debe ser 1.800 €');
  assert.match(indexHtml, /id="sim-savings"[^>]*value="25000"/, 'el ahorro por defecto debe ser 25.000 €');
  assert.match(indexHtml, /id="sim-price-min"[^>]*value="180000"/, 'el precio mínimo por defecto debe ser 180.000 €');
  assert.match(indexHtml, /id="sim-price-max"[^>]*value="280000"/, 'el precio máximo por defecto debe ser 280.000 €');
});

test('la vista de códigos postales ofrece el filtro de municipio antes del CP', () => {
  const municipioPosition = indexHtml.indexOf('id="municipio-picker"');
  const cpPosition = indexHtml.indexOf('id="cp-picker"');

  assert.ok(municipioPosition >= 0, 'falta el selector de municipio');
  assert.ok(cpPosition >= 0, 'falta el selector de código postal');
  assert.ok(municipioPosition < cpPosition, 'el municipio debe aparecer a la izquierda del CP');

  ['municipio-trigger', 'municipio-menu', 'municipio-chip'].forEach(id => {
    assert.ok(indexHtml.includes(`id="${id}"`), `falta el control ${id}`);
  });

  const helperPosition = indexHtml.indexOf('assets/js/location-filter.js');
  const appPosition = indexHtml.indexOf('assets/js/app.js');

  assert.ok(helperPosition >= 0, 'falta el módulo de filtrado por ubicación');
  assert.ok(helperPosition < appPosition, 'el módulo de ubicación debe cargarse antes de app.js');
});

test('el dashboard filtra los códigos postales por municipio', () => {
  assert.ok(appScript.includes('municipalitiesWithPostalData'), 'app.js debe listar los municipios con datos');
  assert.ok(appScript.includes('postalCodesForMunicipality'), 'app.js debe recalcular los CP del municipio');
  assert.ok(appScript.includes('resolvePostalSelection'), 'app.js debe corregir selecciones de CP inválidas');
  assert.ok(appScript.includes('postalRowsForLocation'), 'app.js debe filtrar las filas por municipio y CP');
});

test('el código postal 29010 aparece preseleccionado por defecto', () => {
  assert.match(indexHtml, /id="cp-chip">29010</, 'el chip inicial debe ser 29010');
  assert.ok(appScript.includes("cp: '29010'"), 'el estado inicial debe usar 29010');
});

test('el simulador colorea cuota y ahorro como resultado y no muestra % financiado', () => {
  assert.ok(!indexHtml.includes('% Financiado</th>'), 'la tabla no debe mostrar la columna % financiado');
  assert.ok(appScript.includes('viablePayment'), 'la cuota debe evaluarse por capacidad mensual');
  assert.ok(appScript.includes('viableSavings'), 'el ahorro debe evaluarse por ahorro disponible');
});

test('el mapa amplía con Ctrl/⌘ + rueda o pinza sin capturar el scroll de la página', () => {
  const mapStart = appScript.indexOf('async function initMap()');
  const mapEnd = appScript.indexOf('// Controles de zoom', mapStart);
  const mapInit = appScript.slice(mapStart, mapEnd);

  assert.ok(mapInit, 'app.js debe inicializar el mapa en initMap');

  const hintMatch = indexHtml.match(/id="map-hint"[^>]*>([^<]+)</);
  assert.ok(hintMatch, 'la leyenda debe incluir una pista de interacción identificable');
  assert.match(
    hintMatch[1],
    /Ctrl\/⌘ \+ rueda o pinza/,
    'la pista debe explicar la tecla modificadora y la pinza táctil'
  );
  assert.match(
    hintMatch[1],
    /teclado: \+ \/ −/,
    'la pista debe explicar la alternativa de teclado'
  );
  assert.match(
    indexHtml,
    /id="postal-map"[^>]*aria-describedby="map-hint"/,
    'el mapa debe asociar la pista de interacción para lectores de pantalla'
  );

  assert.ok(mapInit.includes('scrollWheelZoom: true'), 'Leaflet debe procesar la rueda con modificador');
  assert.ok(mapInit.includes('touchZoom: true'), 'debe mantenerse el zoom táctil con pinza');
  assert.ok(mapInit.includes('keyboard: true'), 'debe mantenerse el zoom y desplazamiento con teclado');
  assert.match(
    mapInit,
    /!event\.ctrlKey\s*&&\s*!event\.metaKey/,
    'debe reconocer Ctrl y ⌘ y tratar sin modificador la rueda'
  );
  assert.ok(mapInit.includes('stopPropagation'), 'sin modificador la rueda no debe llegar a Leaflet');
  assert.doesNotMatch(
    mapInit,
    /state\.map\.on\(['"]focus['"]/,
    'el foco no debe activar por sí solo la captura de la rueda'
  );
});

test('el control para volver a toda la provincia usa un botón con icono antihorario', () => {
  const start = appScript.indexOf('function addMapControls');
  const end = appScript.indexOf('async function init()', start);
  const resetControl = appScript.slice(start, end);

  assert.ok(resetControl, 'app.js debe definir los controles del mapa');
  assert.ok(!resetControl.includes('⤢'), 'el control no debe usar el símbolo ⤢');
  assert.match(
    resetControl,
    /DomUtil\.create\(\s*'button'/,
    'el control debe ser un botón nativo para ratón, táctil y teclado'
  );
  assert.match(
    resetControl,
    /<svg[^>]*aria-hidden="true"/,
    'el icono decorativo debe ocultarse a lectores de pantalla'
  );
  assert.match(
    resetControl,
    /title\s*=\s*'Ver toda la provincia'/,
    'debe mantenerse el texto de ayuda'
  );
  assert.match(
    resetControl,
    /aria-label['"],\s*'Ver toda la provincia'/,
    'debe mantenerse el nombre accesible'
  );
  assert.match(
    resetControl,
    /map\.fitBounds\(state\.mapBounds/,
    'debe restablecer la extensión provincial'
  );
  assert.ok(
    !/state\.(cp|municipio)\s*=/.test(resetControl),
    'no debe alterar la selección de municipio ni código postal'
  );
});

test('los selectores personalizados se manejan con teclado y reflejan la opción activa', () => {
  assert.match(indexHtml, /id="cp-trigger"[^>]*aria-labelledby="cp-caption cp-chip"/, 'el botón del CP debe estar etiquetado');
  assert.match(indexHtml, /id="period-caption-codigos"/, 'el periodo debe tener una etiqueta asociada');
  assert.ok(appScript.includes("button.tabIndex = -1"), 'las opciones no deben quedar en el orden de tabulación');
  assert.ok(appScript.includes("button.setAttribute('role', 'option')"), 'cada opción debe declarar su rol');
  assert.ok(appScript.includes("button.setAttribute('aria-selected'"), 'las opciones deben exponer si están seleccionadas');
  assert.ok(appScript.includes("event.key === 'Enter' || event.key === ' '"), 'Enter y Espacio deben confirmar la opción activa');
  assert.ok(appScript.includes("event.key === 'Escape'"), 'Escape debe cerrar el listbox');
  assert.ok(appScript.includes('trigger.focus()'), 'al cerrar debe devolverse el foco al control');
  assert.ok(appScript.includes("scrollIntoView({ block: 'nearest' })"), 'la opción activa debe desplazarse a la vista');
  assert.ok(appScript.includes("item.classList.toggle('active', item === button)"), 'la opción activa debe tener estado visible');
});

test('las cifras de la interfaz fuerzan el separador de miles', () => {
  const groupingCount = (appScript.match(/useGrouping: 'always'/g) || []).length;

  assert.ok(groupingCount >= 4, 'los formateadores numéricos y monetarios deben agrupar miles');
  assert.match(appScript, /function fmtPrice\(value\)[\s\S]*numberFormat\.format\(value\)/, 'el precio por m² debe usar el formateador agrupado');
  assert.match(appScript, /function fmtNumber\(value\)[\s\S]*numberFormat\.format\(value\)/, 'las compraventas deben usar el formateador agrupado');
});

test('la navegación móvil mantiene visibles las secciones y la vista activa', () => {
  assert.match(indexHtml, /class="nav-link active"[^>]*aria-current="page"/, 'la vista inicial debe marcarse como actual');
  assert.match(indexHtml, /data-view="simulador"[^>]*aria-controls="view-simulador"/, 'cada pestaña debe declarar la vista que controla');
  assert.ok(appScript.includes("button.setAttribute('aria-current', 'page')"), 'la vista activa debe actualizarse para lectores de pantalla');
  assert.ok(appScript.includes("button.scrollIntoView({ block: 'nearest', inline: 'nearest' })"), 'la pestaña activa debe quedar visible');
  assert.match(stylesCss, /@media \(max-width: 760px\)[\s\S]*?\.main-nav\s*\{[\s\S]*?flex-wrap:\s*wrap[\s\S]*?overflow:\s*visible;/, 'la navegación móvil no debe recortar ni ocultar pestañas');
});

test('los gráficos de líneas permiten deslizar el dedo en móvil sin bloquear el scroll vertical', () => {
  const drawStart = appScript.indexOf('function drawLine(');
  const drawEnd = appScript.indexOf('const chartWatchers', drawStart);
  const drawLine = appScript.slice(drawStart, drawEnd);

  assert.ok(drawLine, 'app.js debe definir drawLine');

  ['pointerdown', 'pointermove', 'pointerup', 'pointercancel', 'lostpointercapture'].forEach(eventName => {
    assert.ok(
      drawLine.includes(`addEventListener('${eventName}'`),
      `el gráfico debe escuchar ${eventName}`
    );
  });

  assert.match(
    drawLine,
    /event\.pointerType === 'mouse'/,
    'el ratón debe conservar intacto el hover de escritorio'
  );
  assert.match(
    drawLine,
    /Math\.abs\(dx\) >= Math\.abs\(dy\)/,
    'debe distinguir el gesto horizontal del vertical'
  );
  assert.match(
    drawLine,
    /Math\.abs\(item\.x - localX\)/,
    'debe elegir el punto válido más cercano en horizontal'
  );
  assert.ok(
    drawLine.includes("classList.add('active')"),
    'debe resaltar el punto activo durante la exploración'
  );
  assert.match(
    drawLine,
    /Math\.max\(4, Math\.min\(pr\.left - er\.left, maxLeft\)\)/,
    'el tooltip debe quedar dentro del ancho del gráfico'
  );
  assert.match(
    drawLine,
    /Math\.min\(pr\.top - er\.top - tooltip\.offsetHeight - 9, maxTop\)/,
    'el tooltip debe quedar dentro del alto del gráfico'
  );
  assert.ok(
    drawLine.includes('clearActivePoint()'),
    'al soltar debe limpiarse el punto activo y ocultarse el tooltip'
  );
  assert.match(
    stylesCss,
    /\.chart-area\s*\{[\s\S]*?touch-action:\s*pan-y;/,
    'el gesto vertical debe seguir desplazando la página'
  );
  assert.match(
    stylesCss,
    /\.chart-area svg\s*\{[\s\S]*?touch-action:\s*pan-y;/,
    'el SVG también debe permitir el desplazamiento vertical'
  );
  assert.match(
    stylesCss,
    /\.chart-point:hover,\s*\.chart-point\.active\s*\{/,
    'el punto activo debe compartir el resaltado del hover'
  );
});
