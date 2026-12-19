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

test('index.html incluye una vista previa social para LinkedIn con imagen 1200x900', () => {
  const expectedUrl = 'https://mariaortunor.github.io/ScraperPEN/';
  const expectedImage = `${expectedUrl}assets/img/social-preview-favicon-1200x900.png`;

  assert.ok(indexHtml.includes(`<link rel="canonical" href="${expectedUrl}">`), 'falta la URL canónica');
  assert.ok(indexHtml.includes('<meta property="og:type" content="website">'), 'falta el tipo Open Graph');
  assert.ok(indexHtml.includes('<meta property="og:locale" content="es_ES">'), 'falta el idioma Open Graph');
  assert.ok(indexHtml.includes('<meta property="og:site_name" content="ScraperPEN">'), 'falta el nombre del sitio');
  assert.match(indexHtml, /<meta property="og:title" content="[^"]+">/, 'falta el título Open Graph');
  assert.match(indexHtml, /<meta property="og:description" content="[^"]+">/, 'falta la descripción Open Graph');
  assert.ok(indexHtml.includes(`<meta property="og:url" content="${expectedUrl}">`), 'la URL Open Graph debe ser absoluta');
  assert.ok(indexHtml.includes(`<meta property="og:image" content="${expectedImage}">`), 'la imagen Open Graph debe ser absoluta y estar en web/assets/img');
  assert.ok(indexHtml.includes('<meta property="og:image:type" content="image/png">'), 'falta el tipo de la imagen Open Graph');
  assert.ok(indexHtml.includes('<meta property="og:image:width" content="1200">'), 'falta el ancho de la imagen Open Graph');
  assert.ok(indexHtml.includes('<meta property="og:image:height" content="900">'), 'falta la altura de la imagen Open Graph');
  assert.match(indexHtml, /<meta property="og:image:alt" content="[^"]+">/, 'falta el texto alternativo de la imagen Open Graph');
  assert.ok(indexHtml.includes('<meta name="twitter:card" content="summary_large_image">'), 'falta la tarjeta grande de Twitter/X');
  assert.ok(indexHtml.includes(`<meta name="twitter:image" content="${expectedImage}">`), 'la imagen social debe reutilizarse en Twitter/X');

  const previewPath = new URL('../web/assets/img/social-preview-favicon-1200x900.png', import.meta.url);
  assert.ok(existsSync(previewPath), 'falta la imagen social publicada en web/assets/img');

  const preview = readFileSync(previewPath);
  assert.equal(preview.subarray(0, 8).toString('hex'), '89504e470d0a1a0a', 'la vista previa debe ser un PNG válido');
  assert.equal(preview.readUInt32BE(16), 1200, 'la vista previa debe medir 1200 px de ancho');
  assert.equal(preview.readUInt32BE(20), 900, 'la vista previa debe medir 900 px de alto');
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
  assert.match(indexHtml, /data-theme-toggle[^>]*role="switch"/, 'el control de tema debe presentarse como interruptor');
  assert.match(indexHtml, /data-theme-toggle[^>]*aria-checked="false"/, 'el interruptor debe declarar su estado inicial');
  assert.match(indexHtml, /data-theme-toggle[^>]*aria-label="Modo oscuro"/, 'el control debe tener un nombre accesible');
  assert.match(indexHtml, /<div class="sidebar-head">[\s\S]*?<div class="nav-caption"[^>]*>SECCIONES<\/div>[\s\S]*?id="theme-toggle"[\s\S]*?<\/div>[\s\S]*?<nav class="main-nav"/, 'el botón de tema debe ir arriba a la derecha, junto a Secciones');
  assert.match(indexHtml, /data-theme-icon="moon"[\s\S]*?data-theme-icon="sun"[^>]*hidden/, 'el botón debe incluir la luna visible y el sol oculto al inicio');
  assert.match(indexHtml, /data-theme-icon="sun"[^>]*focusable="false"[\s\S]*?<circle/, 'el icono del sol debe ser SVG accesible y minimalista');
  assert.doesNotMatch(indexHtml, /theme-toggle-track|theme-toggle-text/, 'el botón debe ser minimalista y no incluir pista ni texto');
  assert.match(themeScript, /button\.setAttribute\('aria-label', 'Modo oscuro'\)/, 'el interruptor debe conservar un nombre accesible estable');
  assert.match(themeScript, /button\.title = dark \? 'Cambiar a tema claro' : 'Cambiar a tema oscuro'/, 'el título debe describir la acción disponible');
  assert.match(themeScript, /const activeIcon = dark \? 'sun' : 'moon'/, 'en oscuro debe mostrarse el sol y en claro la luna');
  assert.match(themeScript, /icon\.toggleAttribute\('hidden', icon\.dataset\.themeIcon !== activeIcon\)/, 'solo debe quedar visible el icono del tema correspondiente');
  assert.match(themeScript, /setAttribute\('aria-checked', dark \? 'true' : 'false'\)/, 'el interruptor debe reflejar el tema activo');
  assert.match(themeScript, /prefers-color-scheme: dark/, 'debe respetarse la preferencia del sistema');
  assert.match(themeScript, /addEventListener\('change'/, 'debe reaccionar a cambios del sistema sin elección explícita');
  assert.match(stylesCss, /html\[data-theme="dark"\]/, 'los estilos deben incluir el tema oscuro');
  assert.match(stylesCss, /\.theme-toggle\s*\{[\s\S]*?width:\s*28px;[\s\S]*?height:\s*28px;[\s\S]*?border:\s*1px solid var\(--sidebar-border\);[\s\S]*?border-radius:\s*8px;[\s\S]*?background:\s*transparent;[\s\S]*?color:\s*var\(--nav-icon\);/, 'el botón minimalista debe usar un tamaño proporcional a Secciones, el contorno y el icono de la barra lateral');
  assert.match(stylesCss, /\.theme-toggle:hover\s*\{[\s\S]*?background:\s*var\(--sidebar-hover-bg\);[\s\S]*?color:\s*var\(--sidebar-hover-text\);/, 'el botón debe compartir el hover de la barra lateral');
  assert.match(stylesCss, /\.theme-toggle-icon\s*\{[\s\S]*?width:\s*16px;[\s\S]*?stroke:\s*currentColor;/, 'los iconos SVG deben ser de trazo fino y heredar el color');
  assert.match(stylesCss, /\.theme-toggle-icon\[hidden\]\s*\{[\s\S]*?display:\s*none;/, 'el icono inactivo debe ocultarse');
  assert.doesNotMatch(stylesCss, /--theme-toggle-(bg|thumb|text|icon)/, 'no deben usarse tokens propios ajenos a la paleta lateral');
  assert.match(stylesCss, /\.sidebar-head\s*\{[\s\S]*?justify-content:\s*space-between/, 'la cabecera lateral debe alinear Secciones y el botón');
  assert.match(stylesCss, /@media \(max-width: 760px\)\s*\{[\s\S]*?\.theme-toggle\s*\{[\s\S]*?width:\s*40px;[\s\S]*?height:\s*40px;/, 'en móvil el botón debe conservar un objetivo táctil de 40 px');
  assert.match(stylesCss, /html\[data-theme="dark"\]\s*\{[\s\S]*?--sidebar-border:\s*#24363a;[\s\S]*?--nav-icon:\s*#6cc9bf;/, 'el tema oscuro debe conservar el contorno y el icono de la barra lateral');
});

test('la barra lateral agrupa la navegación bajo el título Secciones', () => {
  assert.match(indexHtml, /<div class="nav-caption" aria-hidden="true">SECCIONES<\/div>/, 'el título de la navegación debe ser Secciones');
  assert.ok(!indexHtml.includes('>ANÁLISIS<'), 'no debe quedar el antiguo título Análisis');
});

test('el TOP 5 mantiene separados los puestos y no colapsa los números', () => {
  assert.match(stylesCss, /\.overview-grid \.ranking-panel\s*\{[\s\S]*?min-height:\s*280px/, 'el panel del ranking debe reservar altura suficiente');
  assert.match(stylesCss, /\.overview-grid \.ranking-panel \.ranking-list\s*\{[\s\S]*?gap:\s*8px;[\s\S]*?overflow-y:\s*auto/, 'la lista del ranking debe mantener separación y permitir desplazamiento si falta altura');
  assert.match(stylesCss, /\.overview-grid \.ranking-panel \.ranking-list \.rank-row\s*\{[\s\S]*?flex:\s*1 1 0;[\s\S]*?min-height:\s*33px/, 'cada puesto debe conservar su altura mínima');
  assert.match(stylesCss, /@media \(max-width: 760px\)\s*\{[\s\S]*?\.overview-grid \.ranking-panel \.ranking-list\s*\{[\s\S]*?gap:\s*10px;[\s\S]*?overflow:\s*visible;/, 'en móvil los puestos deben conservar separación visible');
});

test('el acceso del TOP 5 a códigos postales usa un icono SVG de redirección en lugar de un emoji', () => {
  const actionMatch = indexHtml.match(/<button class="text-action" data-go="codigos">[\s\S]*?<\/button>/);

  assert.ok(actionMatch, 'falta el botón Ver códigos postales del TOP 5');
  const action = actionMatch[0];

  assert.ok(!action.includes('↗'), 'el botón no debe usar el carácter de flecha que se renderiza como emoji en móvil y tablet');
  assert.match(
    action,
    /<svg class="text-action-icon" viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M7 17 17 7M7 7h10v10"><\/path><\/svg>/,
    'el botón debe incluir un icono SVG de redirección decorativo'
  );
  assert.match(
    stylesCss,
    /\.text-action\s*\{\s*display:\s*inline-flex;[\s\S]*?align-items:\s*center;[\s\S]*?gap:\s*4px;/,
    'el icono debe alinearse verticalmente con el texto'
  );
  assert.match(
    stylesCss,
    /\.text-action-icon\s*\{[\s\S]*?width:\s*13px;[\s\S]*?height:\s*13px;[\s\S]*?stroke:\s*currentColor;/,
    'el icono SVG debe heredar el color del botón'
  );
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

  assert.doesNotMatch(
    indexHtml,
    /id="map-hint"|class="map-hint"|Arrastra para mover/,
    'la leyenda no debe mostrar una pista de interacción bajo el gradiente'
  );
  assert.doesNotMatch(
    indexHtml,
    /id="postal-map"[^>]*aria-describedby="map-hint"/,
    'el mapa no debe referenciar una pista eliminada'
  );
  assert.doesNotMatch(stylesCss, /\.map-hint\b|--map-hint/, 'no deben quedar estilos de una pista eliminada');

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

test('los gráficos usan marcas redondas en el eje Y con separador de miles', () => {
  const scaleStart = appScript.indexOf('function niceAxisScale');
  const scaleEnd = appScript.indexOf('function drawLine', scaleStart);
  const scaleFn = appScript.slice(scaleStart, scaleEnd);
  const drawStart = appScript.indexOf('function drawLine(');
  const drawEnd = appScript.indexOf('const chartWatchers', drawStart);
  const drawLine = appScript.slice(drawStart, drawEnd);

  assert.ok(scaleFn, 'app.js debe calcular una escala redonda para el eje Y');
  assert.ok(scaleFn.includes('[1, 2, 5]'), 'los pasos deben ser 1, 2 o 5 por una potencia de 10');
  assert.ok(scaleFn.includes('tickCount < 4 || tickCount > 6'), 'deben quedar entre 4 y 6 marcas');
  assert.ok(
    scaleFn.includes('Math.floor(max / step + 1e-9) + 1'),
    'el límite superior debe ser el siguiente múltiplo del paso'
  );
  assert.ok(drawLine.includes('niceAxisScale(max)'), 'drawLine debe usar la escala redonda');
  assert.ok(drawLine.includes('scale.values.map'), 'las marcas deben recorrer la escala calculada');
  assert.ok(drawLine.includes('tickLabels[index]'), 'cada marca debe usar su etiqueta formateada');
  assert.ok(drawLine.includes('numberFormat.format(value)'), 'las marcas deben reutilizar el formato con separador de miles');
  assert.ok(!drawLine.includes('max * 1.1'), 'no debe usarse el límite arbitrario anterior');
  assert.ok(!drawLine.includes('high * i / 3'), 'no deben repartirse cuatro marcas arbitrarias');
});

test('el mapa táctil muestra una leyenda persistente del CP seleccionado', () => {
  assert.ok(appScript.includes('function usesTouchMapLegend'), 'debe detectar dispositivos sin hover');
  assert.ok(
    appScript.includes("matchMedia('(hover: none), (pointer: coarse)')"),
    'la detección debe basarse en hover y puntero grueso'
  );
  assert.ok(appScript.includes('mapLegendCP'), 'la leyenda debe conservar el CP activo');
  assert.ok(appScript.includes("panel.className = 'map-selection'"), 'debe existir un panel de leyenda del CP');
  assert.ok(
    appScript.includes('Cerrar leyenda del código postal'),
    'la leyenda debe ofrecer un control de cierre accesible'
  );
  assert.ok(appScript.includes('updateMapLegendPanel(values, metric)'), 'la leyenda debe refrescarse tras redibujar el mapa');
  assert.ok(appScript.includes('bubblingMouseEvents: false'), 'el clic en un CP no debe cerrar la leyenda al llegar al mapa');
  assert.match(appScript, /state\.map\.on\('click',[\s\S]*?hideMapLegend\(\)/, 'tocar una zona vacía debe cerrar la leyenda');
  assert.ok(appScript.includes("themeColor('--map-hover'"), 'el CP seleccionado debe resaltarse en el mapa');
  assert.ok(appScript.includes('layer.bindTooltip('), 'el hover de escritorio debe conservar el tooltip');
  assert.match(stylesCss, /\.map-selection\s*\{[\s\S]*?position:\s*absolute;[\s\S]*?top:\s*10px;[\s\S]*?left:\s*10px;/, 'la leyenda debe situarse en la esquina libre del mapa');
  assert.match(stylesCss, /\.map-selection\[hidden\]\s*\{[\s\S]*?display:\s*none/, 'la leyenda debe poder ocultarse');
});

test('el simulador añade iconos de ayuda accesibles a todos sus campos', () => {
  const fields = [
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
    'sim-price-step'
  ];

  assert.equal(
    (indexHtml.match(/data-sim-help/g) || []).length,
    fields.length,
    'cada campo editable debe tener un icono de información'
  );

  const labels = [...indexHtml.matchAll(/<label\b[\s\S]*?<\/label>/g)].map(match => match[0]);

  labels.forEach(label => {
    assert.ok(!label.includes('data-sim-help'), 'el icono no debe estar dentro del label para no enfocar el input');
  });

  fields.forEach(id => {
    const infoId = `${id}-info`;
    const helpId = `${id}-help`;

    assert.match(indexHtml, new RegExp(`id="${infoId}"[^>]*data-sim-help`), `falta el icono de ${id}`);
    assert.match(indexHtml, new RegExp(`id="${infoId}"[^>]*aria-label="[^"]+"`), `el icono de ${id} debe tener nombre accesible`);
    assert.match(indexHtml, new RegExp(`id="${infoId}"[^>]*aria-expanded="false"`), `el icono de ${id} debe declarar su estado`);
    assert.match(indexHtml, new RegExp(`id="${infoId}"[^>]*aria-controls="${helpId}"`), `el icono de ${id} debe controlar su explicación`);
    assert.match(indexHtml, new RegExp(`id="${helpId}"[^>]*role="tooltip"`), `falta la explicación de ${id}`);
    assert.match(indexHtml, new RegExp(`id="${id}"[^>]*aria-describedby="${helpId}"`), `la explicación debe asociarse al control ${id}`);
  });

  assert.match(indexHtml, /Suma de los salarios netos mensuales/, 'la ayuda del sueldo debe aclarar que se suman los salarios de quienes solicitan la hipoteca');
  assert.match(indexHtml, /préstamos, seguros/, 'la ayuda de gastos fijos debe mencionar préstamos y seguros');
  assert.match(indexHtml, /Límite de endeudamiento que establece el banco/, 'la ayuda de la cuota debe explicar que lo fija el banco');
  assert.match(indexHtml, /entre el 30 % y el 35 %/, 'la ayuda de la cuota debe indicar el rango habitual');
  assert.match(indexHtml, /hasta un 40 %/, 'la ayuda de la cuota debe indicar el máximo editable');
  assert.ok(!indexHtml.includes('amortización francesa'), 'la ayuda del interés no debe explicar el cálculo');
  assert.match(indexHtml, /7 % general de Andalucía/, 'la ayuda del ITP debe aclarar el valor por defecto');
  assert.match(indexHtml, /Diferencia entre escenarios consecutivos/, 'la ayuda del salto debe explicar su efecto');
  assert.match(indexHtml, /Porcentaje del precio de la vivienda que cubre la hipoteca/, 'la ayuda de financiado debe explicar el campo');

  assert.ok(appScript.includes('function setupInfoHelp'), 'app.js debe gestionar la ayuda de simulador y tarjetas KPI');
  assert.ok(appScript.includes('[data-sim-help], [data-kpi-help]'), 'la ayuda debe cubrir tanto el simulador como las variaciones KPI');
  assert.ok(appScript.includes("button.addEventListener('mouseenter'"), 'la ayuda debe abrirse al pasar el cursor');
  assert.ok(appScript.includes("button.addEventListener('mouseleave'"), 'la ayuda debe cerrarse al retirar el cursor');
  assert.ok(appScript.includes("button.addEventListener('focus'"), 'la ayuda debe abrirse con el foco de teclado');
  assert.ok(appScript.includes("button.addEventListener('click'"), 'la ayuda debe alternarse con clic o toque');
  assert.ok(appScript.includes("event.key === 'Escape'"), 'Escape debe cerrar la ayuda');
  assert.ok(appScript.includes('event.preventDefault()'), 'el icono no debe activar el campo asociado');
  assert.ok(appScript.includes('entry.help.hidden = false'), 'la ayuda debe mostrarse sin alterar el valor del campo');
  assert.ok(appScript.includes('setupInfoHelp();'), 'la ayuda debe conectarse al iniciar el dashboard');
  assert.ok(!appScript.includes('revealHelp'), 'la ayuda no debe provocar desplazamientos al abrirse');
  assert.match(stylesCss, /\.simulation-help\s*\{[\s\S]*?position:\s*fixed;/, 'la ayuda debe superponerse sin desplazar el formulario');
  assert.ok(!/\.simulation-help\s*\{[^}]*position:\s*static/.test(stylesCss), 'la ayuda no debe pasar a flujo en móvil');
  assert.ok(appScript.includes('const rightSide = buttonRect.right + 8'), 'el popover debe anclarse junto al icono de información');
  assert.ok(appScript.includes('document.documentElement.clientWidth'), 'la ayuda debe ajustarse al ancho visible sin tapar la barra de desplazamiento');
  assert.ok(appScript.includes('document.documentElement.clientHeight'), 'la ayuda debe ajustarse a la altura visible');
  assert.match(stylesCss, /\.simulation-info\s*\{[\s\S]*?width:\s*13px;[\s\S]*?height:\s*13px;/, 'el icono debe ser pequeño como el texto');
  assert.match(stylesCss, /\.simulation-info::before\s*\{[\s\S]*?inset:\s*-7px;/, 'el área pulsable debe ampliarse sin agrandar el icono');
  assert.match(stylesCss, /\.simulation-help\[hidden\]\s*\{[\s\S]*?display:\s*none/, 'la ayuda debe respetar el estado oculto');
  assert.match(stylesCss, /\.simulation-help\s*\{[\s\S]*?background:\s*var\(--tooltip-bg\);[\s\S]*?color:\s*var\(--ink\);/, 'la ayuda debe usar los colores del tema');
  assert.match(stylesCss, /html\[data-theme="dark"\]\s*\{[\s\S]*?--tooltip-bg:[\s\S]*?--tooltip-border:/, 'el tema oscuro debe definir los colores de la ayuda');
});

test('el porcentaje de cuota y el plazo son deslizadores con límites del banco y 40 años', () => {
  assert.match(indexHtml, /id="sim-max-ratio"[^>]*type="range"[^>]*min="0"[^>]*max="40"[^>]*step="1"[^>]*value="35"/, 'el porcentaje máximo de cuota debe ser un deslizador de 0 a 40 % con 35 % por defecto');
  assert.match(indexHtml, /id="sim-years"[^>]*type="range"[^>]*min="1"[^>]*max="40"[^>]*step="1"[^>]*value="30"/, 'el plazo debe ser un deslizador de 1 a 40 años');
  assert.match(indexHtml, /id="sim-max-ratio-value"[^>]*for="sim-max-ratio"[^>]*>35</, 'el deslizador de cuota debe mostrar su valor');
  assert.match(indexHtml, /id="sim-years-value"[^>]*for="sim-years"[^>]*>30</, 'el deslizador de plazo debe mostrar su valor');
  assert.ok(appScript.includes("'sim-max-ratio': 'sim-max-ratio-value'"), 'app.js debe sincronizar el valor del deslizador de cuota');
  assert.ok(appScript.includes("'sim-years': 'sim-years-value'"), 'app.js debe sincronizar el valor del deslizador de plazo');
  assert.ok(appScript.includes('clampNumber(options.maxRatio, 0, 40)'), 'el cálculo debe limitar la cuota al 40 %');
  assert.ok(appScript.includes('clampNumber(options.years, 1, 40)'), 'el cálculo debe limitar el plazo a 40 años');
  assert.match(stylesCss, /\.simulation-input input\[type="range"\]/, 'los deslizadores deben tener estilos propios');
});

test('la auditoría responsive mantiene menús dentro de pantalla y objetivos táctiles cómodos', () => {
  assert.ok(appScript.includes('const fitMenu'), 'los listbox deben ajustarse al viewport');
  assert.ok(
    appScript.includes('menu.style.left = `${Math.round(left - rootRect.left)}px`'),
    'el menú debe desplazarse horizontalmente si sobresale'
  );
  assert.ok(appScript.includes("window.addEventListener('resize', fitMenu)"), 'el menú debe reajustarse al cambiar el tamaño');
  assert.match(stylesCss, /\.period-menu\s*\{[\s\S]*?max-width:\s*calc\(100vw - 16px\)/, 'los menús no deben superar el ancho visible');
  assert.match(stylesCss, /@media \(max-width: 760px\), \(pointer: coarse\)/, 'debe haber reglas táctiles específicas');
  assert.match(stylesCss, /\.leaflet-touch \.leaflet-control-zoom a,[\s\S]*?\.leaflet-touch \.map-reset-control button\s*\{[\s\S]*?width:\s*36px;[\s\S]*?height:\s*36px;/, 'los controles del mapa deben ampliarse en pantallas táctiles');
});

test('la leyenda del mapa conserva el gradiente completo y no se recorta', () => {
  assert.match(
    stylesCss,
    /\.legend-gradient\{height:8px;flex:1 1 160px;min-width:120px;/,
    'el gradiente debe reservar un ancho mínimo y no colapsar frente a la pista'
  );
  assert.match(
    stylesCss,
    /@media \(min-width: 1151px\)\s*\{\s*\.postal-map\s*\{\s*min-height:\s*180px;/,
    'en escritorio el mapa debe poder reducir su altura mínima para no recortar la leyenda ni obligar a desplazarse'
  );
  assert.match(
    stylesCss,
    /@media \(max-height: 700px\) and \(min-width: 1151px\)/,
    'solo las alturas muy reducidas deben ganar scroll para no recortar la leyenda'
  );
});

test('el dashboard atribuye los datos al Consejo General del Notariado y enlaza su portal', () => {
  const footer = indexHtml.slice(indexHtml.indexOf('<footer'), indexHtml.indexOf('</footer>'));
  assert.ok(footer.includes('Según datos del'), 'el pie debe indicar la atribución');
  assert.ok(footer.includes('Consejo General del Notariado, disponibles en su Portal Estadístico'), 'el pie debe incluir la fórmula de atribución');
  assert.match(footer, /href="https:\/\/penotariado\.com\/inmobiliario\/"/, 'el pie debe enlazar al Portal Estadístico');

  const privacy = readFileSync(privacyPath, 'utf8');
  assert.match(privacy, /Consejo General del Notariado,[\s\S]*?Portal Estadístico/, 'la política debe atribuir los datos');
  assert.match(privacy, /href="https:\/\/penotariado\.com\/inmobiliario\/"/, 'la política debe enlazar al Portal Estadístico');
});
