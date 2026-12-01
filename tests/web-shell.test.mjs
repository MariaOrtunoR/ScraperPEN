import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';

const indexHtml = readFileSync(new URL('../web/index.html', import.meta.url), 'utf8');
const appScript = readFileSync(new URL('../web/assets/js/app.js', import.meta.url), 'utf8');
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

test('el código propio del dashboard no usa cookies ni almacenamiento local', () => {
  const storageApiPattern = /document\.cookie|localStorage|sessionStorage|indexedDB/;

  assert.doesNotMatch(indexHtml, storageApiPattern, 'index.html no debe usar almacenamiento local');
  assert.doesNotMatch(appScript, storageApiPattern, 'app.js no debe usar cookies ni almacenamiento local');
});
