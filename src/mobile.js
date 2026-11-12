// Navegación para el móvil: hojas que suben desde abajo, al alcance del pulgar.

import * as store from './store.js';
import { SPACES, PUBLIC_TYPES } from './types.js';
import { openModal } from './ui.js';
import { tint } from './spaces.js';
import { icon, esc } from './util.js';

export const isNarrow = () => matchMedia('(max-width: 860px)').matches;

/** Abre una hoja inferior; se cierra sola al navegar a otra pantalla. */
function sheet(title, render) {
  return openModal({
    title,
    size: 'sheet',
    render(body, close) {
      const onNav = () => close();
      window.addEventListener('hashchange', onNav, { once: true });
      render(body, (v) => {
        window.removeEventListener('hashchange', onNav);
        close(v);
      });
    },
  });
}

function tile(href, iconName, type, label, count, style = '') {
  return `
    <a class="sheet-tile t-${type}" ${style} href="${href}">
      <span class="sheet-tile-ic">${icon(iconName)}</span>
      <span class="sheet-tile-label">${esc(label)}</span>
      ${count ? `<span class="sheet-tile-count">${count}</span>` : ''}
    </a>`;
}

function chips(title, items) {
  if (!items.length) return '';
  return `<h3 class="sheet-h">${title}</h3><div class="sheet-chips">${items.join('')}</div>`;
}

/** Hoja «Más»: todos los espacios, materias, grupos de reunión, etiquetas y ajustes. */
export function openMoreSheet(onAction) {
  const { entries, privateEntries, privateOpen } = store.getState();
  const count = (type) => entries.filter((e) => e.type === type).length;

  const spaces = Object.entries(SPACES)
    .filter(([k]) => k !== 'home' && (k !== 'journal' || count('journal')))
    .map(([k, s]) => tile(`#/${k}`, s.icon, s.type, s.label, k === 'private' ? (privateOpen ? privateEntries.length : 0) : count(s.type)));
  store.customSpaces().forEach((s) => spaces.push(tile(`#/c/${s.id}`, s.icon || 'folder', 'custom', s.name, entries.filter((e) => e.type === 'custom' && e.category === s.id).length, tint(s.color))));
  spaces.push(tile('#/favorites', 'star', 'fav', 'Favoritos', entries.filter((e) => e.favorite).length));
  spaces.push(`<button class="sheet-tile sheet-tile-add" data-sheet-action="new-space"><span class="sheet-tile-ic">${icon('plus')}</span><span class="sheet-tile-label">Nueva categoría</span></button>`);

  const chip = (href, dot, label) => `<a class="sheet-chip" href="${href}">${dot ? `<i class="dot" style="background:${dot}"></i>` : ''}${esc(label)}</a>`;
  const tagCounts = new Map();
  entries.forEach((e) => e.tags.forEach((t) => tagCounts.set(t, (tagCounts.get(t) || 0) + 1)));
  const tags = [...tagCounts].sort((a, b) => b[1] - a[1]).slice(0, 14);

  sheet('Espacios', (body, close) => {
    body.innerHTML = `
      <div class="sheet-grid">${spaces.join('')}</div>
      ${chips('Materias', store.subjects().map((n) => chip(`#/study/${n.id}`, n.color, n.name)))}
      ${chips('Grupos de reunión', store.meetingGroups().map((n) => chip(`#/meetings/${n.id}`, n.color, n.name)))}
      ${chips('Etiquetas', tags.map(([t]) => chip(`#/tag/${encodeURIComponent(t)}`, '', '#' + t)))}
      <div class="sheet-actions">
        <button class="sheet-action" data-sheet-action="toggle-theme">${icon(document.documentElement.dataset.theme === 'dark' ? 'sun' : 'moon')}<span>Tema</span></button>
        <button class="sheet-action" data-sheet-action="settings">${icon('settings')}<span>Ajustes</span></button>
        <button class="sheet-action" data-sheet-action="lock">${icon('lock')}<span>Bloquear</span></button>
      </div>`;
    body.addEventListener('click', (e) => {
      const b = e.target.closest('[data-sheet-action]');
      if (!b) return;
      close();
      onAction(b.dataset.sheetAction);
    });
  });
}

/** Hoja «Crear»: botones grandes para cada tipo de entrada. */
export function openCreateSheet(onPick) {
  sheet('Crear', (body, close) => {
    body.innerHTML = `
      <div class="sheet-grid sheet-grid-create">
        ${PUBLIC_TYPES.map(([t, info]) => `
          <button class="sheet-tile t-${t}" data-create="${t}">
            <span class="sheet-tile-ic">${icon(t === 'journal' ? 'lock' : info.icon)}</span>
            <span class="sheet-tile-label">${esc(info.newLabel)}</span>
          </button>`).join('')}
        ${store.customSpaces().map((s) => `
          <button class="sheet-tile" ${tint(s.color)} data-create="custom:${s.id}">
            <span class="sheet-tile-ic">${icon(s.icon || 'folder')}</span>
            <span class="sheet-tile-label">${esc(s.name)}</span>
          </button>`).join('')}
        <button class="sheet-tile sheet-tile-add" data-create="__new-space">
          <span class="sheet-tile-ic">${icon('plus')}</span>
          <span class="sheet-tile-label">Nueva categoría</span>
        </button>
      </div>`;
    body.addEventListener('click', (e) => {
      const b = e.target.closest('[data-create]');
      if (!b) return;
      close();
      onPick(b.dataset.create);
    });
  });
}
