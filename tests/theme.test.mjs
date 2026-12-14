import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const theme = require('../web/assets/js/theme.js');

test('la preferencia explícita del tema tiene prioridad sobre el sistema', () => {
  assert.equal(theme.resolveTheme('dark', false), 'dark');
  assert.equal(theme.resolveTheme('light', true), 'light');
});

test('sin preferencia explícita se respeta el tema del sistema', () => {
  assert.equal(theme.resolveTheme(null, true), 'dark');
  assert.equal(theme.resolveTheme(null, false), 'light');
  assert.equal(theme.resolveTheme('desconocido', true), 'dark');
});

test('la preferencia guardada solo acepta los temas conocidos', () => {
  const storage = value => ({
    getItem: key => key === theme.STORAGE_KEY ? value : null
  });

  assert.equal(theme.readStoredTheme(storage('dark')), 'dark');
  assert.equal(theme.readStoredTheme(storage('light')), 'light');
  assert.equal(theme.readStoredTheme(storage('otro')), null);
  assert.equal(theme.readStoredTheme(null), null);
});

test('un almacenamiento bloqueado no impide aplicar el tema', () => {
  const blocked = {
    getItem() {
      throw new Error('Bloqueado');
    },
    setItem() {
      throw new Error('Bloqueado');
    }
  };

  assert.equal(theme.readStoredTheme(blocked), null);
  assert.equal(theme.writeStoredTheme(blocked, 'dark'), false);
});

test('guardar la preferencia escribe el tema elegido', () => {
  const values = new Map();
  const storage = {
    getItem: key => values.get(key) ?? null,
    setItem: (key, value) => values.set(key, value)
  };

  assert.equal(theme.writeStoredTheme(storage, 'dark'), true);
  assert.equal(values.get(theme.STORAGE_KEY), 'dark');
  assert.equal(theme.readStoredTheme(storage), 'dark');
  assert.equal(theme.writeStoredTheme(storage, 'otro'), false);
  assert.equal(values.get(theme.STORAGE_KEY), 'dark');
});

test('aplicar el tema actualiza el atributo del documento y color-scheme', () => {
  const documentElement = { dataset: {}, style: {} };

  assert.equal(theme.applyTheme('dark', { documentElement }), 'dark');
  assert.equal(documentElement.dataset.theme, 'dark');
  assert.equal(documentElement.style.colorScheme, 'dark');

  assert.equal(theme.applyTheme('light', { documentElement }), 'light');
  assert.equal(documentElement.dataset.theme, 'light');
  assert.equal(documentElement.style.colorScheme, 'light');
});
