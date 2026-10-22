// Componentes de interfaz: avisos, diálogos, menús y tooltip.

import { esc, icon } from './util.js';

export function toast(message, type = 'info') {
  const root = document.getElementById('toastRoot');
  const el = document.createElement('div');
  el.className = `toast toast-${type}`;
  el.innerHTML = `${icon(type === 'error' ? 'x' : 'check')}<span>${esc(message)}</span>`;
  root.appendChild(el);
  requestAnimationFrame(() => el.classList.add('show'));
  setTimeout(() => {
    el.classList.remove('show');
    setTimeout(() => el.remove(), 250);
  }, type === 'error' ? 5000 : 2600);
}

/**
 * Abre un diálogo. `render(body, close)` rellena el contenido.
 * Devuelve una promesa que se resuelve con el valor pasado a `close`.
 */
export function openModal({ title, size = 'md', render }) {
  return new Promise((resolve) => {
    const root = document.getElementById('modalRoot');
    const wrap = document.createElement('div');
    wrap.className = 'modal-wrap';
    wrap.innerHTML = `
      <div class="modal-scrim"></div>
      <div class="modal modal-${size}" role="dialog" aria-modal="true" aria-label="${esc(title)}">
        <div class="modal-head">
          <h2>${esc(title)}</h2>
          <button class="icon-btn" data-close aria-label="Cerrar">${icon('x')}</button>
        </div>
        <div class="modal-body"></div>
      </div>`;
    root.appendChild(wrap);
    const prevFocus = document.activeElement;

    const close = (value) => {
      document.removeEventListener('keydown', onKey, true);
      wrap.classList.remove('show');
      setTimeout(() => wrap.remove(), 200);
      prevFocus?.focus?.();
      resolve(value);
    };
    const onKey = (e) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        close(undefined);
      }
    };
    document.addEventListener('keydown', onKey, true);
    wrap.querySelector('.modal-scrim').addEventListener('click', () => close(undefined));
    wrap.querySelector('[data-close]').addEventListener('click', () => close(undefined));

    render(wrap.querySelector('.modal-body'), close);
    requestAnimationFrame(() => {
      wrap.classList.add('show');
      wrap.querySelector('[autofocus]')?.focus();
    });
  });
}

export function confirmDialog({ title, message, confirmText = 'Aceptar', danger = false }) {
  return openModal({
    title,
    size: 'sm',
    render(body, close) {
      body.innerHTML = `
        <p class="modal-text">${esc(message)}</p>
        <div class="modal-actions">
          <button class="btn btn-ghost" data-no>Cancelar</button>
          <button class="btn ${danger ? 'btn-danger' : 'btn-primary'}" data-yes autofocus>${esc(confirmText)}</button>
        </div>`;
      body.querySelector('[data-no]').onclick = () => close(false);
      body.querySelector('[data-yes]').onclick = () => close(true);
    },
  }).then((v) => !!v);
}

export function promptDialog({ title, label, value = '', placeholder = '', confirmText = 'Guardar' }) {
  return openModal({
    title,
    size: 'sm',
    render(body, close) {
      body.innerHTML = `
        <form class="form">
          <label class="field"><span>${esc(label)}</span>
            <input class="input" name="v" value="${esc(value)}" placeholder="${esc(placeholder)}" autofocus autocomplete="off" />
          </label>
          <div class="modal-actions">
            <button type="button" class="btn btn-ghost" data-no>Cancelar</button>
            <button class="btn btn-primary">${esc(confirmText)}</button>
          </div>
        </form>`;
      const form = body.querySelector('form');
      body.querySelector('[data-no]').onclick = () => close(null);
      form.onsubmit = (e) => {
        e.preventDefault();
        const v = form.v.value.trim();
        if (v) close(v);
      };
    },
  });
}

/** Menú contextual anclado a un elemento. `items`: [{label, icon, danger, onSelect}] */
export function openMenu(anchor, items) {
  closeMenu();
  const menu = document.createElement('div');
  menu.className = 'menu';
  menu.setAttribute('role', 'menu');
  menu.innerHTML = items
    .map((it, i) => (it === '-' ? '<hr />' : `<button role="menuitem" data-i="${i}" class="${it.danger ? 'danger' : ''}">${it.icon ? icon(it.icon) : ''}<span>${esc(it.label)}</span></button>`))
    .join('');
  document.body.appendChild(menu);

  const r = anchor.getBoundingClientRect();
  const mw = menu.offsetWidth;
  const mh = menu.offsetHeight;
  let left = Math.min(r.right - mw, window.innerWidth - mw - 8);
  left = Math.max(8, left);
  let top = r.bottom + 6;
  if (top + mh > window.innerHeight - 8) top = Math.max(8, r.top - mh - 6);
  menu.style.left = `${left}px`;
  menu.style.top = `${top}px`;

  menu.addEventListener('click', (e) => {
    const b = e.target.closest('[data-i]');
    if (!b) return;
    const item = items[Number(b.dataset.i)];
    closeMenu();
    item.onSelect?.();
  });
  setTimeout(() => {
    document.addEventListener('pointerdown', outside, true);
    document.addEventListener('keydown', escClose, true);
  });
  activeMenu = menu;
}

let activeMenu = null;
function outside(e) {
  if (activeMenu && !activeMenu.contains(e.target)) closeMenu();
}
function escClose(e) {
  if (e.key === 'Escape') {
    e.stopPropagation();
    closeMenu();
  }
}
export function closeMenu() {
  activeMenu?.remove();
  activeMenu = null;
  document.removeEventListener('pointerdown', outside, true);
  document.removeEventListener('keydown', escClose, true);
}

// ---------- Tooltip para gráficos y calendario ----------

export function bindTooltips(root) {
  const tip = document.getElementById('tooltip');
  const show = (el) => {
    tip.innerHTML = el.dataset.tip;
    tip.hidden = false;
    const r = el.getBoundingClientRect();
    const tw = tip.offsetWidth;
    const left = Math.min(Math.max(8, r.left + r.width / 2 - tw / 2), window.innerWidth - tw - 8);
    let top = r.top - tip.offsetHeight - 8;
    if (top < 8) top = r.bottom + 8;
    tip.style.left = `${left}px`;
    tip.style.top = `${top}px`;
  };
  const hide = () => (tip.hidden = true);
  root.addEventListener('pointerover', (e) => {
    const el = e.target.closest('[data-tip]');
    if (el) show(el);
  });
  root.addEventListener('pointerout', (e) => {
    const el = e.target.closest('[data-tip]');
    if (el && !el.contains(e.relatedTarget)) hide();
  });
  root.addEventListener('focusin', (e) => {
    const el = e.target.closest('[data-tip]');
    if (el) show(el);
  });
  root.addEventListener('focusout', hide);
}
