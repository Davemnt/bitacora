// Modo lectura: la nota a pantalla completa, sin distracciones, para leerla en voz alta (un discurso, una clase).
// Los enlaces se abren fuera y, al volver, la lectura sigue en el mismo punto con el enlace señalado.

import { isLibraryUrl, openLibrary, markLeaving, urlLabel } from './gospel.js';
import { markActive } from './lock.js';
import { getNotebook } from './store.js';
import { entryInfo } from './spaces.js';
import { icon, esc, sanitizeHtml } from './util.js';

const SIZES = [17, 19, 21, 24, 28, 32];
const SIZE_KEY = 'bitacora_readerSize';
const THEME_KEY = 'bitacora_readerTheme';
const STATE_KEY = 'bitacora_reader'; // { id, y }: para seguir leyendo si el navegador recarga la página
const THEMES = [
  ['auto', 'Tema de la app'],
  ['sepia', 'Sepia'],
  ['night', 'Noche'],
];

let open = null; // { el, scroller, id, cleanup }

const reduced = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

function readNum(key, def) {
  try {
    const v = localStorage.getItem(key);
    return v === null ? def : Number(v);
  } catch {
    return def;
  }
}
function save(key, value) {
  try {
    localStorage.setItem(key, String(value));
  } catch {}
}
function getTheme() {
  try {
    return localStorage.getItem(THEME_KEY) || 'auto';
  } catch {
    return 'auto';
  }
}

export const isReading = () => !!open;

/** Dónde está la nota: su categoría propia, materia o grupo; si no, su espacio («Ideas», «Reuniones»…). */
function placeOf(entry) {
  if (entry.type !== 'private' && entry.category) {
    const nb = getNotebook(entry.category);
    if (nb?.name) return nb.name;
  }
  return entryInfo(entry).spaceLabel;
}

/** «Domingo 30 de noviembre» (con el año solo si no es el actual). */
function dayLabel(entry) {
  const key = entry.date || entry.createdAt?.slice(0, 10);
  if (!key) return '';
  const d = new Date(`${key}T12:00`);
  if (Number.isNaN(d.getTime())) return '';
  const opts = { weekday: 'long', day: 'numeric', month: 'long' };
  if (d.getFullYear() !== new Date().getFullYear()) opts.year = 'numeric';
  const s = d.toLocaleDateString('es', opts).replace(',', '');
  return s.charAt(0).toUpperCase() + s.slice(1);
}

/** Si la página se recargó mientras se leía esta nota, vuelve a abrir la lectura donde iba. */
export function resumeReader(entry) {
  if (open || !entry) return;
  let saved = null;
  try {
    saved = JSON.parse(sessionStorage.getItem(STATE_KEY));
  } catch {}
  if (saved?.id === entry.id) openReader(entry, { y: saved.y, instant: true });
}

export function openReader(entry, { y = 0, instant = false } = {}) {
  if (open) return;
  let sizeIdx = Math.min(SIZES.length - 1, Math.max(0, readNum(SIZE_KEY, 2)));
  let theme = getTheme();
  const meta = [placeOf(entry), dayLabel(entry)].filter(Boolean).join(' · ');
  const items = entry.items?.filter((i) => i.text.trim()) || [];

  const el = document.createElement('div');
  el.className = 'reader';
  el.setAttribute('role', 'dialog');
  el.setAttribute('aria-modal', 'true');
  el.setAttribute('aria-label', 'Modo lectura');
  el.dataset.readerTheme = theme;
  el.innerHTML = `
    <div class="reader-progress" aria-hidden="true"><span></span></div>
    <header class="reader-bar">
      <button class="reader-btn reader-exit" data-r="close" aria-label="Salir del modo lectura">${icon('x')}<span>Salir</span></button>
      <span class="reader-bar-title">${esc(entry.title || '')}</span>
      <div class="reader-tools">
        <button class="reader-btn" data-r="smaller" aria-label="Letra más pequeña"><span class="reader-a reader-a-sm">A</span></button>
        <button class="reader-btn" data-r="bigger" aria-label="Letra más grande"><span class="reader-a reader-a-lg">A</span></button>
        <button class="reader-btn" data-r="theme" aria-label="Cambiar fondo">${icon('sun')}</button>
      </div>
    </header>
    <div class="reader-scroll" tabindex="-1">
      <article class="reader-page">
        ${meta ? `<p class="reader-kicker">${esc(meta)}</p>` : ''}
        ${entry.title ? `<h1 class="reader-title">${esc(entry.title)}</h1>` : ''}
        ${items.length ? `<ul class="reader-items">${items.map((i) => `<li class="${i.done ? 'done' : ''}">${esc(i.text)}</li>`).join('')}</ul>` : ''}
        <div class="prose reader-prose">${sanitizeHtml(entry.html)}</div>
        <p class="reader-end" aria-hidden="true">✦</p>
      </article>
    </div>
    <p class="reader-toast" role="status" aria-live="polite"></p>`;
  document.body.appendChild(el);
  document.documentElement.classList.add('reading');
  // Las direcciones pegadas tal cual se leen con un nombre: «Conferencia General, octubre de 2014»
  el.querySelectorAll('.reader-prose a[href^="http"]').forEach((a) => {
    const t = a.textContent.trim();
    if (/^https?:\/\//i.test(t) && !/\s/.test(t)) a.textContent = urlLabel(a.href);
  });

  const scroller = el.querySelector('.reader-scroll');
  const bar = el.querySelector('.reader-bar');
  const progress = el.querySelector('.reader-progress span');
  const note = el.querySelector('.reader-toast');

  const applySize = () => {
    el.style.setProperty('--reader-size', `${SIZES[sizeIdx]}px`);
    el.querySelector('[data-r="smaller"]').disabled = sizeIdx === 0;
    el.querySelector('[data-r="bigger"]').disabled = sizeIdx === SIZES.length - 1;
  };
  applySize();

  let toastTimer = 0;
  const say = (text) => {
    note.textContent = text;
    note.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => note.classList.remove('show'), 1600);
  };

  // Cambiar el tamaño de letra sin perder el párrafo que se está leyendo
  const resize = (delta) => {
    const next = Math.min(SIZES.length - 1, Math.max(0, sizeIdx + delta));
    if (next === sizeIdx) return;
    const ratio = scroller.scrollTop / Math.max(1, scroller.scrollHeight - scroller.clientHeight);
    sizeIdx = next;
    save(SIZE_KEY, sizeIdx);
    applySize();
    quietUntil = Date.now() + 400; // el salto por el cambio de letra no esconde la barra
    scroller.scrollTop = ratio * (scroller.scrollHeight - scroller.clientHeight);
    say(`Letra ${sizeIdx + 1} de ${SIZES.length}`);
  };

  // ---------- Barra que se aparta mientras se lee ----------
  let lastY = 0;
  let hidden = false;
  let quietUntil = 0;
  const pageTitle = el.querySelector('.reader-title');
  const showBar = (show) => {
    if (hidden === !show) return;
    hidden = !show;
    bar.classList.toggle('away', hidden);
  };
  let saveTimer = 0;
  const onScroll = () => {
    const y = scroller.scrollTop;
    const max = Math.max(1, scroller.scrollHeight - scroller.clientHeight);
    progress.style.transform = `scaleX(${Math.min(1, y / max)})`;
    // El título pequeño de la barra aparece solo cuando el grande ya no se ve
    bar.classList.toggle('titled', !pageTitle || y > pageTitle.offsetTop + pageTitle.offsetHeight - 40);
    if (Date.now() < quietUntil) {
      lastY = y;
    } else if (y < 40) showBar(true);
    else if (y > lastY + 6) showBar(false);
    else if (y < lastY - 24) showBar(true);
    lastY = y;
    clearTimeout(saveTimer);
    saveTimer = setTimeout(remember, 300);
  };
  const remember = () => {
    try {
      sessionStorage.setItem(STATE_KEY, JSON.stringify({ id: entry.id, y: scroller.scrollTop }));
    } catch {}
  };
  scroller.addEventListener('scroll', onScroll, { passive: true });

  // ---------- Enlaces ----------
  let awayLink = null; // el enlace que se abrió; se señala al volver
  el.addEventListener('click', (ev) => {
    const btn = ev.target.closest('[data-r]');
    if (btn) {
      const r = btn.dataset.r;
      if (r === 'close') closeReader();
      else if (r === 'smaller') resize(-1);
      else if (r === 'bigger') resize(1);
      else if (r === 'theme') {
        const i = (THEMES.findIndex(([t]) => t === theme) + 1) % THEMES.length;
        theme = THEMES[i][0];
        el.dataset.readerTheme = theme;
        try {
          localStorage.setItem(THEME_KEY, theme);
        } catch {}
        say(THEMES[i][1]);
      }
      return;
    }
    const a = ev.target.closest('a[href]');
    if (a && el.contains(a)) {
      ev.preventDefault();
      const note = a.getAttribute('href');
      if (note.startsWith('#/n/')) {
        // Otra nota: se cierra la lectura y se va a ella (Atrás vuelve a esta)
        closeReader({ fromHistory: true });
        location.hash = note;
        return;
      }
      remember();
      el.querySelectorAll('.reader-here').forEach((x) => x.classList.remove('reader-here'));
      awayLink = a;
      a.classList.add('reader-visited');
      if (isLibraryUrl(a.href)) openLibrary(a.href);
      else {
        markLeaving();
        window.open(a.href, '_blank', 'noopener');
      }
      return;
    }
    // Un toque en el texto muestra u oculta la barra
    if (!window.getSelection().toString() && ev.target.closest('.reader-scroll')) showBar(hidden);
  });

  // Al volver de un enlace: se señala dónde ibas, sin mover la página
  const onReturn = () => {
    if (document.visibilityState !== 'visible') return;
    keepAwake();
    if (!awayLink) return;
    const a = awayLink;
    awayLink = null;
    showBar(true);
    a.classList.remove('reader-here');
    void a.offsetWidth;
    a.classList.add('reader-here');
    say('Sigues donde ibas');
    // Si quedó tapado por la barra o fuera de la pantalla, se acerca al centro
    const r = a.getBoundingClientRect();
    if (r.top < bar.offsetHeight + 12 || r.bottom > window.innerHeight - 24) {
      scroller.scrollBy({ top: r.top - window.innerHeight / 3, behavior: reduced() ? 'auto' : 'smooth' });
    }
  };
  document.addEventListener('visibilitychange', onReturn);
  window.addEventListener('focus', onReturn);

  // ---------- Teclado ----------
  const onKey = (ev) => {
    if (document.querySelector('.modal-wrap')) return;
    if (ev.key === 'Escape') {
      ev.preventDefault();
      closeReader();
    } else if ((ev.key === '+' || ev.key === '=') && !ev.ctrlKey && !ev.metaKey) resize(1);
    else if (ev.key === '-' && !ev.ctrlKey && !ev.metaKey) resize(-1);
  };
  document.addEventListener('keydown', onKey, true);

  // ---------- Pantalla encendida y sesión abierta mientras se lee ----------
  let wake = null;
  const keepAwake = async () => {
    try {
      if (!wake && 'wakeLock' in navigator && document.visibilityState === 'visible') {
        wake = await navigator.wakeLock.request('screen');
        wake.addEventListener('release', () => (wake = null));
      }
    } catch {}
  };
  keepAwake();
  markActive();
  const alive = setInterval(markActive, 20000);

  // El botón «Atrás» del móvil sale de la lectura y deja la nota abierta
  if (history.state?.reader !== entry.id) history.pushState({ reader: entry.id }, '', location.href);
  const onPop = () => open && closeReader({ fromHistory: true });
  window.addEventListener('popstate', onPop);

  const cleanup = () => {
    scroller.removeEventListener('scroll', onScroll);
    document.removeEventListener('visibilitychange', onReturn);
    window.removeEventListener('focus', onReturn);
    document.removeEventListener('keydown', onKey, true);
    window.removeEventListener('popstate', onPop);
    clearInterval(alive);
    clearTimeout(saveTimer);
    wake?.release().catch(() => {});
    wake = null;
  };

  open = { el, id: entry.id, cleanup };

  // Entrada: la página aparece y sube suavemente; con una recarga, directamente
  if (instant || reduced()) el.classList.add('show', 'instant');
  requestAnimationFrame(() => {
    if (y) scroller.scrollTop = y;
    onScroll();
    el.classList.add('show');
    scroller.focus({ preventScroll: true });
    if (instant && y) say('Sigues donde ibas');
  });
}

export function closeReader({ fromHistory = false } = {}) {
  if (!open) return;
  const { el, cleanup } = open;
  open = null;
  cleanup();
  try {
    sessionStorage.removeItem(STATE_KEY);
  } catch {}
  if (!fromHistory && history.state?.reader) history.back();
  document.documentElement.classList.remove('reading');
  el.classList.remove('instant');
  el.classList.remove('show');
  el.classList.add('leaving');
  setTimeout(() => el.remove(), reduced() ? 0 : 260);
}
