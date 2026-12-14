(function (root, factory) {
  const api = factory(root);

  if (typeof module === 'object' && module.exports) {
    module.exports = api;
  }

  if (root) {
    root.ScraperTheme = api;
  }
})(typeof globalThis !== 'undefined' ? globalThis : this, function (root) {
  'use strict';

  const STORAGE_KEY = 'scraperpen-theme';
  const THEMES = ['light', 'dark'];
  const CHANGE_EVENT = 'scraperpen:themechange';
  const doc = typeof document !== 'undefined' ? document : null;

  function isValidTheme(value) {
    return THEMES.includes(value);
  }

  // La elección explícita manda; si no existe, se sigue al sistema.
  function resolveTheme(stored, prefersDark) {
    if (isValidTheme(stored)) return stored;
    return prefersDark ? 'dark' : 'light';
  }

  function readStoredTheme(storage) {
    if (!storage) return null;

    try {
      const value = storage.getItem(STORAGE_KEY);
      return isValidTheme(value) ? value : null;
    } catch (error) {
      return null;
    }
  }

  function writeStoredTheme(storage, theme) {
    if (!storage || !isValidTheme(theme)) return false;

    try {
      storage.setItem(STORAGE_KEY, theme);
      return true;
    } catch (error) {
      return false;
    }
  }

  function applyTheme(theme, targetDocument) {
    const resolved = isValidTheme(theme)
      ? theme
      : resolveTheme(null, false);
    const element = targetDocument && targetDocument.documentElement;

    if (element) {
      element.dataset.theme = resolved;

      if (element.style) {
        element.style.colorScheme = resolved;
      }
    }

    return resolved;
  }

  let currentTheme = 'light';
  let explicitTheme = null;
  let storage = null;
  let systemQuery = null;

  function getStorage() {
    try {
      return root && root.localStorage ? root.localStorage : null;
    } catch (error) {
      return null;
    }
  }

  function systemPrefersDark() {
    try {
      return Boolean(systemQuery && systemQuery.matches);
    } catch (error) {
      return false;
    }
  }

  function updateButtons() {
    if (!doc) return;

    const dark = currentTheme === 'dark';
    const label = dark ? 'Modo claro' : 'Modo oscuro';

    doc.querySelectorAll('[data-theme-toggle]').forEach(button => {
      button.setAttribute('aria-label', label);
      button.title = dark ? 'Cambiar a tema claro' : 'Cambiar a tema oscuro';

      const icon = button.querySelector('[data-theme-icon]');

      if (icon) {
        icon.textContent = dark ? '☀' : '☾';
      }

      const text = button.querySelector('.theme-toggle-text');

      if (text) {
        text.textContent = label;
      }
    });
  }

  function notifyThemeChange() {
    if (!doc) return;

    try {
      doc.dispatchEvent(
        new root.CustomEvent(CHANGE_EVENT, {
          detail: { theme: currentTheme }
        })
      );
    } catch (error) {
      // Navegadores antiguos sin CustomEvent: el tema ya está aplicado.
    }
  }

  function commitTheme(theme) {
    currentTheme = applyTheme(theme, doc);
    updateButtons();
    notifyThemeChange();
    return currentTheme;
  }

  function setTheme(theme, persist = true) {
    if (!isValidTheme(theme)) return currentTheme;

    if (persist) {
      explicitTheme = theme;
      // Sin almacenamiento disponible, la preferencia dura la sesión.
      writeStoredTheme(storage, theme);
    }

    return commitTheme(theme);
  }

  function toggleTheme() {
    return setTheme(currentTheme === 'dark' ? 'light' : 'dark');
  }

  function getTheme() {
    return currentTheme;
  }

  function initTheme() {
    storage = getStorage();
    explicitTheme = readStoredTheme(storage);

    try {
      systemQuery = root.matchMedia
        ? root.matchMedia('(prefers-color-scheme: dark)')
        : null;
    } catch (error) {
      systemQuery = null;
    }

    currentTheme = applyTheme(
      resolveTheme(explicitTheme, systemPrefersDark()),
      doc
    );

    const handleSystemChange = () => {
      if (explicitTheme) return;
      commitTheme(systemPrefersDark() ? 'dark' : 'light');
    };

    if (systemQuery) {
      if (typeof systemQuery.addEventListener === 'function') {
        systemQuery.addEventListener('change', handleSystemChange);
      } else if (typeof systemQuery.addListener === 'function') {
        systemQuery.addListener(handleSystemChange);
      }
    }

    const bindToggles = () => {
      doc.querySelectorAll('[data-theme-toggle]').forEach(button => {
        if (button.dataset.themeBound === 'true') return;
        button.dataset.themeBound = 'true';
        button.addEventListener('click', toggleTheme);
      });

      updateButtons();
    };

    if (doc.readyState === 'loading') {
      doc.addEventListener('DOMContentLoaded', bindToggles, { once: true });
    } else {
      bindToggles();
    }
  }

  if (doc && doc.documentElement) {
    initTheme();
  }

  return {
    STORAGE_KEY,
    CHANGE_EVENT,
    resolveTheme,
    readStoredTheme,
    writeStoredTheme,
    applyTheme,
    getTheme,
    setTheme,
    toggleTheme
  };
});
