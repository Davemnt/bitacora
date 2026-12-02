// Página de nota: edición de cualquier tipo de contenido con guardado automático.

import * as store from './store.js';
import { MAX_DOC_BYTES } from './store.js';
import { TYPE_INFO, PUBLIC_TYPES, normalizeUrl } from './types.js';
import { CUSTOM, entryInfo, tint, spaceDialog } from './spaces.js';
import {
  refreshRefsAtCaret, linkifyRefs, linkifyUrls, isLibraryUrl, openLibrary, markLeaving, asSingleUrl, resolveLinkTarget, librarySearchUrl,
  urlLabel,
} from './gospel.js';
import { headingOf } from './views.js';
import { openReader, resumeReader } from './reader.js';
import { toast, openMenu, confirmDialog, promptDialog, openModal } from './ui.js';
import {
  icon, moodIcon, MOODS, esc, fmtLong, fmtTime, fmtShort, debounce, sanitizeHtml, htmlToText, countWords,
  compressImage, fileToDataUrl, dataUrlBytes, formatBytes, uid, fold,
} from './util.js';

const PLACEHOLDERS = {
  journal: ['Título (opcional)', 'Escribe sobre tu día…'],
  note: ['Título', 'Empieza tus apuntes…'],
  idea: ['Título (opcional)', 'Escribe tu idea…'],
  clip: ['Título (opcional)', 'Pega aquí la cita o el texto…'],
  list: ['Nombre de la lista', 'Notas (opcional)'],
  link: ['Título del enlace', '¿Por qué lo guardas? (opcional)'],
  meeting: ['Tema de la reunión', 'Apuntes de la reunión…'],
  custom: ['Título', 'Escribe aquí…'],
  private: ['Título (opcional)', 'Escribe con confianza: solo tú puedes leer esto…'],
};

/** Entradas con fecha y ánimo: el diario y las privadas. */
const isDiary = (type) => type === 'journal' || type === 'private';

const drafts = new Map(); // notas nuevas aún sin guardar
let current = null; // { entry, persisted, root, onBack }
let saveLater = null;

document.addEventListener('selectionchange', () => updateToolbar());
const flushNow = () => current && saveLater.flush();
window.addEventListener('bitacora:flush', flushNow);
window.addEventListener('pagehide', flushNow);

export function createDraft(type, fields = {}) {
  const e = store.newEntry(type, fields);
  drafts.set(e.id, e);
  return e.id;
}

export function isEditing(id) {
  return !!current && (!id || current.entry.id === id);
}

/** Guarda lo pendiente y cierra la nota abierta. */
export function leaveNote() {
  if (!current) return;
  // Se cierra antes de guardar: el guardado puede provocar un repintado inmediato
  const pendingSave = saveLater;
  drafts.delete(current.entry.id);
  current = null;
  pendingSave.flush();
}

export function renderNote(view, id, { onBack } = {}) {
  if (current?.entry.id === id && view.contains(current.root)) return true;
  leaveNote();
  const draft = drafts.get(id);
  const stored = store.getEntry(id);
  if (!draft && !stored) return false;
  const state = { entry: structuredClone(draft || stored), persisted: !!stored, root: null, onBack };
  current = state;
  saveLater = debounce(() => save(state), 600);
  render(view);
  if (stored) resumeReader(current.entry);
  if (!stored) {
    const t = current.entry.type;
    const sel = t === 'list' ? '.item-input' : t === 'link' && !current.entry.url ? '[data-url]' : t === 'note' ? '.title-input' : '.rte';
    current.root.querySelector(sel)?.focus();
  }
  return true;
}

function isEmpty(e) {
  return !e.title.trim() && !htmlToText(e.html).trim() && !e.attachments.length && !e.items.some((i) => i.text.trim()) && !e.url.trim();
}

function save(state) {
  const e = state.entry;
  if (!state.persisted && isEmpty(e)) return;
  try {
    store.saveEntry(e);
    state.persisted = true;
    drafts.delete(e.id);
    if (state === current) setSaveState('Guardado');
  } catch (err) {
    if (state === current) setSaveState('Sin guardar', true);
    toast(err.message, 'error');
  }
}

function changed() {
  setSaveState('Guardando…');
  updateFooter();
  saveLater();
}

function setSaveState(text, error = false) {
  const s = current?.root?.querySelector('.save-state');
  if (!s) return;
  s.textContent = text;
  s.classList.toggle('error', error);
}

// ---------- Render ----------

function render(view) {
  const e = current.entry;
  const info = TYPE_INFO[e.type];
  const where = entryInfo(e);
  const subject = (e.type === 'note' || e.type === 'meeting') && store.getNotebook(e.category);
  const [titlePh, bodyPh] = PLACEHOLDERS[e.type];

  view.innerHTML = `
    <div class="page page-note" data-note>
      <div class="note-bar">
        <button class="icon-btn" data-act="back" aria-label="Volver">${icon('arrow-left')}</button>
        <nav class="crumbs" aria-label="Ubicación">
          <a href="${where.href}"><span class="type-ic t-${e.type}" ${tint(where.color)}>${icon(where.icon)}</span><span class="crumb-text">${esc(where.spaceLabel)}</span></a>
          ${subject ? `<span class="crumb-sep">/</span><a href="#/${info.space}/${subject.id}"><span class="crumb-text">${esc(subject.name)}</span></a>` : ''}
        </nav>
        <span class="grow"></span>
        <span class="save-state">${current.persisted ? '' : 'Borrador'}</span>
        <button class="btn btn-ghost btn-sm read-btn" data-act="read" title="Modo lectura: la nota a pantalla completa, sin distracciones">${icon('book-open')}<span>Leer</span></button>
        ${e.type === 'private' ? `<span class="private-badge" title="Cifrada con tu código privado">${icon('lock')}Cifrada</span>` : `<button class="icon-btn ${e.favorite ? 'on-fav' : ''}" data-act="fav" aria-pressed="${e.favorite}" aria-label="Favorito" title="Favorito">${icon('star')}</button>`}
        <button class="icon-btn" data-act="more" aria-label="Más opciones">${icon('more')}</button>
      </div>

      <div class="note-sheet">
      <div class="note-body">
        <textarea class="title-input" rows="1" placeholder="${titlePh}" aria-label="Título" maxlength="200">${esc(e.title)}</textarea>

        <div class="props">
          ${e.type === 'private' ? '' : prop('layers', 'Tipo', `<select class="prop-select" data-type>${PUBLIC_TYPES.map(([t, i]) => `<option value="${t}" ${t === e.type ? 'selected' : ''}>${i.label}</option>`).join('')}<optgroup label="Mis categorías">${store.customSpaces().map((s) => `<option value="custom:${s.id}" ${e.type === CUSTOM && e.category === s.id ? 'selected' : ''}>${esc(s.name)}</option>`).join('')}<option value="__new-space">+ Nueva categoría…</option></optgroup></select>`)}
          ${isDiary(e.type) || e.type === 'meeting' || e.type === CUSTOM ? prop('calendar', 'Fecha', `<label class="prop-date"><span data-date-label>${esc(fmtLong(e.date))}</span><input type="date" value="${e.date}" data-date aria-label="Fecha" /></label>`) : ''}
          ${isDiary(e.type) ? prop('smile', 'Ánimo', `<div class="moods" role="radiogroup" aria-label="Estado de ánimo">${MOODS.map((m) => `<button role="radio" aria-checked="${e.mood === m.value}" aria-label="${m.label}" title="${m.label}" class="mood-opt ${e.mood === m.value ? 'on' : ''}" data-mood="${m.value}">${moodIcon(m.value)}</button>`).join('')}<span class="mood-name">${e.mood ? MOODS[e.mood - 1].label : ''}</span></div>`) : ''}
          ${e.type === 'note' ? prop('study', 'Materia', `<select class="prop-select" data-subject><option value="">Sin materia</option>${store.subjects().map((n) => `<option value="${n.id}" ${n.id === e.category ? 'selected' : ''}>${esc(n.name)}</option>`).join('')}<option value="__new">+ Nueva materia…</option></select>`) : ''}
          ${e.type === 'meeting' ? prop('users', 'Grupo', `<select class="prop-select" data-subject data-kind="meeting"><option value="">Sin grupo</option>${store.meetingGroups().map((n) => `<option value="${n.id}" ${n.id === e.category ? 'selected' : ''}>${esc(n.name)}</option>`).join('')}<option value="__new">+ Nuevo grupo…</option></select>`) : ''}
          ${e.type === 'clip' ? prop('user', 'Autor', `<input class="prop-input" data-src="author" value="${esc(e.source.author)}" placeholder="Vacío" />`) : ''}
          ${e.type === 'clip' ? prop('book', 'Obra', `<input class="prop-input" data-src="work" value="${esc(e.source.work)}" placeholder="Libro, artículo, vídeo…" />`) : ''}
          ${e.type === 'clip' ? prop('globe', 'Fuente', `<input class="prop-input" data-src="url" value="${esc(e.source.url)}" placeholder="https://" inputmode="url" />`) : ''}
          ${e.type === 'link' ? prop('link', 'URL', `<div class="prop-url"><input class="prop-input" data-url value="${esc(e.url)}" placeholder="https://" inputmode="url" /><a class="icon-btn icon-btn-sm" data-open-url href="${esc(normalizeUrl(e.url)) || '#'}" target="_blank" rel="noopener noreferrer" aria-label="Abrir enlace" ${normalizeUrl(e.url) ? '' : 'hidden'}>${icon('external')}</a></div>`) : ''}
          ${e.type === 'link' ? prop('check', 'Estado', `<button class="toggle ${e.read ? 'on' : ''}" data-read role="switch" aria-checked="${e.read}"><span class="toggle-knob"></span><span class="toggle-text">${e.read ? 'Leído' : 'Por leer'}</span></button>`) : ''}
          ${prop('tag', 'Etiquetas', `<div class="chips-input" data-tags><input placeholder="Añadir…" list="tagSuggestions" aria-label="Añadir etiqueta" /><datalist id="tagSuggestions">${allTags().map((t) => `<option value="${esc(t)}">`).join('')}</datalist></div>`)}
        </div>

        ${e.type === 'meeting' ? `<h3 class="items-head">${icon('check-square')}Compromisos y seguimiento</h3>` : ''}
        ${e.type === 'list' || e.type === 'meeting' ? `<ul class="list-editor" data-items></ul><button class="add-item" data-add-item>${icon('plus')}${e.type === 'meeting' ? 'Añadir compromiso' : 'Añadir elemento'}</button>` : ''}

        <div class="toolbar" role="toolbar" aria-label="Formato">
          <button data-cmd="bold" title="Negrita (Ctrl+B)">${icon('bold')}</button>
          <button data-cmd="italic" title="Cursiva (Ctrl+I)">${icon('italic')}</button>
          <button data-cmd="underline" title="Subrayado (Ctrl+U)">${icon('underline')}</button>
          <span class="tb-sep"></span>
          <button data-cmd="h2" title="Encabezado">${icon('heading')}</button>
          <button data-cmd="quote" title="Cita">${icon('quote')}</button>
          <button data-cmd="ul" title="Lista">${icon('list')}</button>
          <button data-cmd="ol" title="Lista numerada">${icon('list-ordered')}</button>
          <button data-cmd="link" title="Enlace">${icon('link')}</button>
          <span class="tb-sep"></span>
          <button data-act="add-photo" title="Añadir imágenes">${icon('image')}</button>
          <button data-act="add-file" title="Adjuntar archivo">${icon('paperclip')}</button>
        </div>
        <div class="rte prose ${e.type === 'clip' ? 'prose-clip' : ''}" contenteditable="true" spellcheck="true" data-placeholder="${bodyPh}" aria-label="Contenido" aria-multiline="true">${e.html}</div>

        <div class="photos" data-photos></div>
        <div class="files" data-files></div>
      </div>

      <footer class="note-foot"></footer>
      </div>
      <input type="file" accept="image/*" multiple hidden data-photo-input />
      <input type="file" multiple hidden data-file-input />
    </div>`;

  current.root = view.querySelector('[data-note]');
  autosize(current.root.querySelector('.title-input'));
  renderItems();
  renderAttachments();
  renderTags();
  updateFooter();
  bind();
}

function prop(iconName, label, control) {
  return `<div class="prop" title="${label}"><span class="prop-label">${icon(iconName)}<span class="prop-name">${label}</span></span><div class="prop-value">${control}</div></div>`;
}

function allTags() {
  const set = new Set();
  store.getState().entries.forEach((x) => x.tags.forEach((t) => set.add(t)));
  return [...set].sort((a, b) => a.localeCompare(b));
}

function autosize(ta) {
  // Medir con height: auto encoge la página un instante; se conserva el desplazamiento para que no salte
  const view = ta.closest('.view');
  const top = view?.scrollTop;
  ta.style.height = 'auto';
  ta.style.height = ta.scrollHeight + 'px';
  if (view && view.scrollTop !== top) view.scrollTop = top;
}

function renderItems() {
  const ul = current.root.querySelector('[data-items]');
  if (!ul) return;
  if (!current.entry.items.length) current.entry.items.push({ id: uid(), text: '', done: false });
  ul.innerHTML = current.entry.items
    .map((i) => `
      <li class="${i.done ? 'done' : ''}" data-item="${i.id}">
        <button class="check" data-toggle role="checkbox" aria-checked="${i.done}" aria-label="Completado">${icon(i.done ? 'check-square' : 'square')}</button>
        <input class="item-input" value="${esc(i.text)}" placeholder="${current.entry.type === 'meeting' ? 'Compromiso o tarea (quién y qué)' : 'Elemento'}" aria-label="Elemento de la lista" />
        <button class="icon-btn icon-btn-xs item-del" data-del aria-label="Quitar">${icon('x')}</button>
      </li>`)
    .join('');
}

function renderAttachments() {
  const e = current.entry;
  const photos = e.attachments.filter((a) => a.type?.startsWith('image/'));
  const files = e.attachments.filter((a) => !a.type?.startsWith('image/'));
  current.root.querySelector('[data-photos]').innerHTML = photos
    .map((p) => `
      <figure class="photo">
        <img src="${p.data}" alt="${esc(p.name)}" data-zoom loading="lazy" />
        <button class="photo-remove" data-remove="${p.id}" aria-label="Quitar imagen">${icon('x')}</button>
      </figure>`)
    .join('');
  current.root.querySelector('[data-files]').innerHTML = files
    .map((f) => `
      <div class="file-row">
        ${icon('file')}
        <a class="file-name" href="${f.data}" download="${esc(f.name)}">${esc(f.name)}</a>
        <span class="muted small">${formatBytes(f.size)}</span>
        <button class="icon-btn icon-btn-xs" data-remove="${f.id}" aria-label="Quitar archivo">${icon('x')}</button>
      </div>`)
    .join('');
}

function renderTags() {
  const box = current.root.querySelector('[data-tags]');
  box.querySelectorAll('.chip').forEach((c) => c.remove());
  const input = box.querySelector('input');
  current.entry.tags.forEach((t) => {
    const chip = document.createElement('span');
    chip.className = 'chip';
    chip.innerHTML = `${esc(t)}<button data-untag="${esc(t)}" aria-label="Quitar ${esc(t)}">${icon('x')}</button>`;
    box.insertBefore(chip, input);
  });
}

function updateFooter() {
  const e = current.entry;
  const words = countWords(htmlToText(e.html) + ' ' + e.items.map((i) => i.text).join(' '));
  const size = store.docSize(store.entryToDoc(e));
  const pct = size / MAX_DOC_BYTES;
  const parts = [`${words.toLocaleString('es-ES')} ${words === 1 ? 'palabra' : 'palabras'}`];
  if (current.persisted) parts.push(`Creado el ${fmtShort(e.createdAt.slice(0, 10))} a las ${fmtTime(e.createdAt)}`);
  current.root.querySelector('.note-foot').innerHTML = `
    <span>${parts.join(' · ')}</span>
    ${pct > 0.4 ? `<span class="size-meter ${pct > 0.85 ? 'warn' : ''}" title="Espacio usado (máx. 1 MB por nota)"><span style="width:${Math.min(100, pct * 100)}%"></span></span><span>${formatBytes(size)} / 1 MB</span>` : ''}`;
}

// ---------- Eventos ----------

function bind() {
  const root = current.root;
  const rte = root.querySelector('.rte');
  const title = root.querySelector('.title-input');
  const e = () => current.entry;
  document.execCommand('defaultParagraphSeparator', false, 'p');

  root.querySelector('[data-act="back"]').addEventListener('click', () => current.onBack?.());

  const read = () => {
    // Se guarda antes de leer, y se lee lo último escrito aunque aún no se haya subido
    root.querySelector('.rte')?.blur();
    saveLater.flush();
    openReader(e());
  };
  root.querySelector('[data-act="read"]').addEventListener('click', read);

  root.querySelector('[data-act="fav"]')?.addEventListener('click', (ev) => {
    e().favorite = !e().favorite;
    ev.currentTarget.classList.toggle('on-fav', e().favorite);
    ev.currentTarget.setAttribute('aria-pressed', e().favorite);
    changed();
  });

  const makePrivate = () => {
    if (!store.getState().privateOpen) {
      toast('Primero abre tu Diario personal con su código', 'error');
      return;
    }
    current.entry = store.toPrivate(e());
    render(root.parentElement);
    changed();
    saveLater.flush();
    toast('Movida a tu Diario personal, cifrada', 'success');
  };
  const makePublic = async () => {
    const ok = await confirmDialog({
      title: 'Sacar del Diario personal',
      message: 'La entrada se guardará sin cifrar y volverá a verse en el resto de la app.',
      confirmText: 'Sacar',
    });
    if (!ok || !current) return;
    current.entry = store.toPublic(e());
    render(root.parentElement);
    changed();
    saveLater.flush();
    toast('Ya no está en tu Diario personal');
  };

  root.querySelector('[data-act="more"]').addEventListener('click', (ev) => {
    openMenu(ev.currentTarget, [
      // Lo privado nunca se muestra en Inicio
      e().type !== 'private' && {
        label: e().pinned ? 'Quitar de Inicio' : 'Fijar en Inicio',
        icon: 'pin',
        onSelect: () => {
          e().pinned = !e().pinned;
          changed();
          toast(e().pinned ? 'Fijado en Inicio' : 'Ya no está fijado');
        },
      },
      e().type === 'private'
        ? { label: 'Sacar del Diario personal', icon: 'book', onSelect: makePublic }
        : { label: 'Mover al Diario personal', icon: 'lock', onSelect: makePrivate },
      { label: 'Modo lectura', icon: 'book-open', onSelect: read },
      { label: 'Imprimir o guardar PDF', icon: 'printer', onSelect: () => printEntry(e()) },
      '-',
      { label: 'Eliminar', icon: 'trash', danger: true, onSelect: removeEntry },
    ].filter(Boolean));
  });

  title.addEventListener('input', () => {
    e().title = title.value.replace(/\n/g, ' ');
    autosize(title);
    changed();
  });
  title.addEventListener('keydown', (ev) => {
    if (ev.key === 'Enter') {
      ev.preventDefault();
      (root.querySelector('.item-input') || rte).focus();
    }
  });

  // Propiedades
  root.querySelector('[data-type]')?.addEventListener('change', async (ev) => {
    const select = ev.target;
    const currentValue = e().type === CUSTOM ? `custom:${e().category}` : e().type;
    let value = select.value;
    // Elegir «Entrada de diario» la pasa al Diario personal
    if (value === 'journal') {
      select.value = currentValue;
      return makePrivate();
    }
    if (value === '__new-space') {
      select.value = currentValue;
      const s = await spaceDialog();
      if (!s || !current) return;
      value = `custom:${s.id}`;
    }
    if (value.startsWith('custom:')) {
      e().type = CUSTOM;
      e().category = value.slice(7);
    } else {
      if (e().type === CUSTOM) e().category = '';
      e().type = value;
    }
    const view = root.parentElement;
    render(view);
    changed();
  });
  root.querySelector('[data-date]')?.addEventListener('change', (ev) => {
    if (!ev.target.value) return;
    e().date = ev.target.value;
    root.querySelector('[data-date-label]').textContent = fmtLong(ev.target.value);
    changed();
  });
  root.querySelector('.prop-date')?.addEventListener('click', (ev) => {
    const input = root.querySelector('[data-date]');
    if (ev.target !== input) input.showPicker?.();
  });
  root.querySelector('.moods')?.addEventListener('click', (ev) => {
    const b = ev.target.closest('[data-mood]');
    if (!b) return;
    const v = Number(b.dataset.mood);
    e().mood = e().mood === v ? 0 : v;
    root.querySelectorAll('.mood-opt').forEach((o) => {
      const on = Number(o.dataset.mood) === e().mood;
      o.classList.toggle('on', on);
      o.setAttribute('aria-checked', on);
    });
    root.querySelector('.mood-name').textContent = e().mood ? MOODS[e().mood - 1].label : '';
    changed();
  });
  root.querySelector('[data-subject]')?.addEventListener('change', async (ev) => {
    const select = ev.target;
    if (select.value === '__new') {
      const meeting = select.dataset.kind === 'meeting';
      const name = await promptDialog(
        meeting
          ? { title: 'Nuevo grupo de reuniones', label: 'Nombre', placeholder: 'Ej.: Presidencia de estaca, Consejo de barrio', confirmText: 'Crear' }
          : { title: 'Nueva materia', label: 'Nombre', placeholder: 'Ej.: Historia, Física, Inglés', confirmText: 'Crear' },
      );
      if (name) {
        const nb = store.saveNotebook({ name, kind: meeting ? 'meeting' : 'subject' });
        e().category = nb.id;
        select.insertBefore(new Option(name, nb.id), select.lastElementChild);
      }
      select.value = e().category;
    } else e().category = select.value;
    changed();
  });
  root.querySelectorAll('[data-src]').forEach((inp) =>
    inp.addEventListener('input', () => {
      e().source = { ...e().source, [inp.dataset.src]: inp.value };
      changed();
    }),
  );
  const urlInput = root.querySelector('[data-url]');
  urlInput?.addEventListener('input', () => {
    e().url = urlInput.value.trim();
    const a = root.querySelector('[data-open-url]');
    const href = normalizeUrl(e().url);
    a.hidden = !href;
    a.href = href || '#';
    changed();
  });
  urlInput?.addEventListener('blur', () => {
    const href = normalizeUrl(urlInput.value);
    if (href && href !== urlInput.value) {
      urlInput.value = href;
      e().url = href;
      changed();
    }
  });
  root.querySelector('[data-read]')?.addEventListener('click', (ev) => {
    e().read = !e().read;
    const b = ev.currentTarget;
    b.classList.toggle('on', e().read);
    b.setAttribute('aria-checked', e().read);
    b.querySelector('.toggle-text').textContent = e().read ? 'Leído' : 'Por leer';
    changed();
  });

  // Lista con casillas
  const items = root.querySelector('[data-items]');
  if (items) {
    const itemOf = (el) => e().items.find((i) => i.id === el.closest('[data-item]').dataset.item);
    const focusItem = (id) => {
      const inp = items.querySelector(`[data-item="${id}"] .item-input`);
      if (!inp) return;
      inp.focus();
      inp.setSelectionRange(inp.value.length, inp.value.length);
    };
    const addAfter = (afterId) => {
      const idx = afterId ? e().items.findIndex((i) => i.id === afterId) + 1 : e().items.length;
      const it = { id: uid(), text: '', done: false };
      e().items.splice(idx, 0, it);
      renderItems();
      focusItem(it.id);
    };
    items.addEventListener('input', (ev) => {
      if (!ev.target.matches('.item-input')) return;
      itemOf(ev.target).text = ev.target.value;
      changed();
    });
    items.addEventListener('keydown', (ev) => {
      if (!ev.target.matches('.item-input')) return;
      const it = itemOf(ev.target);
      if (ev.key === 'Enter') {
        ev.preventDefault();
        addAfter(it.id);
      } else if (ev.key === 'Backspace' && !ev.target.value && e().items.length > 1) {
        ev.preventDefault();
        const idx = e().items.indexOf(it);
        e().items.splice(idx, 1);
        renderItems();
        focusItem(e().items[Math.max(0, idx - 1)].id);
        changed();
      } else if (ev.key === 'ArrowDown' || ev.key === 'ArrowUp') {
        const next = e().items[e().items.indexOf(it) + (ev.key === 'ArrowDown' ? 1 : -1)];
        if (next) {
          ev.preventDefault();
          focusItem(next.id);
        }
      }
    });
    items.addEventListener('click', (ev) => {
      const li = ev.target.closest('[data-item]');
      if (!li) return;
      const it = itemOf(li);
      if (ev.target.closest('[data-toggle]')) {
        it.done = !it.done;
        li.classList.toggle('done', it.done);
        const b = li.querySelector('[data-toggle]');
        b.innerHTML = icon(it.done ? 'check-square' : 'square');
        b.setAttribute('aria-checked', it.done);
        changed();
      } else if (ev.target.closest('[data-del]')) {
        e().items = e().items.filter((x) => x !== it);
        renderItems();
        changed();
      }
    });
    root.querySelector('[data-add-item]').addEventListener('click', () => addAfter(null));
  }

  // Texto enriquecido
  const syncEmpty = () => rte.classList.toggle('empty', !rte.textContent.trim() && !rte.querySelector('li,hr'));
  syncEmpty();
  rte.addEventListener('input', (ev) => {
    markdownShortcuts(ev, rte);
    if (ev.inputType === 'insertText' && ev.data?.endsWith('[')) linkNoteAtCaret(rte);
    // Mientras el teclado del móvil compone una palabra no se toca el texto; se hace al terminarla
    if (!ev.isComposing) refreshRefsAtCaret(rte);
    e().html = sanitizeHtml(rte.innerHTML);
    syncEmpty();
    changed();
  });
  rte.addEventListener('compositionend', () => {
    refreshRefsAtCaret(rte);
    e().html = sanitizeHtml(rte.innerHTML);
    changed();
  });
  rte.addEventListener('paste', (ev) => {
    ev.preventDefault();
    const html = ev.clipboardData.getData('text/html');
    const text = ev.clipboardData.getData('text/plain');
    // Pegar un enlace con texto seleccionado convierte ese texto en enlace (p. ej. «Himno 85» + enlace copiado)
    const url = asSingleUrl(text);
    const sel = window.getSelection();
    if (url && sel.rangeCount && !sel.isCollapsed && sel.toString().trim() && !sel.toString().includes('\n')) {
      document.execCommand('createLink', false, url);
      toast('Enlace añadido', 'success');
      return;
    }
    const box = document.createElement('div');
    box.innerHTML = html ? sanitizeHtml(html) : esc(text).replace(/\n/g, '<br>');
    linkifyUrls(box);
    linkifyRefs(box);
    document.execCommand('insertHTML', false, box.innerHTML);
  });
  rte.addEventListener('click', (ev) => {
    const a = ev.target.closest('a[href]');
    if (!a) return;
    const noteId = noteIdOf(a);
    if (noteId) {
      ev.preventDefault();
      const go = () => (location.hash = `#/n/${noteId}`);
      if (ev.ctrlKey || ev.metaKey) return go();
      if (!window.getSelection().isCollapsed) return;
      const target = store.getEntry(noteId);
      return openMenu(a, [
        target
          ? { label: `Abrir «${headingOf(target)}»`, icon: 'file', onSelect: go }
          : { label: 'La nota ya no existe', icon: 'file', onSelect: () => {} },
        {
          label: 'Quitar enlace',
          icon: 'trash',
          onSelect: () => {
            a.replaceWith(...a.childNodes);
            rte.dispatchEvent(new Event('input'));
          },
        },
      ]);
    }
    const library = isLibraryUrl(a.href);
    const open = () => {
      if (library) return openLibrary(a.href);
      markLeaving();
      window.open(a.href, '_blank', 'noopener');
    };
    // Ctrl+clic abre directamente; un toque normal deja el cursor para editar y ofrece abrirlo
    if (ev.ctrlKey || ev.metaKey) return open();
    if (!window.getSelection().isCollapsed) return;
    const label = library ? `Abrir ${a.textContent.trim()} en la Biblioteca` : `Abrir ${urlLabel(a.href).split(' › ')[0]}`;
    openMenu(a, [
      { label, icon: 'external', onSelect: open },
      {
        label: 'Editar enlace',
        icon: 'pen',
        onSelect: async () => {
          await editLink(a, rte);
          rte.dispatchEvent(new Event('input'));
        },
      },
    ]);
  });

  const toolbar = root.querySelector('.toolbar');
  toolbar.addEventListener('mousedown', (ev) => {
    if (ev.target.closest('[data-cmd]')) ev.preventDefault();
  });
  toolbar.addEventListener('click', async (ev) => {
    const b = ev.target.closest('[data-cmd]');
    if (!b) return;
    rte.focus();
    await runCommand(b.dataset.cmd, rte);
    rte.dispatchEvent(new Event('input'));
    updateToolbar();
  });

  // Adjuntos
  // Marca que se abre la cámara o el selector de archivos, para no bloquear la app mientras tanto
  const pick = (sel) => {
    document.body.dataset.picking = String(Date.now());
    root.querySelector(sel).click();
  };
  root.querySelector('[data-act="add-photo"]').addEventListener('click', () => pick('[data-photo-input]'));
  root.querySelector('[data-act="add-file"]').addEventListener('click', () => pick('[data-file-input]'));
  root.querySelector('[data-photo-input]').addEventListener('change', (ev) => addFiles(ev.target, true));
  root.querySelector('[data-file-input]').addEventListener('change', (ev) => addFiles(ev.target, false));
  root.querySelector('.note-body').addEventListener('click', (ev) => {
    const rm = ev.target.closest('[data-remove]');
    if (rm) {
      e().attachments = e().attachments.filter((a) => a.id !== rm.dataset.remove);
      renderAttachments();
      changed();
      return;
    }
    const img = ev.target.closest('img[data-zoom]');
    if (img) openModal({ title: img.alt || 'Imagen', size: 'lg', render: (body) => (body.innerHTML = `<img class="lightbox-img" src="${img.src}" alt="" />`) });
  });

  // Etiquetas
  const tagBox = root.querySelector('[data-tags]');
  const tagInput = tagBox.querySelector('input');
  const addTag = () => {
    const v = tagInput.value.replace(/[#,]/g, '').trim().toLowerCase();
    tagInput.value = '';
    if (!v || e().tags.includes(v)) return;
    e().tags = [...e().tags, v];
    renderTags();
    changed();
  };
  tagInput.addEventListener('keydown', (ev) => {
    if (ev.key === 'Enter' || ev.key === ',') {
      ev.preventDefault();
      addTag();
    } else if (ev.key === 'Backspace' && !tagInput.value && e().tags.length) {
      e().tags = e().tags.slice(0, -1);
      renderTags();
      changed();
    }
  });
  tagInput.addEventListener('change', () => {
    if (allTags().includes(tagInput.value.trim().toLowerCase())) addTag();
  });
  tagInput.addEventListener('blur', addTag);
  tagBox.addEventListener('click', (ev) => {
    const b = ev.target.closest('[data-untag]');
    if (b) {
      e().tags = e().tags.filter((t) => t !== b.dataset.untag);
      renderTags();
      changed();
    } else tagInput.focus();
  });

  root.addEventListener('keydown', (ev) => {
    if ((ev.ctrlKey || ev.metaKey) && ev.key.toLowerCase() === 's') {
      ev.preventDefault();
      saveLater.flush();
      toast('Guardado', 'success');
    }
  });
}

async function runCommand(cmd, rte) {
  const block = (tag) => {
    const cur = (document.queryCommandValue('formatBlock') || '').toLowerCase();
    document.execCommand('formatBlock', false, cur === tag ? 'p' : tag);
  };
  switch (cmd) {
    case 'bold':
    case 'italic':
    case 'underline':
      document.execCommand(cmd);
      break;
    case 'h2':
      block('h2');
      break;
    case 'quote':
      block('blockquote');
      break;
    case 'ul':
      document.execCommand('insertUnorderedList');
      break;
    case 'ol':
      document.execCommand('insertOrderedList');
      break;
    case 'link': {
      const sel = window.getSelection();
      const range = sel.rangeCount && rte.contains(sel.anchorNode) ? sel.getRangeAt(0).cloneRange() : null;
      const existing = range && (range.startContainer.nodeType === 1 ? range.startContainer : range.startContainer.parentElement)?.closest('a[href]');
      if (existing && rte.contains(existing)) return editLink(existing, rte);
      const text = range ? range.toString().trim() : '';
      const res = await linkDialog({ text: asSingleUrl(text) ? '' : text, href: asSingleUrl(text) || '' });
      if (!res) return;
      rte.focus();
      if (range) {
        sel.removeAllRanges();
        sel.addRange(range);
      }
      const html = `<a href="${esc(res.href)}">${esc(res.text)}</a>`;
      document.execCommand('insertHTML', false, range && !range.collapsed ? html : `${html}&nbsp;`);
      break;
    }
  }
}

/**
 * Diálogo para vincular: escrituras, himnos, discursos, citas de líderes o cualquier página.
 * Resuelve con { text, href }, con { remove: true } (al editar) o con nada si se cancela.
 */
function linkDialog({ text = '', href = '', editing = false } = {}) {
  return openModal({
    title: editing ? 'Editar enlace' : 'Vincular',
    size: 'sm',
    render(body, close) {
      body.innerHTML = `
        <form class="form link-form">
          <label class="field"><span>Texto que se verá</span>
            <input class="input" name="text" value="${esc(text)}" placeholder="Ej.: Himno 85, «Qué firmes cimientos»" autocomplete="off" ${text ? '' : 'autofocus'} />
          </label>
          <label class="field"><span>Enlace o referencia</span>
            <input class="input" name="href" value="${esc(href)}" placeholder="Alma 32:21, https://… o un tema" autocomplete="off" inputmode="url" ${text ? 'autofocus' : ''} />
          </label>
          <p class="link-hint" data-hint></p>
          <div class="link-help">
            ${icon('library')}
            <p>Para un <b>discurso de la Conferencia</b> o la <b>cita de un líder</b>: búscalo en la Biblioteca del Evangelio, toca <b>Compartir → Copiar enlace</b> y pégalo arriba. Los himnos se vinculan solos: «Himno 85». Para vincular <b>otra nota</b>, escribe <b>[[</b> en el texto.</p>
            <button type="button" class="btn btn-ghost btn-sm" data-search>${icon('search')}Buscar en la Biblioteca</button>
          </div>
          <div class="modal-actions">
            ${editing ? `<button type="button" class="btn btn-ghost link-remove" data-remove>${icon('trash')}Quitar enlace</button><span class="grow"></span>` : ''}
            <button type="button" class="btn btn-ghost" data-no>Cancelar</button>
            <button class="btn btn-primary">${editing ? 'Guardar' : 'Vincular'}</button>
          </div>
        </form>`;
      const form = body.querySelector('form');
      const hint = body.querySelector('[data-hint]');
      const update = () => {
        const t = resolveLinkTarget(form.href.value);
        hint.className = 'link-hint' + (t ? ` is-${t.kind}` : '');
        hint.innerHTML = !t
          ? ''
          : t.kind === 'ref'
            ? `${icon('scroll')}<span>Escritura: <b>${esc(t.label)}</b></span>`
            : t.kind === 'hymn'
              ? `${icon('music')}<span><b>${esc(t.label)}</b></span>`
            : t.kind === 'search'
              ? `${icon('search')}<span>Se vinculará a la búsqueda de <b>«${esc(t.label)}»</b> en la Biblioteca</span>`
              : isLibraryUrl(t.url)
                ? `${icon('library')}<span>Biblioteca del Evangelio: <b>${esc(t.label || '')}</b></span>`
                : `${icon('globe')}<span>Página web${t.label ? `: <b>${esc(t.label)}</b>` : ''}</span>`;
      };
      form.href.addEventListener('input', update);
      update();
      body.querySelector('[data-no]').onclick = () => close(null);
      body.querySelector('[data-remove]')?.addEventListener('click', () => close({ remove: true }));
      body.querySelector('[data-search]').onclick = () => {
        const q = (form.href.value.trim() && !asSingleUrl(form.href.value) ? form.href.value : form.text.value).trim();
        markLeaving();
        window.open(q ? librarySearchUrl(q) : 'https://www.churchofjesuschrist.org/study?lang=spa', '_blank', 'noopener');
      };
      form.onsubmit = (ev) => {
        ev.preventDefault();
        const t = resolveLinkTarget(form.href.value);
        if (!t) return form.href.focus();
        close({ href: t.url, text: form.text.value.trim() || t.label || form.href.value.trim() });
      };
    },
  });
}

// ---------- Enlaces entre notas ----------

const noteIdOf = (a) => /^#\/n\/([\w-]+)$/.exec(a.getAttribute('href') || '')?.[1] || null;

/** Al escribir «[[» se abre la lista de notas; la elegida reemplaza los corchetes por un enlace con su título. */
async function linkNoteAtCaret(rte) {
  const sel = window.getSelection();
  if (!sel.rangeCount || !sel.isCollapsed) return;
  const node = sel.anchorNode;
  const offset = sel.anchorOffset;
  if (node?.nodeType !== Node.TEXT_NODE || offset < 2 || node.textContent.slice(offset - 2, offset) !== '[[') return;
  if (node.parentElement.closest('a')) return;
  const range = document.createRange();
  range.setStart(node, offset - 2);
  range.setEnd(node, offset);
  const picked = await pickNote();
  if (!rte.isConnected) return;
  rte.focus();
  const intact = range.startContainer.isConnected && range.toString() === '[[';
  if (!picked || !intact) {
    if (intact) {
      range.collapse(false);
      sel.removeAllRanges();
      sel.addRange(range);
    }
    return;
  }
  sel.removeAllRanges();
  sel.addRange(range);
  document.execCommand('insertHTML', false, `<a href="#/n/${esc(picked.id)}">${esc(headingOf(picked))}</a>&nbsp;`);
}

/** Lista de notas (sin las privadas) para elegir una; se filtra al escribir. */
function pickNote() {
  const self = current?.entry?.id;
  const all = store
    .getState()
    .entries.filter((e) => e.id !== self)
    .sort((a, b) => (b.updatedAt || '').localeCompare(a.updatedAt || ''));
  return openModal({
    title: 'Vincular una nota',
    size: 'sm',
    render(body, close) {
      body.innerHTML = `
        <div class="note-pick">
          <input class="input" data-q placeholder="Busca por título o etiqueta" autocomplete="off" autofocus />
          <ul class="note-pick-list" role="listbox"></ul>
        </div>`;
      const q = body.querySelector('[data-q]');
      const list = body.querySelector('ul');
      let shown = [];
      let active = 0;
      const paint = () => {
        list.innerHTML = shown.length
          ? shown
              .map((e, i) => {
                const info = entryInfo(e);
                const day = e.date || (e.createdAt || '').slice(0, 10);
                return `<li><button type="button" class="note-pick-item ${i === active ? 'on' : ''}" data-i="${i}" role="option">
                  <span class="type-ic" ${tint(info.color)}>${icon(info.icon)}</span>
                  <span class="note-pick-text"><b class="truncate">${esc(headingOf(e))}</b><small>${esc(info.short)}${day ? ` · ${esc(fmtShort(day))}` : ''}</small></span>
                </button></li>`;
              })
              .join('')
          : '<li class="note-pick-empty">No hay notas que coincidan.</li>';
        list.querySelector('.on')?.scrollIntoView({ block: 'nearest' });
      };
      const filter = () => {
        const words = fold(q.value).split(/\s+/).filter(Boolean);
        shown = all
          .filter((e) => {
            const hay = fold(`${headingOf(e)} ${(e.tags || []).join(' ')}`);
            return words.every((w) => hay.includes(w));
          })
          .slice(0, 50);
        active = 0;
        paint();
      };
      q.addEventListener('input', filter);
      q.addEventListener('keydown', (ev) => {
        if (ev.key === 'ArrowDown' || ev.key === 'ArrowUp') {
          ev.preventDefault();
          active = Math.max(0, Math.min(shown.length - 1, active + (ev.key === 'ArrowDown' ? 1 : -1)));
          paint();
        } else if (ev.key === 'Enter') {
          ev.preventDefault();
          if (shown[active]) close(shown[active]);
        }
      });
      list.addEventListener('click', (ev) => {
        const b = ev.target.closest('[data-i]');
        if (b) close(shown[+b.dataset.i]);
      });
      filter();
    },
  });
}

async function editLink(a, rte) {
  if (noteIdOf(a)) return;
  const res = await linkDialog({ text: a.textContent, href: a.getAttribute('href'), editing: true });
  if (!res || !rte.isConnected) return;
  if (res.remove) a.replaceWith(...a.childNodes);
  else {
    a.setAttribute('href', res.href);
    if (res.text !== a.textContent) a.textContent = res.text;
  }
}

function updateToolbar() {
  if (!current?.root) return;
  const rte = current.root.querySelector('.rte');
  const sel = window.getSelection();
  if (!rte || !sel.rangeCount || !rte.contains(sel.anchorNode)) return;
  const block = (document.queryCommandValue('formatBlock') || '').toLowerCase();
  const state = {
    bold: document.queryCommandState('bold'),
    italic: document.queryCommandState('italic'),
    underline: document.queryCommandState('underline'),
    ul: document.queryCommandState('insertUnorderedList'),
    ol: document.queryCommandState('insertOrderedList'),
    h2: block === 'h2',
    quote: block === 'blockquote',
  };
  current.root.querySelectorAll('.toolbar [data-cmd]').forEach((b) => b.classList.toggle('on', !!state[b.dataset.cmd]));
}

/** Atajos tipo Markdown al inicio de un párrafo: "- ", "1. ", "# ", "> ". */
function markdownShortcuts(ev, rte) {
  if (ev.inputType !== 'insertText' || ev.data !== ' ') return;
  const sel = window.getSelection();
  if (!sel.rangeCount) return;
  let node = sel.anchorNode;
  while (node && node.parentNode !== rte) node = node.parentNode;
  if (!node) return;
  const text = node.textContent.replace(/ /g, ' ');
  const rules = [
    [/^[-*•] $/, () => document.execCommand('insertUnorderedList')],
    [/^1[.)] $/, () => document.execCommand('insertOrderedList')],
    [/^#{1,3} $/, () => document.execCommand('formatBlock', false, 'h2')],
    [/^> $/, () => document.execCommand('formatBlock', false, 'blockquote')],
  ];
  for (const [re, apply] of rules) {
    if (re.test(text)) {
      node.textContent = '';
      if (node.nodeType === Node.ELEMENT_NODE) node.appendChild(document.createElement('br'));
      const range = document.createRange();
      range.setStart(node, 0);
      range.collapse(true);
      sel.removeAllRanges();
      sel.addRange(range);
      apply();
      return;
    }
  }
}

async function addFiles(input, asPhotos) {
  const files = [...input.files];
  input.value = '';
  for (const file of files) {
    try {
      let data;
      let type = file.type || 'application/octet-stream';
      if (asPhotos || type.startsWith('image/')) {
        data = await compressImage(file);
        type = 'image/jpeg';
      } else {
        data = await fileToDataUrl(file);
      }
      const att = { id: uid(), name: file.name, size: dataUrlBytes(data), type, data, uploadedAt: new Date().toISOString() };
      const next = { ...current.entry, attachments: [...current.entry.attachments, att] };
      if (store.docSize(store.entryToDoc(next)) > MAX_DOC_BYTES) {
        toast(`"${file.name}" no cabe: cada nota admite hasta 1 MB en total`, 'error');
        continue;
      }
      current.entry.attachments = next.attachments;
    } catch {
      toast(`No se pudo añadir "${file.name}"`, 'error');
    }
  }
  renderAttachments();
  changed();
}

async function removeEntry() {
  const ok = await confirmDialog({ title: 'Eliminar', message: 'Se borrará en todos tus dispositivos. Esta acción no se puede deshacer.', confirmText: 'Eliminar', danger: true });
  if (!ok || !current) return;
  const { entry, persisted, onBack } = current;
  saveLater.cancel();
  drafts.delete(entry.id);
  current = null;
  if (persisted) {
    await store.deleteEntry(entry.id);
    toast('Eliminado');
  }
  onBack?.();
}

// ---------- Impresión ----------

export function printEntry(entry) {
  const subject = entry.type === 'note' && store.getNotebook(entry.category);
  const photos = entry.attachments.filter((a) => a.type?.startsWith('image/'));
  const meta = [TYPE_INFO[entry.type].label, isDiary(entry.type) ? fmtLong(entry.date) : fmtShort(entry.createdAt.slice(0, 10)), subject?.name].filter(Boolean);
  const src = [entry.source.author, entry.source.work].filter(Boolean).join(', ');
  let el = document.getElementById('printRoot');
  if (!el) {
    el = document.createElement('div');
    el.id = 'printRoot';
    document.body.appendChild(el);
  }
  el.innerHTML = `
    <article class="print-entry">
      <p class="print-meta">${meta.map(esc).join(' · ')}</p>
      ${entry.title ? `<h1>${esc(entry.title)}</h1>` : ''}
      ${entry.type === 'link' && entry.url ? `<p><a href="${esc(entry.url)}">${esc(entry.url)}</a></p>` : ''}
      ${entry.items.length ? `<ul class="print-items">${entry.items.map((i) => `<li>${i.done ? '☑' : '☐'} ${esc(i.text)}</li>`).join('')}</ul>` : ''}
      <div class="prose">${entry.html}</div>
      ${src ? `<p class="print-meta">— ${esc(src)}</p>` : ''}
      ${photos.map((p) => `<img src="${p.data}" alt="" />`).join('')}
      ${entry.tags.length ? `<p class="print-meta">${entry.tags.map((t) => '#' + esc(t)).join('  ')}</p>` : ''}
    </article>`;
  document.body.classList.add('printing');
  const done = () => {
    document.body.classList.remove('printing');
    el.innerHTML = '';
    window.removeEventListener('afterprint', done);
  };
  window.addEventListener('afterprint', done);
  document.body.dataset.picking = String(Date.now()); // la vista de impresión también oculta la página
  setTimeout(() => window.print(), 50);
}
