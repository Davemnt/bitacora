// Ajustes: seguridad, apariencia, materias y copias de seguridad.

import * as store from './store.js';
import { verifyPin, savePin, getAutolock, setAutolock, getHideLock, setHideLock } from './lock.js';
import { openModal, toast, confirmDialog, promptDialog, openMenu } from './ui.js';
import { currentUser, signOut } from './auth.js';
import { TYPE_INFO } from './types.js';
import { icon, esc, downloadFile, dateKey, fmtLong, htmlToText } from './util.js';

const THEME_KEY = 'bitacora_theme';

export function getThemePref() {
  return localStorage.getItem(THEME_KEY) || 'system';
}

export function applyTheme(pref = getThemePref()) {
  const dark = pref === 'dark' || (pref === 'system' && matchMedia('(prefers-color-scheme: dark)').matches);
  document.documentElement.dataset.theme = dark ? 'dark' : 'light';
  const btn = document.getElementById('themeBtn');
  if (btn) {
    btn.innerHTML = icon(dark ? 'sun' : 'moon');
    btn.setAttribute('aria-label', dark ? 'Usar tema claro' : 'Usar tema oscuro');
  }
}

export function setThemePref(pref) {
  localStorage.setItem(THEME_KEY, pref);
  applyTheme(pref);
}

export function openSettings() {
  return openModal({
    title: 'Ajustes',
    size: 'md',
    render(body) {
      const theme = getThemePref();
      const autolock = getAutolock();
      const hideLock = getHideLock();
      body.innerHTML = `
        <section class="set-section">
          <h3>Apariencia</h3>
          <div class="seg-control" role="radiogroup" aria-label="Tema">
            ${[['light', 'Claro'], ['dark', 'Oscuro'], ['system', 'Sistema']]
              .map(([v, l]) => `<button role="radio" aria-checked="${theme === v}" class="${theme === v ? 'on' : ''}" data-theme-opt="${v}">${l}</button>`)
              .join('')}
          </div>
        </section>

        <section class="set-section">
          <h3>Seguridad</h3>
          <div class="set-row">
            <div><strong>Cuenta de Google</strong><p class="muted">${esc(currentUser()?.email || 'Sin cuenta')} · solo esta cuenta puede ver tus notas.</p></div>
            <button class="btn btn-ghost btn-sm" data-sign-out>Cerrar sesión</button>
          </div>
          <div class="set-row">
            <div><strong>PIN de acceso</strong><p class="muted">Se usa para desbloquear el diario en todos tus dispositivos.</p></div>
            <button class="btn btn-ghost btn-sm" data-change-pin>Cambiar PIN</button>
          </div>
          <div class="set-row">
            <div><strong>Sin actividad</strong><p class="muted">Pide el PIN tras un tiempo sin usar la app.</p></div>
            <select class="select select-sm" data-autolock>
              ${[[5, '5 minutos'], [10, '10 minutos'], [15, '15 minutos'], [30, '30 minutos'], [60, '1 hora'], [0, 'Nunca']]
                .map(([v, l]) => `<option value="${v}" ${autolock === v ? 'selected' : ''}>${l}</option>`)
                .join('')}
            </select>
          </div>
          <div class="set-row">
            <div><strong>Al salir de la app</strong><p class="muted">Al bloquear el teléfono o cambiar de app o pestaña. Al cerrar el navegador siempre se bloquea.</p></div>
            <select class="select select-sm" data-hide-lock>
              ${[[-1, 'No bloquear'], [1, 'Tras 1 minuto'], [5, 'Tras 5 minutos'], [0, 'Bloquear al instante']]
                .map(([v, l]) => `<option value="${v}" ${hideLock === v ? 'selected' : ''}>${l}</option>`)
                .join('')}
            </select>
          </div>
        </section>

        <section class="set-section">
          <div class="set-head"><h3>Materias</h3><button class="btn btn-ghost btn-sm" data-add-nb>${icon('plus')}Nueva</button></div>
          <div class="nb-list" data-nb-list></div>
        </section>

        <section class="set-section">
          <h3>Copia de seguridad</h3>
          <p class="muted">Descarga todas tus entradas para guardarlas fuera de la app.</p>
          <div class="set-actions">
            <button class="btn btn-ghost btn-sm" data-export="json">${icon('download')}Copia completa (.json)</button>
            <button class="btn btn-ghost btn-sm" data-export="md">${icon('download')}Texto (.md)</button>
            <button class="btn btn-ghost btn-sm" data-import>${icon('upload')}Restaurar copia</button>
            <input type="file" accept="application/json,.json" hidden data-import-input />
          </div>
        </section>`;

      const renderNotebooks = () => {
        const { entries } = store.getState();
        const notebooks = store.subjects();
        body.querySelector('[data-nb-list]').innerHTML = notebooks.length
          ? notebooks
              .map((n) => `
                <div class="nb-row">
                  <label class="nb-color" title="Color"><i class="dot" style="background:${n.color}"></i>
                    <select data-nb-color="${n.id}" aria-label="Color de ${esc(n.name)}">
                      ${store.NOTEBOOK_COLORS.map((c, i) => `<option value="${c}" ${c === n.color ? 'selected' : ''}>Color ${i + 1}</option>`).join('')}
                    </select>
                  </label>
                  <span class="nb-name">${esc(n.name)}</span>
                  <span class="muted">${entries.filter((e) => e.type === 'note' && e.category === n.id).length}</span>
                  <button class="icon-btn icon-btn-sm" data-nb-rename="${n.id}" aria-label="Renombrar">${icon('pen')}</button>
                  <button class="icon-btn icon-btn-sm" data-nb-delete="${n.id}" aria-label="Eliminar">${icon('trash')}</button>
                </div>`)
              .join('')
          : '<p class="muted">No tienes materias. Úsalas para ordenar tus apuntes de estudio.</p>';
      };
      renderNotebooks();
      const unsub = store.subscribe(renderNotebooks);
      new MutationObserver((_, obs) => {
        if (!body.isConnected) {
          unsub();
          obs.disconnect();
        }
      }).observe(document.getElementById('modalRoot'), { childList: true });

      body.addEventListener('click', async (e) => {
        const t = e.target.closest('button');
        if (!t) return;
        if (t.dataset.themeOpt) {
          setThemePref(t.dataset.themeOpt);
          body.querySelectorAll('[data-theme-opt]').forEach((b) => {
            b.classList.toggle('on', b === t);
            b.setAttribute('aria-checked', b === t);
          });
        } else if ('changePin' in t.dataset) {
          changePinDialog();
        } else if ('signOut' in t.dataset) {
          const ok = await confirmDialog({
            title: 'Cerrar sesión',
            message: 'En este dispositivo tendrás que volver a entrar con Google. Tus notas no se borran.',
            confirmText: 'Cerrar sesión',
          });
          if (ok) {
            window.dispatchEvent(new Event('bitacora:flush'));
            signOut();
          }
        } else if ('addNb' in t.dataset) {
          await newSubject();
        } else if (t.dataset.nbRename) {
          const nb = store.getNotebook(t.dataset.nbRename);
          await renameSubject(nb);
        } else if (t.dataset.nbDelete) {
          await deleteSubject(store.getNotebook(t.dataset.nbDelete));
        } else if (t.dataset.export) {
          exportData(t.dataset.export);
        } else if ('import' in t.dataset) {
          body.querySelector('[data-import-input]').click();
        }
      });

      body.addEventListener('change', (e) => {
        if (e.target.dataset.nbColor) {
          const nb = store.getNotebook(e.target.dataset.nbColor);
          store.saveNotebook({ ...nb, color: e.target.value });
        } else if ('autolock' in e.target.dataset) {
          setAutolock(Number(e.target.value));
          toast('Bloqueo automático actualizado', 'success');
        } else if ('hideLock' in e.target.dataset) {
          setHideLock(Number(e.target.value));
          toast('Bloqueo al salir actualizado', 'success');
        } else if ('importInput' in e.target.dataset) {
          importData(e.target);
        }
      });
    },
  });
}

export async function newSubject() {
  const name = await promptDialog({ title: 'Nueva materia', label: 'Nombre', placeholder: 'Ej.: Historia, Física, Inglés', confirmText: 'Crear' });
  if (!name) return null;
  const nb = store.saveNotebook({ name });
  toast(`Materia "${name}" creada`, 'success');
  return nb;
}

async function renameSubject(nb) {
  const name = await promptDialog({ title: 'Renombrar materia', label: 'Nombre', value: nb.name });
  if (name) store.saveNotebook({ ...nb, name });
}

async function deleteSubject(nb) {
  const ok = await confirmDialog({ title: 'Eliminar materia', message: `Se eliminará "${nb.name}". Sus notas se conservan, pero quedarán sin materia.`, confirmText: 'Eliminar', danger: true });
  if (ok) await store.deleteNotebook(nb.id);
  return ok;
}

/** Menú de opciones de una materia (renombrar, color, eliminar). */
export function editSubjectMenu(anchor, id, onDeleted) {
  const nb = store.getNotebook(id);
  if (!nb) return;
  const colors = store.NOTEBOOK_COLORS;
  openMenu(anchor, [
    { label: 'Renombrar', icon: 'pen', onSelect: () => renameSubject(nb) },
    { label: 'Cambiar color', icon: 'settings', onSelect: () => store.saveNotebook({ ...nb, color: colors[(colors.indexOf(nb.color) + 1) % colors.length] }) },
    '-',
    { label: 'Eliminar materia', icon: 'trash', danger: true, onSelect: async () => (await deleteSubject(nb)) && onDeleted?.() },
  ]);
}

function changePinDialog() {
  openModal({
    title: 'Cambiar PIN',
    size: 'sm',
    render(body, close) {
      body.innerHTML = `
        <form class="form" autocomplete="off">
          <label class="field"><span>PIN actual</span><input class="input" name="cur" type="password" inputmode="numeric" pattern="[0-9]*" maxlength="8" autofocus /></label>
          <label class="field"><span>Nuevo PIN (4 a 8 dígitos)</span><input class="input" name="next" type="password" inputmode="numeric" pattern="[0-9]*" maxlength="8" /></label>
          <label class="field"><span>Repite el nuevo PIN</span><input class="input" name="confirm" type="password" inputmode="numeric" pattern="[0-9]*" maxlength="8" /></label>
          <p class="form-error" role="alert"></p>
          <div class="modal-actions">
            <button type="button" class="btn btn-ghost" data-no>Cancelar</button>
            <button class="btn btn-primary">Cambiar PIN</button>
          </div>
        </form>`;
      const form = body.querySelector('form');
      const err = body.querySelector('.form-error');
      body.querySelector('[data-no]').onclick = () => close();
      form.onsubmit = async (e) => {
        e.preventDefault();
        const cur = form.cur.value.trim();
        const next = form.next.value.trim();
        if (!/^\d{4,8}$/.test(next)) return (err.textContent = 'El nuevo PIN debe tener entre 4 y 8 dígitos');
        if (next !== form.confirm.value.trim()) return (err.textContent = 'Los PIN nuevos no coinciden');
        if (!(await verifyPin(cur))) return (err.textContent = 'El PIN actual no es correcto');
        try {
          await savePin(next);
          close();
          toast('PIN actualizado en todos tus dispositivos', 'success');
        } catch (ex) {
          err.textContent = 'No se pudo guardar. Revisa tu conexión';
        }
      };
    },
  });
}

// ---------- Exportar / importar ----------

async function exportData(kind) {
  const { entries, notebooks } = store.getState();
  const stamp = dateKey();
  if (kind === 'json') {
    // Lo privado viaja cifrado, tal como está guardado; el texto (.md) no lo incluye
    const data = { app: 'bitacora', version: 2, exportedAt: new Date().toISOString(), notebooks, entries, private: await store.privateBackup() };
    downloadFile(`bitacora-${stamp}.json`, JSON.stringify(data, null, 2), 'application/json');
  } else {
    const md = entries
      .slice()
      .sort((a, b) => a.createdAt.localeCompare(b.createdAt))
      .map((e) => {
        const nb = e.type === 'note' && store.getNotebook(e.category);
        const src = [e.source.author, e.source.work, e.source.url].filter(Boolean).join(', ');
        const when = e.type === 'journal' ? fmtLong(e.date) : e.createdAt.slice(0, 10);
        const meta = [TYPE_INFO[e.type].label, when, nb?.name, e.url, src, e.tags.map((t) => '#' + t).join(' ')].filter(Boolean).join(' · ');
        const items = e.items.map((i) => `- [${i.done ? 'x' : ' '}] ${i.text}`).join('\n');
        const heading = e.title || (e.type === 'journal' ? fmtLong(e.date) : 'Sin título');
        return `## ${heading}\n_${meta}_\n\n${e.type === 'list' ? items + '\n\n' : ''}${e.type === 'list' ? htmlToText(e.html) : e.content}\n`;
      })
      .join('\n---\n\n');
    downloadFile(`bitacora-${stamp}.md`, `# Bitácora\n\n${md}`, 'text/markdown');
  }
  toast('Copia descargada', 'success');
}

async function importData(input) {
  const file = input.files[0];
  input.value = '';
  if (!file) return;
  try {
    const data = JSON.parse(await file.text());
    const entries = Array.isArray(data) ? data : data.entries || data.notes;
    if (!Array.isArray(entries)) throw new Error('Formato no reconocido');
    const ok = await confirmDialog({
      title: 'Restaurar copia',
      message: `Se importarán ${entries.length} entradas. Las que ya existan con el mismo identificador se reemplazarán.`,
      confirmText: 'Restaurar',
    });
    if (!ok) return;
    (data.notebooks || data.categories || []).forEach((nb) => nb?.id && nb.name && store.saveNotebook(nb));
    const n = store.importEntries(entries.filter((e) => e?.type !== 'private'));
    let p = 0;
    if (data.private) {
      try {
        p = await store.restorePrivate(data.private);
      } catch (err) {
        toast(err.message, 'error');
      }
    }
    toast(`${n} entradas restauradas${p ? ` y ${p} privadas` : ''}`, 'success');
  } catch (err) {
    console.error(err);
    toast('No se pudo leer el archivo de copia', 'error');
  }
}
