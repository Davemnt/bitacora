// Categorías propias: espacios que crea el usuario (nombre, icono y color), además de los que trae la app.

import * as store from './store.js';
import { TYPE_INFO, SPACES } from './types.js';
import { openModal, openMenu, confirmDialog, toast } from './ui.js';
import { icon, esc } from './util.js';

export const CUSTOM = 'custom';

export const ICON_CHOICES = [
  'folder', 'book', 'study', 'idea', 'heart', 'star', 'users', 'calendar', 'pen', 'flame',
  'globe', 'tag', 'scroll', 'mic', 'checklist', 'home', 'sun', 'smile', 'image', 'quote-mark',
];

/** Datos para mostrar una entrada: nombre del espacio, icono, color y enlace, también en categorías propias. */
export function entryInfo(e) {
  if (e.type === CUSTOM) {
    const s = store.getNotebook(e.category);
    const name = s?.name || 'Sin categoría';
    return { label: name, short: name, spaceLabel: name, icon: s?.icon || 'folder', color: s?.color || '', href: s ? `#/c/${s.id}` : '#/' };
  }
  const info = TYPE_INFO[e.type];
  const space = SPACES[info.space];
  return { label: info.label, short: info.short, spaceLabel: space?.label || info.short, icon: space?.icon || info.icon, typeIcon: info.icon, color: '', href: `#/${info.space}` };
}

/** Estilo en línea que da el color de la categoría a los iconos (`--t`). */
export const tint = (color) => (color ? `style="--t:${color}"` : '');

// ---------- Crear y editar ----------

/** Diálogo para crear o editar una categoría. Devuelve la categoría guardada o nada. */
export function spaceDialog(existing = null) {
  const colors = store.NOTEBOOK_COLORS;
  let iconName = existing?.icon || 'folder';
  let color = existing?.color || colors[store.customSpaces().length % colors.length];
  return openModal({
    title: existing ? 'Editar categoría' : 'Nueva categoría',
    size: 'sm',
    render(body, close) {
      body.innerHTML = `
        <form class="form space-form" autocomplete="off">
          <div class="space-preview" data-preview></div>
          <label class="field"><span>Nombre</span>
            <input class="input" name="name" value="${esc(existing?.name || '')}" placeholder="Ej.: Discursos, Seminario, Ministración" maxlength="40" autofocus required />
          </label>
          <div class="field"><span>Icono</span>
            <div class="icon-pick" role="radiogroup" aria-label="Icono">
              ${ICON_CHOICES.map((n) => `<button type="button" role="radio" aria-checked="${n === iconName}" aria-label="${n}" data-icon-pick="${n}">${icon(n)}</button>`).join('')}
            </div>
          </div>
          <div class="field"><span>Color</span>
            <div class="color-pick" role="radiogroup" aria-label="Color">
              ${colors.map((c) => `<button type="button" role="radio" aria-checked="${c === color}" aria-label="Color" data-color-pick="${c}" style="--c:${c}"></button>`).join('')}
            </div>
          </div>
          <p class="form-error" role="alert"></p>
          <div class="modal-actions">
            <button type="button" class="btn btn-ghost" data-no>Cancelar</button>
            <button class="btn btn-primary">${existing ? 'Guardar' : 'Crear categoría'}</button>
          </div>
        </form>`;
      const form = body.querySelector('form');
      const preview = () => {
        const name = form.name.value.trim() || 'Mi categoría';
        body.querySelector('[data-preview]').innerHTML = `<span class="space-preview-ic" style="--t:${color}">${icon(iconName)}</span><b>${esc(name)}</b>`;
        body.querySelectorAll('[data-icon-pick]').forEach((b) => b.setAttribute('aria-checked', b.dataset.iconPick === iconName));
        body.querySelectorAll('[data-color-pick]').forEach((b) => b.setAttribute('aria-checked', b.dataset.colorPick === color));
        body.querySelector('.icon-pick').style.setProperty('--t', color);
      };
      preview();
      form.name.addEventListener('input', preview);
      body.addEventListener('click', (e) => {
        const ic = e.target.closest('[data-icon-pick]');
        const co = e.target.closest('[data-color-pick]');
        if (ic) iconName = ic.dataset.iconPick;
        if (co) color = co.dataset.colorPick;
        if (ic || co) preview();
      });
      body.querySelector('[data-no]').onclick = () => close();
      form.onsubmit = (e) => {
        e.preventDefault();
        const name = form.name.value.trim();
        if (!name) return (body.querySelector('.form-error').textContent = 'Escribe un nombre');
        const saved = store.saveNotebook({ ...(existing || {}), name, icon: iconName, color, kind: 'space' });
        toast(existing ? 'Categoría actualizada' : `Categoría "${name}" creada`, 'success');
        close(saved);
      };
    },
  });
}

async function deleteSpace(s) {
  const n = store.getState().entries.filter((e) => e.type === CUSTOM && e.category === s.id).length;
  const ok = await confirmDialog({
    title: 'Eliminar categoría',
    message: n
      ? `Se eliminará "${s.name}". ${n === 1 ? 'Su nota pasará' : `Sus ${n} notas pasarán`} a Estudio, sin materia; no se pierde nada.`
      : `Se eliminará "${s.name}".`,
    confirmText: 'Eliminar',
    danger: true,
  });
  if (!ok) return false;
  const notes = store.getState().entries.filter((e) => e.type === CUSTOM && e.category === s.id);
  // Primero se borra la categoría (eso deja sus notas sin categoría) y después se pasan a Estudio;
  // al revés, el segundo guardado partiría de los datos viejos y desharía el cambio de tipo
  await store.deleteNotebook(s.id);
  notes.forEach((e) => store.saveEntry({ ...e, type: 'note', category: '' }));
  return true;
}

/** Menú de una categoría: editar o eliminar. */
export function spaceMenu(anchor, id, onDeleted) {
  const s = store.getNotebook(id);
  if (!s) return;
  openMenu(anchor, [
    { label: 'Editar nombre, icono y color', icon: 'pen', onSelect: () => spaceDialog(s) },
    '-',
    { label: 'Eliminar categoría', icon: 'trash', danger: true, onSelect: async () => (await deleteSpace(s)) && onDeleted?.() },
  ]);
}
