// Arranque, navegación por rutas (#/…) y barra lateral.

import * as store from './store.js';
import { showLock, isUnlocked, hasSession, lockSession, markActive, getAutolock, getHideLock } from './lock.js';
import { createDraft, renderNote, leaveNote, isEditing } from './editor.js';
import { closeReader } from './reader.js';
import { ensureSignedIn } from './auth.js';
import { VIEWS, setLayout } from './views.js';
import { TYPE_INFO, SPACES, PUBLIC_TYPES, normalizeUrl } from './types.js';
import { openSettings, newSubject, editSubjectMenu, applyTheme, getThemePref, setThemePref } from './settings.js';
import { toast, bindTooltips, openMenu } from './ui.js';
import { openGospelSearch, updateGospelHint, bindExternalLinks } from './gospel.js';
import { submitPrivate, migrateJournal } from './private.js';
import { newMeetingGroup, meetingGroupMenu } from './meetings.js';
import { openMoreSheet, openCreateSheet, isNarrow } from './mobile.js';
import { spaceDialog, spaceMenu, tint } from './spaces.js';
import { hydrateIcons, icon, esc, dateKey, debounce } from './util.js';

const $ = (id) => document.getElementById(id);

const ctx = {
  limit: 60,
  calMonth: firstOfMonth(new Date()),
  calDay: dateKey(),
  homeMonth: firstOfMonth(new Date()), // calendario de Inicio
  homeDay: null, // día elegido en el calendario de Inicio; null = todas las notas
  homeTag: null, // etiqueta elegida en Inicio; null = todas
};
let route = parseRoute();
let booted = false;
let inAppNavigations = 0;

function firstOfMonth(d) {
  return new Date(d.getFullYear(), d.getMonth(), 1, 12);
}

// ---------- Rutas ----------

function parseRoute() {
  const raw = location.hash.replace(/^#\/?/, '');
  const [path, query = ''] = raw.split('?');
  const parts = path.split('/').filter(Boolean);
  const name = parts[0] || 'home';
  return { name: name === 'n' || VIEWS[name] ? name : 'home', parts, params: new URLSearchParams(query) };
}

function go(hash) {
  if (location.hash === hash) render(true);
  else location.hash = hash;
}

function onRouteChange() {
  const prev = route;
  route = parseRoute();
  inAppNavigations++;
  if (route.name !== 'private') pendingDiary = null;
  closeReader({ fromHistory: true });
  if (prev.name === 'n' && !(route.name === 'n' && route.parts[1] === prev.parts[1])) leaveNote();
  if (prev.name !== route.name || prev.parts[1] !== route.parts[1]) ctx.limit = 60;
  closeSidebar();
  render(true);
}

function goBack() {
  if (inAppNavigations > 1) history.back();
  else go('#/');
}

// ---------- Render ----------

function render(resetScroll = false) {
  const view = $('view');
  const scroll = view.scrollTop;
  // Si se estaba escribiendo en el buscador, se conserva el foco y el cursor al repintar
  const searchCaret = document.activeElement?.id === 'searchInput' ? document.activeElement.selectionStart : null;

  if (route.name === 'n') {
    const id = route.parts[1];
    if (store.isPrivateId(id) && !store.getState().privateOpen) {
      history.replaceState(null, '', '#/private');
      route = parseRoute();
      return render(resetScroll);
    }
    const ok = renderNote(view, id, { onBack: goBack });
    if (!ok) {
      view.innerHTML = store.getState().ready
        ? `<div class="page"><div class="empty"><div class="empty-ic">${icon('file')}</div><h3>No se encontró</h3><p>Puede que se haya eliminado.</p><a class="btn btn-ghost btn-sm" href="#/">Volver a Inicio</a></div></div>`
        : '<div class="page"><div class="rows"><div class="skeleton"></div><div class="skeleton"></div></div></div>';
    }
  } else {
    VIEWS[route.name](view, route, ctx);
  }

  view.scrollTop = resetScroll ? 0 : scroll;
  const search = $('searchInput');
  if (search && searchCaret !== null) {
    search.focus({ preventScroll: true });
    search.setSelectionRange(searchCaret, searchCaret);
  } else if (search && resetScroll && !route.params.get('q')) {
    search.focus({ preventScroll: true });
  }
  renderSidebar();
}

/** Al recibir datos nuevos: no se repinta la nota abierta para no interrumpir la escritura. */
function onData() {
  if (pendingDiary && store.getState().privateOpen) {
    const fields = pendingDiary;
    pendingDiary = null;
    return newOf('private', fields);
  }
  if (route.name === 'n' && isEditing(route.parts[1])) renderSidebar();
  else render();
}

function renderSidebar() {
  const { entries, status } = store.getState();
  const notebooks = store.subjects();
  const count = (type) => entries.filter((e) => e.type === type).length;
  const open = route.name === 'n' && store.getEntry(route.parts[1]);
  const activeSpace = open
    ? open.type === 'custom' ? `c:${open.category}` : TYPE_INFO[open.type]?.space
    : route.name === 'c' ? `c:${route.parts[1]}` : route.name;

  const navItem = (key, href, label, iconName, n, cls = '', style = '') =>
    `<a class="nav-item ${activeSpace === key ? 'active' : ''} ${cls}" ${style} href="${href}" ${activeSpace === key ? 'aria-current="page"' : ''}>${icon(iconName)}<span class="truncate">${label}</span>${n ? `<span class="count">${n}</span>` : ''}</a>`;

  $('spaceNav').innerHTML = [
    navItem('home', '#/', 'Inicio', 'home'),
    ...Object.entries(SPACES)
      // El diario sin cifrar solo se muestra mientras queden entradas por pasar al Diario personal
      .filter(([k]) => k !== 'home' && (k !== 'journal' || count('journal')))
      .map(([k, s]) => navItem(k, `#/${k}`, s.label, s.icon, k === 'private' ? store.getState().privateEntries.length : count(s.type), `t-${s.type}`)),
    // Categorías propias
    ...store.customSpaces().map((s) => navItem(`c:${s.id}`, `#/c/${s.id}`, esc(s.name), s.icon || 'folder', entries.filter((e) => e.type === 'custom' && e.category === s.id).length, 't-custom', tint(s.color))),
    `<button class="nav-item nav-add" data-action="new-space">${icon('plus')}<span class="truncate">Nueva categoría</span></button>`,
    navItem('favorites', '#/favorites', 'Favoritos', 'star', entries.filter((e) => e.favorite).length),
    navItem('gospel', '#/gospel', 'Evangelio', 'library', 0, 't-gospel'),
  ].join('');

  const subjectActive = route.name === 'study' ? route.parts[1] : '';
  $('subjectList').innerHTML = notebooks.length
    ? notebooks
        .map((n) => {
          const c = entries.filter((e) => e.type === 'note' && e.category === n.id).length;
          return `<a class="nav-item sub ${subjectActive === n.id ? 'active' : ''}" href="#/study/${n.id}"><i class="dot" style="background:${n.color}"></i><span class="truncate">${esc(n.name)}</span>${c ? `<span class="count">${c}</span>` : ''}</a>`;
        })
        .join('')
    : '<p class="side-empty">Crea materias para ordenar tus apuntes.</p>';

  const tagCounts = new Map();
  entries.forEach((e) => e.tags.forEach((t) => tagCounts.set(t, (tagCounts.get(t) || 0) + 1)));
  const tags = [...tagCounts].sort((a, b) => b[1] - a[1]).slice(0, 18);
  const activeTag = route.name === 'tag' ? decodeURIComponent(route.parts[1] || '') : '';
  $('tagSection').hidden = !tags.length;
  $('tagList').innerHTML = tags
    .map(([t]) => `<a class="tag-pill ${activeTag === t ? 'active' : ''}" href="#/tag/${encodeURIComponent(t)}">#${esc(t)}</a>`)
    .join('');

  // «Más» se marca cuando estás en un espacio que no tiene pestaña propia
  const tabSpace = ['home', 'search', 'gospel'].includes(activeSpace) ? activeSpace : 'more';
  document.querySelectorAll('.tabbar [data-space]').forEach((a) => a.classList.toggle('active', a.dataset.space === tabSpace));

  const titles = { favorites: 'Favoritos', tag: 'Etiqueta', search: 'Buscar', gospel: 'Evangelio' };
  $('mobileTitle').textContent = route.name === 'n' ? '' : route.name === 'c' ? store.getNotebook(route.parts[1])?.name || '' : SPACES[route.name]?.label || titles[route.name] || '';

  const labels = { connecting: 'Conectando…', synced: 'Sincronizado', saving: 'Sincronizando…', offline: 'Sin conexión', error: 'Error de sincronización' };
  const sync = $('syncStatus');
  sync.dataset.state = status;
  sync.title = status === 'offline' ? 'Los cambios se guardan y se subirán al recuperar la conexión' : '';
  sync.querySelector('.sync-text').textContent = labels[status] || '';
}

/** Elige un día en el calendario de Inicio (o ninguno) y lleva la vista a sus notas. */
function selectHomeDay(day) {
  ctx.homeDay = day;
  if (day) {
    const date = new Date(day + 'T12:00');
    if (date.getMonth() !== ctx.homeMonth.getMonth() || date.getFullYear() !== ctx.homeMonth.getFullYear()) ctx.homeMonth = firstOfMonth(date);
  }
  render();
  const sec = $('daySection') || document.querySelector('.home-sec');
  sec?.classList.add('swap');
  // En el móvil el calendario queda abajo: se sube hasta la lista para ver el resultado
  if (sec && isNarrow()) {
    const top = sec.getBoundingClientRect().top - $('view').getBoundingClientRect().top + $('view').scrollTop - 12;
    $('view').scrollTo({ top, behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
  }
}

// ---------- Crear ----------

function newSpace() {
  return spaceDialog().then((s) => s && go(`#/c/${s.id}`));
}

let pendingDiary = null; // entrada de diario pedida con el Diario personal cerrado

function newOf(type, fields = {}) {
  if (type === '__new-space') return newSpace();
  // «custom:<id>»: nota de una categoría propia
  if (type.startsWith('custom:')) {
    fields = { ...fields, category: type.slice(7) };
    type = 'custom';
  }
  // Las entradas de diario siempre van al Diario personal, cifradas
  if (type === 'journal' || type === 'private') {
    if (!store.getState().privateOpen) {
      pendingDiary = fields;
      go('#/private');
      return;
    }
    type = 'private';
  }
  const id = createDraft(type, fields);
  go(`#/n/${id}`);
}

function openNewMenu(anchor) {
  if (isNarrow()) return openCreateSheet((t) => newOf(t));
  openMenu(
    anchor,
    [
      ...PUBLIC_TYPES.map(([t, info]) => ({ label: info.newLabel, icon: info.icon, onSelect: () => newOf(t) })),
      ...store.customSpaces().map((s) => ({ label: s.name, icon: s.icon || 'folder', onSelect: () => newOf(`custom:${s.id}`) })),
      '-',
      { label: 'Nueva categoría…', icon: 'plus', onSelect: newSpace },
    ],
  );
}

/** Captura rápida: texto → idea; URL → enlace. */
function capture(form) {
  const ta = form.querySelector('textarea');
  const text = ta.value.trim();
  if (!text) return;
  const url = normalizeUrl(text);
  if (route.name === 'links' && !url) {
    toast('Eso no parece un enlace', 'error');
    return;
  }
  const entry = url
    ? store.newEntry('link', { url })
    : store.newEntry('idea', { html: text.split(/\n+/).map((l) => `<p>${esc(l)}</p>`).join('') });
  try {
    store.saveEntry(entry);
    ta.value = '';
    autosizeCapture(ta);
    toast(url ? 'Enlace guardado' : 'Idea guardada', 'success');
  } catch (err) {
    toast(err.message, 'error');
  }
}

function autosizeCapture(ta) {
  ta.style.height = 'auto';
  ta.style.height = Math.min(ta.scrollHeight, 240) + 'px';
}

function toggleItem(spec) {
  const [id, itemId] = spec.split(':');
  const e = store.getEntry(id);
  if (!e) return;
  store.patchEntry(id, { items: e.items.map((i) => (i.id === itemId ? { ...i, done: !i.done } : i)) });
}

// ---------- Eventos ----------

function bindEvents() {
  window.addEventListener('hashchange', onRouteChange);

  document.addEventListener('click', (e) => {
    const t = e.target.closest('button, a, [data-open], [data-day]');
    if (!t || t.closest('#modalRoot, .menu, #lock, [data-note]')) {
      if (t?.closest('[data-note]') && t.matches('a[href^="#/"]')) closeSidebar();
      return;
    }
    if (t.matches('a[href^="#/"]')) return closeSidebar();

    const d = t.dataset;
    if ('privateMigrate' in d) return migrateJournal();
    if (d.check) return toggleItem(d.check);
    if (d.layout) {
      setLayout(d.layout);
      return render();
    }
    if (d.new) return newOf(d.new, { ...(d.category ? { category: d.category } : {}), ...(d.date ? { date: d.date } : {}) });
    if (d.open) return go(`#/n/${d.open}`);
    if (d.goday) {
      ctx.calDay = d.goday;
      ctx.calMonth = firstOfMonth(new Date(d.goday + 'T12:00'));
      return go('#/journal?modo=calendario');
    }
    if (d.htag !== undefined) {
      ctx.homeTag = ctx.homeTag === d.htag ? null : d.htag;
      return selectHomeDay(ctx.homeDay);
    }
    if (d.hday) return selectHomeDay(ctx.homeDay === d.hday ? null : d.hday); // tocar de nuevo el día lo quita
    if (d.hstep) return selectHomeDay(d.hstep);
    if ('hclear' in d) return selectHomeDay(null);
    if (d.hcal) {
      const m = ctx.homeMonth;
      if (d.hcal === 'prev') ctx.homeMonth = new Date(m.getFullYear(), m.getMonth() - 1, 1, 12);
      if (d.hcal === 'next') ctx.homeMonth = new Date(m.getFullYear(), m.getMonth() + 1, 1, 12);
      if (d.hcal === 'today') return selectHomeDay(dateKey());
      return render();
    }
    if (d.day) {
      ctx.calDay = d.day;
      const day = new Date(d.day + 'T12:00');
      if (day.getMonth() !== ctx.calMonth.getMonth()) ctx.calMonth = firstOfMonth(day);
      return render();
    }
    if (d.cal) {
      const m = ctx.calMonth;
      if (d.cal === 'prev') ctx.calMonth = new Date(m.getFullYear(), m.getMonth() - 1, 1, 12);
      if (d.cal === 'next') ctx.calMonth = new Date(m.getFullYear(), m.getMonth() + 1, 1, 12);
      if (d.cal === 'today') {
        ctx.calMonth = firstOfMonth(new Date());
        ctx.calDay = dateKey();
      }
      return render();
    }
    if ('more' in d) {
      ctx.limit += 60;
      return render();
    }
    if (d.subjectMenu) return editSubjectMenu(t, d.subjectMenu, () => go('#/study'));
    if (d.groupMenu) return meetingGroupMenu(t, d.groupMenu, () => go('#/meetings'));
    if (d.spaceMenu) return spaceMenu(t, d.spaceMenu, () => go('#/'));

    switch (d.action) {
      case 'new':
        return openNewMenu(t);
      case 'new-space':
        return newSpace();
      case 'new-meeting-group':
        return newMeetingGroup().then((nb) => nb && go(`#/meetings/${nb.id}`));
      case 'new-subject':
        return newSubject().then((nb) => nb && go(`#/study/${nb.id}`));
      case 'more':
        return openMoreSheet((action) => {
          if (action === 'settings') openSettings();
          else if (action === 'lock') lockNow();
          else if (action === 'new-space') newSpace();
          else if (action === 'toggle-theme') setThemePref(document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark');
        });
      case 'open-sidebar':
        return document.body.classList.add('sidebar-open');
      case 'close-sidebar':
        return closeSidebar();
      case 'settings':
        closeSidebar();
        return openSettings();
      case 'toggle-theme':
        return setThemePref(document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark');
      case 'lock':
        return lockNow();
      case 'lock-private':
        return lockPrivateNow();
    }
  });

  const view = $('view');
  view.addEventListener('keydown', (e) => {
    const card = e.target.closest('[data-open]');
    if (card && e.target === card && (e.key === 'Enter' || e.key === ' ')) {
      e.preventDefault();
      go(`#/n/${card.dataset.open}`);
    }
    if (e.target.matches('[data-capture] textarea') && e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      capture(e.target.form);
    }
  });
  view.addEventListener('submit', (e) => {
    if (e.target.matches('[data-capture]')) {
      e.preventDefault();
      capture(e.target);
    }
    if (e.target.matches('[data-gospel-search]')) {
      e.preventDefault();
      openGospelSearch(e.target);
    }
    if (e.target.matches('[data-private-form]')) {
      e.preventDefault();
      submitPrivate(e.target);
    }
  });
  view.addEventListener('input', (e) => {
    if (e.target.matches('[data-capture] textarea')) autosizeCapture(e.target);
    if (e.target.id === 'searchInput') updateSearch(e.target.value);
    if (e.target.matches('[data-gospel-search] input')) updateGospelHint(e.target);
  });

  document.addEventListener('keydown', (e) => {
    if ($('app').hidden || document.querySelector('.modal-wrap')) return;
    const mod = e.ctrlKey || e.metaKey;
    if (mod && e.key.toLowerCase() === 'k') {
      e.preventDefault();
      if (route.name !== 'search') go('#/search');
      requestAnimationFrame(() => $('searchInput')?.focus());
    } else if (e.key === 'Escape' && document.body.classList.contains('sidebar-open')) {
      closeSidebar();
    } else if (e.key === 'Escape' && route.name === 'n' && !document.querySelector('.menu')) {
      goBack();
    } else if (!mod && !e.altKey && e.key === 'n' && !isTyping(e.target) && route.name !== 'n') {
      e.preventDefault();
      openNewMenu(document.querySelector('.side-link[data-action="new"]').offsetParent ? document.querySelector('.side-link[data-action="new"]') : document.querySelector('.tab-new'));
    }
  });

  matchMedia('(prefers-color-scheme: dark)').addEventListener('change', () => {
    if (getThemePref() === 'system') applyTheme();
  });

  bindTooltips(document.body);
  bindExternalLinks();

  store.onWriteErrorHandler((err) => {
    console.error(err);
    toast('No se pudo guardar en la nube. Revisa tu conexión.', 'error');
  });
}

const updateSearch = debounce((q) => {
  const type = route.params.get('tipo');
  const hash = `#/search${q ? `?q=${encodeURIComponent(q)}${type ? '&tipo=' + type : ''}` : ''}`;
  history.replaceState(null, '', hash);
  route = parseRoute();
  const input = $('searchInput');
  const pos = input?.selectionStart;
  render();
  const again = $('searchInput');
  if (again) {
    again.focus();
    again.setSelectionRange(pos, pos);
  }
}, 180);

function isTyping(el) {
  return el.closest('input, textarea, select, [contenteditable="true"]');
}

function closeSidebar() {
  document.body.classList.remove('sidebar-open');
}

// ---------- Bloqueo ----------

/** Cierra la sección Privado; si había una entrada privada abierta, se guarda antes y se vuelve a la sección. */
function lockPrivateNow() {
  if (route.name === 'n' && store.getEntry(route.parts[1])?.type === 'private') {
    leaveNote();
    history.replaceState(null, '', '#/private');
    route = parseRoute();
  }
  store.lockPrivate();
  render(true);
}

async function lockNow() {
  closeReader({ fromHistory: true });
  leaveNote();
  store.lockPrivate();
  closeSidebar();
  lockSession();
  $('app').hidden = true;
  $('view').innerHTML = '';
  await showLock();
  showApp();
}

function watchActivity() {
  const ping = debounce(markActive, 1000);
  ['pointerdown', 'keydown', 'scroll'].forEach((ev) => document.addEventListener(ev, ping, { passive: true, capture: true }));
  const check = () => {
    // Solo mientras la app está a la vista; el tiempo fuera lo decide el aviso de visibilidad
    if (document.visibilityState !== 'visible') return;
    if (!$('app').hidden && getAutolock() && !isUnlocked()) lockNow();
  };
  // Al salir de la app (bloquear el teléfono, cambiar de app o de pestaña) se bloquea según el ajuste.
  // Se exceptúan la cámara y el selector de archivos, que también ocultan la página en el móvil.
  let hiddenAt = 0;
  document.addEventListener('visibilitychange', () => {
    const appOpen = !$('app').hidden;
    // Salida a propósito (abrir la Biblioteca o un enlace, la cámara, archivos) hace menos de una hora
    const leftOnPurpose = Date.now() - Number(document.body.dataset.picking || 0) < 60 * 60000;
    if (document.visibilityState === 'hidden') {
      if (isEditing()) leaveNoteSoftly();
      hiddenAt = Date.now();
      if (appOpen && !leftOnPurpose && getHideLock() === 0) lockNow();
      return;
    }
    delete document.body.dataset.picking;
    // Al volver de leer en la Biblioteca la sesión sigue abierta: ese rato no cuenta como inactividad
    if (leftOnPurpose) return markActive();
    const wait = getHideLock();
    // «No bloquear»: el rato fuera (otra pestaña, navegador minimizado) tampoco cuenta como inactividad
    if (wait < 0 && appOpen && hasSession()) return markActive();
    if (appOpen && wait > 0 && hiddenAt && Date.now() - hiddenAt >= wait * 60000) return lockNow();
    check();
  });
  // En el ordenador el selector de archivos no oculta la página: la marca se quita al volver el foco
  window.addEventListener('focus', () => setTimeout(() => delete document.body.dataset.picking, 1000));
  setInterval(check, 30000);
}

/** Al ocultar la app (cambiar de pestaña, bloquear el móvil) guarda lo pendiente sin cerrar la nota. */
function leaveNoteSoftly() {
  window.dispatchEvent(new Event('bitacora:flush'));
}

function showApp() {
  $('app').hidden = false;
  markActive();
  if (!booted) {
    booted = true;
    store.start();
    store.subscribe(onData);
  }
  render(true);
}

// ---------- Inicio ----------

async function boot() {
  hydrateIcons();
  applyTheme();
  bindEvents();
  watchActivity();

  // Primero la cuenta de Google (una vez por dispositivo); sin ella Firestore no deja leer nada
  await ensureSignedIn();

  // Si el sistema descartó la pestaña mientras estaba en segundo plano (pasa en el móvil), al volver
  // se recarga: con «No bloquear» la sesión sigue abierta en lugar de pedir el PIN otra vez
  const unlocked = isUnlocked() || (document.wasDiscarded && getHideLock() < 0 && hasSession());
  delete document.documentElement.dataset.boot;
  if (unlocked) {
    $('lock').hidden = true;
    showApp();
  } else {
    await showLock();
    showApp();
  }
}

boot();
