// Diario personal: entradas cifradas que se abren con un código propio, distinto del PIN de la app.

import * as store from './store.js';
import { row } from './views.js';
import { icon, esc, fmtMonthYear, parseKey } from './util.js';
import { toast, confirmDialog } from './ui.js';

const MIN_LEN = 6;

let vaultConfig; // undefined: sin consultar · null: no existe · objeto: existe
let configError = false;
let checking = false;

async function loadConfig() {
  if (checking) return;
  checking = true;
  try {
    vaultConfig = await store.fetchVaultConfig();
    configError = false;
  } catch (err) {
    console.warn('No se pudo consultar la configuración de Privado', err);
    configError = true;
  }
  checking = false;
  if (location.hash.startsWith('#/private')) {
    const view = document.getElementById('view');
    if (view) renderPrivate(view);
  }
}

// ---------- Vistas ----------

function gate(inner) {
  return `
    <div class="page">
      <div class="private-gate">
        <div class="private-gate-ic">${icon('lock')}</div>
        ${inner}
      </div>
    </div>`;
}

function openForm() {
  return gate(`
    <h1 class="private-title">Diario personal</h1>
    <p class="private-text">Escribe tu código para abrir tu diario.</p>
    <form class="private-form" data-private-form data-mode="open" autocomplete="off">
      <input class="input" type="password" name="code" placeholder="Código privado" aria-label="Código privado" autocomplete="current-password" required />
      <p class="private-error" data-private-error role="alert"></p>
      <button class="btn btn-primary btn-block">${icon('lock')}Abrir</button>
    </form>
    <p class="private-note">Es distinto del PIN de la app. Se cierra al bloquear la app o al recargar la página.</p>`);
}

function createForm() {
  return gate(`
    <h1 class="private-title">Tu diario personal</h1>
    <p class="private-text">Tu diario, con su propio código. Lo que escribas aquí se guarda <b>cifrado</b>: nadie puede leerlo sin el código, ni siquiera desde la base de datos.</p>
    <form class="private-form" data-private-form data-mode="create" autocomplete="off">
      <input class="input" type="password" name="code" placeholder="Crea un código (mínimo ${MIN_LEN} caracteres)" aria-label="Código nuevo" autocomplete="new-password" required />
      <input class="input" type="password" name="confirm" placeholder="Repite el código" aria-label="Repite el código" autocomplete="new-password" required />
      <div class="private-warn">${icon('idea')}<span><b>Guárdalo bien.</b> Si olvidas este código, las entradas privadas no se pueden recuperar de ninguna forma. Una frase es más segura que un número.</span></div>
      <p class="private-error" data-private-error role="alert"></p>
      <button class="btn btn-primary btn-block">${icon('lock')}Crear mi diario personal</button>
    </form>`);
}

function message(title, text, action = '') {
  return gate(`<h1 class="private-title">${esc(title)}</h1><p class="private-text">${text}</p>${action}`);
}

function list() {
  const { privateEntries } = store.getState();
  const months = new Map();
  privateEntries.forEach((e) => {
    const k = e.date.slice(0, 7);
    if (!months.has(k)) months.set(k, []);
    months.get(k).push(e);
  });
  const unencrypted = store.getState().entries.filter((e) => e.type === 'journal').length;
  const notice = unencrypted
    ? `<div class="private-migrate">${icon('book')}<span>Tienes ${unencrypted} ${unencrypted === 1 ? 'entrada' : 'entradas'} de diario sin cifrar.</span><button class="btn btn-primary btn-sm" data-private-migrate>Pasarlas aquí</button></div>`
    : '';
  const body = privateEntries.length
    ? [...months]
        .map(([k, items]) => `<h2 class="private-month">${esc(fmtMonthYear(parseKey(k + '-01')))}</h2><div class="rows">${items.map((e) => row(e)).join('')}</div>`)
        .join('')
    : `<div class="empty"><div class="empty-ic">${icon('pen')}</div><h3>Nada por aquí todavía</h3><p>Escribe tu primera entrada privada. Solo tú podrás leerla.</p><button class="btn btn-primary btn-sm" data-new="private">${icon('plus')}Escribir</button></div>`;

  return `
    <div class="page">
      <header class="page-head">
        <div class="page-head-main">
          <span class="page-ic t-private">${icon('lock')}</span>
          <div>
            <h1 class="page-title">Diario personal</h1>
            <p class="page-blurb">${privateEntries.length} ${privateEntries.length === 1 ? 'entrada' : 'entradas'} · cifradas con tu código</p>
          </div>
        </div>
        <div class="page-actions">
          <button class="btn btn-ghost btn-sm" data-action="lock-private">${icon('lock')}Cerrar</button>
          <button class="btn btn-primary btn-sm" data-new="private">${icon('plus')}Entrada</button>
        </div>
      </header>
      ${notice}
      ${body}
    </div>`;
}

export function renderPrivate(view) {
  const state = store.getState();
  if (state.privateOpen) {
    view.innerHTML = list();
    return;
  }

  // Conserva lo escrito si la vista se repinta al llegar datos nuevos
  const prevForm = view.querySelector('[data-private-form]');
  const typed = prevForm ? Object.fromEntries(new FormData(prevForm)) : null;
  const focused = prevForm?.contains(document.activeElement) ? document.activeElement.name : '';

  if (vaultConfig === undefined && !configError) {
    view.innerHTML = message('Diario personal', 'Comprobando…');
    loadConfig();
    return;
  }
  if (configError && vaultConfig === undefined) {
    view.innerHTML = message('Sin conexión', 'Conéctate a internet para abrir tu Diario personal en este dispositivo por primera vez.', '<button class="btn btn-ghost btn-sm" data-private-retry>Reintentar</button>');
    view.querySelector('[data-private-retry]').addEventListener('click', () => {
      configError = false;
      renderPrivate(view);
    });
    return;
  }
  if (!vaultConfig && state.privateCount) {
    view.innerHTML = message('No se puede abrir', 'Hay entradas privadas, pero falta la configuración del código. Restaura una copia de seguridad que la incluya.');
    return;
  }

  view.innerHTML = vaultConfig ? openForm() : createForm();
  const form = view.querySelector('[data-private-form]');
  if (typed && prevForm.dataset.mode === form.dataset.mode) {
    for (const [name, value] of Object.entries(typed)) if (form.elements[name]) form.elements[name].value = value;
  }
  (form.elements[focused] || (matchMedia('(pointer: fine)').matches && form.elements.code))?.focus();
}

// ---------- Pasar el diario sin cifrar ----------

export async function migrateJournal() {
  if (!store.getState().privateOpen) {
    location.hash = '#/private';
    toast('Primero abre tu Diario personal con su código');
    return;
  }
  const n = store.getState().entries.filter((e) => e.type === 'journal').length;
  if (!n) return;
  const ok = await confirmDialog({
    title: 'Pasar al Diario personal',
    message: `Se cifrarán ${n} ${n === 1 ? 'entrada' : 'entradas'} con tu código y solo podrán leerse con él. Si olvidas el código, no se podrán recuperar.`,
    confirmText: 'Pasarlas',
  });
  if (!ok) return;
  const moved = store.moveJournalToPrivate();
  toast(`${moved} ${moved === 1 ? 'entrada pasada' : 'entradas pasadas'} a tu Diario personal`, 'success');
  location.hash = '#/private';
}

// ---------- Envío ----------

export async function submitPrivate(form) {
  const error = form.querySelector('[data-private-error]');
  const button = form.querySelector('button');
  const code = form.elements.code.value;
  const setError = (msg) => {
    error.textContent = msg;
    form.classList.remove('shake');
    void form.offsetWidth;
    if (msg) form.classList.add('shake');
  };

  if (form.dataset.mode === 'create') {
    if (code.length < MIN_LEN) return setError(`El código debe tener al menos ${MIN_LEN} caracteres.`);
    if (code !== form.elements.confirm.value) return setError('Los códigos no coinciden.');
  }

  button.disabled = true;
  const label = button.innerHTML;
  button.textContent = form.dataset.mode === 'create' ? 'Creando…' : 'Abriendo…';
  setError('');
  try {
    if (form.dataset.mode === 'create') {
      await store.setupPrivate(code);
      vaultConfig = await store.fetchVaultConfig().catch(() => vaultConfig);
    } else if (!(await store.unlockPrivate(code, vaultConfig))) {
      form.elements.code.value = '';
      form.elements.code.focus();
      setError('Código incorrecto.');
    }
  } catch (err) {
    console.error(err);
    setError('No se pudo completar. Inténtalo de nuevo.');
  } finally {
    if (form.isConnected) {
      button.disabled = false;
      button.innerHTML = label;
    }
  }
}
