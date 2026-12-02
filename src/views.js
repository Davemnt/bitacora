// Vistas de los espacios: Inicio, Diario, Estudio, Ideas, Recortes, Listas, Enlaces y listados.

import * as store from './store.js';
import { TYPE_INFO, SPACES, PUBLIC_TYPES, domainOf } from './types.js';
import {
  icon, moodIcon, moodLabel, MOODS, esc, fold, highlight, excerpt, dateKey, parseKey, addDays,
  fmtLong, fmtMonthYear, fmtWeekdayShort, fmtShort, relativeDays, capitalize,
} from './util.js';
import { renderGospel, gospelLinks } from './gospel.js';
import { renderPrivate } from './private.js';
import { renderMeetings, openItems, followUp } from './meetings.js';
import { parseReference } from './gospel.js';
import { CUSTOM, entryInfo, tint } from './spaces.js';

const PAGE_SIZE = 60;

// ---------- Utilidades ----------

export function matches(e, query) {
  const q = fold(query).trim();
  if (!q) return true;
  return [e.title, e.content, e.tags.join(' '), e.source.author, e.source.work, e.url].some((f) => fold(f).includes(q));
}

export function computeStreak(entries) {
  const days = new Set(entries.filter((e) => e.type === 'journal' || e.type === 'private').map((e) => e.date));
  const today = dateKey();
  let cursor = days.has(today) ? today : addDays(today, -1);
  let n = 0;
  while (days.has(cursor)) {
    n++;
    cursor = addDays(cursor, -1);
  }
  return n;
}

function fmtWhen(iso) {
  const d = new Date(iso);
  const diff = (Date.now() - d) / 60000;
  if (diff < 1) return 'ahora';
  if (diff < 60) return `hace ${Math.round(diff)} min`;
  const key = dateKey(d);
  const rel = relativeDays(key);
  if (rel === 'Hoy') return d.toLocaleTimeString('es-ES', { hour: '2-digit', minute: '2-digit' });
  if (rel) return rel.toLowerCase();
  const sameYear = d.getFullYear() === new Date().getFullYear();
  return d.toLocaleDateString('es-ES', sameYear ? { day: 'numeric', month: 'short' } : { day: 'numeric', month: 'short', year: 'numeric' });
}

function typeIcon(type) {
  return `<span class="type-ic t-${type}" title="${TYPE_INFO[type].label}">${icon(TYPE_INFO[type].icon)}</span>`;
}

/** Icono de una entrada; las de categorías propias llevan el icono y color de su categoría. */
function typeIconOf(e) {
  if (e.type !== CUSTOM) return typeIcon(e.type);
  const i = entryInfo(e);
  return `<span class="type-ic" ${tint(i.color)} title="${esc(i.label)}">${icon(i.icon)}</span>`;
}

export function headingOf(e) {
  if (e.title) return e.title;
  if (e.type === 'link') return domainOf(e.url) || 'Enlace sin título';
  if (e.type === 'journal' || e.type === 'private') return fmtLong(e.date);
  if (e.type === 'meeting' && !e.content.trim()) return store.getNotebook(e.category)?.name || 'Reunión';
  const first = (e.content || '').split('\n').find((l) => l.trim()) || '';
  return first.length > 90 ? first.slice(0, 90).trimEnd() + '…' : first || 'Sin título';
}

function subjectChip(e) {
  const s = (e.type === 'note' || e.type === 'meeting') && store.getNotebook(e.category);
  return s ? `<span class="chip-sm"><i class="dot" style="background:${s.color}"></i>${esc(s.name)}</span>` : '';
}

function tagsInline(e, max = 3) {
  return e.tags.slice(0, max).map((t) => `<span class="tag-sm">#${esc(t)}</span>`).join('');
}

function empty(iconName, title, text, action) {
  return `
    <div class="empty">
      <div class="empty-ic">${icon(iconName)}</div>
      <h3>${esc(title)}</h3>
      <p>${esc(text)}</p>
      ${action ? `<button class="btn btn-primary btn-sm" ${action.attrs}>${icon('plus')}${esc(action.label)}</button>` : ''}
    </div>`;
}

function pageHead({ title, iconName, type, blurb, actions = '' }) {
  return `
    <header class="page-head">
      <div class="page-head-main">
        ${iconName ? `<span class="page-ic ${type ? 't-' + type : ''}">${icon(iconName)}</span>` : ''}
        <div>
          <h1 class="page-title">${esc(title)}</h1>
          ${blurb ? `<p class="page-blurb">${blurb}</p>` : ''}
        </div>
      </div>
      ${actions ? `<div class="page-actions">${actions}</div>` : ''}
    </header>`;
}

// ---------- Elementos de lista ----------

/** Fila compacta, para listados mixtos y espacios tipo documento. */
export function row(e, query = '') {
  const diary = e.type === 'journal' || e.type === 'private';
  const dated = diary || e.type === 'meeting';
  const pending = e.type === 'meeting' ? e.items.filter((i) => !i.done && i.text.trim()).length : 0;
  const lead =
    dated
      ? `<span class="row-date"><b>${parseKey(e.date).getDate()}</b><small>${esc(fmtWeekdayShort(e.date))}</small></span>`
      : typeIconOf(e);
  let sub = '';
  if (e.type === 'link') sub = esc(e.title ? domainOf(e.url) : e.url.replace(/^https?:\/\/(www\.)?/, ''));
  else if (e.type === 'clip' && (e.source.author || e.source.work)) sub = '— ' + esc([e.source.author, e.source.work].filter(Boolean).join(', '));
  else if (e.type === 'list' && e.items.length) sub = `${e.items.filter((i) => i.done).length}/${e.items.length} completadas`;
  else {
    // Sin título, la primera línea hace de título y el resto de resumen
    let rest = e.content || '';
    if (!e.title && !diary) rest = rest.replace(/^\s*[^\n]*\n?/, '');
    sub = rest.trim() ? highlight(excerpt(rest, query, 160), query) : '';
  }
  const thumb = e.attachments.find((a) => a.type?.startsWith('image/'));

  return `
    <article class="row" data-open="${e.id}" tabindex="0">
      ${lead}
      <div class="row-main">
        <div class="row-title">
          ${e.type === 'link' && e.read ? `<span class="read-mark" title="Leído">${icon('check')}</span>` : ''}
          <span class="truncate">${highlight(headingOf(e), query)}</span>
          ${e.pinned ? `<span class="mini-ic" title="Fijado">${icon('pin')}</span>` : ''}
          ${e.favorite ? `<span class="mini-ic fav" title="Favorito">${icon('star')}</span>` : ''}
        </div>
        ${sub ? `<div class="row-sub">${sub}</div>` : ''}
      </div>
      <div class="row-meta">
        ${diary && e.mood ? `<span class="mood-sm" title="${moodLabel(e.mood)}">${moodIcon(e.mood)}</span>` : ''}
        ${subjectChip(e)}
        ${tagsInline(e, 2)}
        ${pending ? `<span class="chip-sm chip-pending">${pending} ${pending === 1 ? 'pendiente' : 'pendientes'}</span>` : ''}
        <span class="row-when">${dated ? '' : fmtWhen(e.updatedAt)}</span>
      </div>
      ${thumb ? `<img class="row-thumb" src="${thumb.data}" alt="" loading="lazy" />` : ''}
    </article>`;
}

/** Tarjeta para vistas en cuadrícula (ideas, recortes, listas, fijados). */
export function card(e, query = '') {
  const foot = `
    <footer class="card-foot">
      ${tagsInline(e, 3)}
      <span class="grow"></span>
      ${e.favorite ? `<span class="mini-ic fav">${icon('star')}</span>` : ''}
      <span class="row-when">${fmtWhen(e.updatedAt)}</span>
    </footer>`;
  const photo = e.attachments.find((a) => a.type?.startsWith('image/'));
  const img = photo ? `<img class="card-img" src="${photo.data}" alt="" loading="lazy" />` : '';

  if (e.type === 'clip') {
    const src = [e.source.author, e.source.work].filter(Boolean).join(', ');
    return `
      <article class="card-item card-clip" data-open="${e.id}" tabindex="0">
        ${img}
        ${e.title ? `<h3 class="card-title">${highlight(e.title, query)}</h3>` : ''}
        <blockquote class="clip-text">${highlight(excerpt(e.content, query, 420), query)}</blockquote>
        ${src || e.source.url ? `<p class="clip-src">${src ? '— ' + esc(src) : ''}${e.source.url ? `<span class="muted">${src ? ' · ' : ''}${esc(domainOf(e.source.url))}</span>` : ''}</p>` : ''}
        ${foot}
      </article>`;
  }

  if (e.type === 'list') {
    const items = e.items.slice(0, 8);
    const done = e.items.filter((i) => i.done).length;
    return `
      <article class="card-item card-list" data-open="${e.id}" tabindex="0">
        <h3 class="card-title">${highlight(e.title || 'Lista sin título', query)}</h3>
        <ul class="check-list">
          ${items
            .map((i) => `
              <li class="${i.done ? 'done' : ''}">
                <button class="check" data-check="${e.id}:${i.id}" role="checkbox" aria-checked="${i.done}" aria-label="${esc(i.text)}">${icon(i.done ? 'check-square' : 'square')}</button>
                <span>${highlight(i.text, query)}</span>
              </li>`)
            .join('')}
        </ul>
        ${e.items.length > items.length ? `<p class="muted small">y ${e.items.length - items.length} más…</p>` : ''}
        ${e.items.length ? `<div class="progress" title="${done} de ${e.items.length}"><span style="width:${(done / e.items.length) * 100}%"></span></div>` : ''}
        ${foot}
      </article>`;
  }

  if (e.type === 'link') {
    return `
      <article class="card-item card-link" data-open="${e.id}" tabindex="0">
        <div class="link-head">${typeIcon('link')}<span class="muted truncate">${esc(domainOf(e.url))}</span></div>
        <h3 class="card-title">${highlight(e.title || e.url, query)}</h3>
        ${e.content ? `<p class="card-text">${highlight(excerpt(e.content, query, 200), query)}</p>` : ''}
        ${foot}
      </article>`;
  }

  // idea, nota, diario
  return `
    <article class="card-item card-${e.type}" data-open="${e.id}" tabindex="0">
      ${img}
      ${e.type !== 'idea' ? `<div class="link-head">${typeIconOf(e)}<span class="muted">${esc(entryInfo(e).short)}</span></div>` : ''}
      ${e.title ? `<h3 class="card-title">${highlight(e.title, query)}</h3>` : ''}
      ${e.content ? `<p class="card-text ${e.type === 'idea' && !e.title ? 'card-text-lg' : ''}">${highlight(excerpt(e.content, query, e.type === 'idea' ? 360 : 200), query)}</p>` : ''}
      ${foot}
    </article>`;
}

// ---------- Vista de cajas (tarjetas una al lado de la otra) ----------

const LAYOUT_KEY = 'bitacora_layout';

export function getLayout() {
  try {
    return localStorage.getItem(LAYOUT_KEY) === 'list' ? 'list' : 'cards';
  } catch {
    return 'cards';
  }
}

export function setLayout(value) {
  try {
    localStorage.setItem(LAYOUT_KEY, value);
  } catch {}
}

function layoutToggle() {
  const l = getLayout();
  return `
    <div class="seg-control seg-icons" role="radiogroup" aria-label="Vista">
      <button class="${l === 'cards' ? 'on' : ''}" data-layout="cards" role="radio" aria-checked="${l === 'cards'}" title="Tarjetas">${icon('grid')}</button>
      <button class="${l === 'list' ? 'on' : ''}" data-layout="list" role="radio" aria-checked="${l === 'list'}" title="Lista">${icon('list')}</button>
    </div>`;
}

/** Caja de tamaño uniforme para la cuadrícula. */
export function box(e, query = '') {
  const photo = e.attachments.find((a) => a.type?.startsWith('image/'));
  const kind = e.type === 'journal' ? esc(fmtShort(e.date)) : e.type === 'link' ? esc(domainOf(e.url) || 'Enlace') : esc(entryInfo(e).short);
  let title = e.title;
  let text = e.content || '';
  if (!title) {
    if (e.type === 'journal') title = capitalize(parseKey(e.date).toLocaleDateString('es-ES', { weekday: 'long' }));
    else if (e.type !== 'clip') {
      title = headingOf(e);
      if (e.type !== 'link') text = text.replace(/^\s*[^\n]*\n?/, '');
    }
  }

  let body = '';
  if (e.type === 'list') {
    const done = e.items.filter((i) => i.done).length;
    body = `
      <ul class="check-list box-checks">${e.items
        .slice(0, 4)
        .map((i) => `<li class="${i.done ? 'done' : ''}"><button class="check" data-check="${e.id}:${i.id}" role="checkbox" aria-checked="${i.done}" aria-label="${esc(i.text)}">${icon(i.done ? 'check-square' : 'square')}</button><span>${highlight(i.text, query)}</span></li>`)
        .join('')}</ul>
      ${e.items.length ? `<div class="box-progress"><div class="progress"><span style="width:${(done / e.items.length) * 100}%"></span></div><span>${done}/${e.items.length}</span></div>` : ''}`;
  } else if (e.type === 'clip') {
    const src = [e.source.author, e.source.work].filter(Boolean).join(', ');
    body = `<blockquote class="box-quote">${highlight(excerpt(text, query, 260), query)}</blockquote>${src ? `<p class="box-src">— ${esc(src)}</p>` : ''}`;
  } else if (text.trim()) {
    body = `<p class="box-text">${highlight(excerpt(text, query, 260), query)}</p>`;
  }

  return `
    <article class="box t-${e.type}" data-open="${e.id}" tabindex="0">
      ${photo ? `<img class="box-img" src="${photo.data}" alt="" loading="lazy" />` : ''}
      <div class="box-top">
        ${typeIconOf(e)}<span class="box-kind truncate">${kind}</span>
        <span class="grow"></span>
        ${e.type === 'journal' && e.mood ? `<span class="mood-sm" title="${moodLabel(e.mood)}">${moodIcon(e.mood)}</span>` : ''}
        ${e.pinned ? `<span class="mini-ic" title="Fijado">${icon('pin')}</span>` : ''}
        ${e.favorite ? `<span class="mini-ic fav" title="Favorito">${icon('star')}</span>` : ''}
        ${e.type === 'link' && e.read ? `<span class="read-mark" title="Leído">${icon('check')}</span>` : ''}
      </div>
      ${title ? `<h3 class="box-title">${highlight(title, query)}</h3>` : ''}
      ${body}
      <footer class="box-foot">
        ${subjectChip(e)}${tagsInline(e, 2)}
        <span class="grow"></span>
        <span class="row-when">${e.type === 'journal' ? '' : fmtWhen(e.updatedAt)}</span>
      </footer>
    </article>`;
}

function moreButton(list, shown) {
  return list.length > shown.length ? '<div class="more-wrap"><button class="btn btn-ghost btn-sm" data-more>Mostrar más</button></div>' : '';
}

/** Listado según la vista elegida: cajas o filas. */
function rows(list, query = '', limit = PAGE_SIZE) {
  const shown = list.slice(0, limit);
  if (getLayout() === 'cards') return `<div class="boxes">${shown.map((e) => box(e, query)).join('')}</div>${moreButton(list, shown)}`;
  return `<div class="rows">${shown.map((e) => row(e, query)).join('')}</div>${moreButton(list, shown)}`;
}

function grid(list, query = '', limit = PAGE_SIZE) {
  const shown = list.slice(0, limit);
  return `<div class="masonry">${shown.map((e) => card(e, query)).join('')}</div>${list.length > shown.length ? '<div class="more-wrap"><button class="btn btn-ghost btn-sm" data-more>Mostrar más</button></div>' : ''}`;
}

function captureBox(placeholder, hint) {
  return `
    <form class="capture" data-capture>
      <textarea rows="1" name="text" placeholder="${esc(placeholder)}" aria-label="${esc(placeholder)}"></textarea>
      <button class="icon-btn capture-send" aria-label="Guardar">${icon('arrow-up')}</button>
      ${hint ? `<p class="capture-hint">${hint}</p>` : ''}
    </form>`;
}

function newButton(type, label = 'Nuevo', extra = '') {
  return `<button class="btn btn-primary btn-sm" data-new="${type}" ${extra}>${icon('plus')}${esc(label)}</button>`;
}

function loading() {
  return '<div class="rows">' + '<div class="skeleton"></div>'.repeat(5) + '</div>';
}

// ---------- Inicio ----------

function greeting() {
  const h = new Date().getHours();
  if (h < 6 || h >= 20) return 'Buenas noches';
  if (h < 13) return 'Buenos días';
  return 'Buenas tardes';
}

function widget(title, iconName, body, action = '') {
  return `
    <section class="widget">
      <div class="widget-head"><h2>${icon(iconName)}${title}</h2>${action}</div>
      ${body}
    </section>`;
}

/** Calendario del mes: marca los días con entradas de diario. */
/** Día al que pertenece una entrada: su fecha si la tiene (diario, reuniones); si no, el día en que se creó. */
const DATED = ['journal', 'private', 'meeting', 'custom'];
export const dayOf = (e) => (DATED.includes(e.type) ? e.date : dateKey(new Date(e.createdAt)));

/** Notas agrupadas por día (lo privado solo cuenta, nunca se lista fuera del Diario personal). */
function notesByDay(entries, privateEntries) {
  const byDay = new Map();
  const add = (key, e) => {
    if (!byDay.has(key)) byDay.set(key, []);
    byDay.get(key).push(e);
  };
  entries.forEach((e) => add(dayOf(e), e));
  privateEntries.forEach((e) => add(e.date, e));
  return byDay;
}

/**
 * Calendario de actividad de Inicio: cada día con notas se colorea (más intenso cuantas más hay) con un punto
 * por tipo. Al tocar un día, la lista central muestra solo sus notas.
 */
function activityCal(byDay, month, selected) {
  const y = month.getFullYear();
  const m = month.getMonth();
  const offset = (new Date(y, m, 1, 12).getDay() + 6) % 7;
  const daysInMonth = new Date(y, m + 1, 0).getDate();
  const today = dateKey();
  const prefix = dateKey(new Date(y, m, 1, 12)).slice(0, 7);
  let monthNotes = 0;
  let monthDays = 0;
  const cells = [];
  for (let i = 0; i < 42; i++) {
    if (i >= offset + daysInMonth && i % 7 === 0) break;
    const d = new Date(y, m, 1 - offset + i, 12);
    const key = dateKey(d);
    const list = byDay.get(key) || [];
    const n = list.length;
    if (n && key.startsWith(prefix)) {
      monthNotes += n;
      monthDays++;
    }
    const level = n >= 4 ? 3 : n >= 2 ? 2 : n ? 1 : 0;
    const types = [...new Set(list.map((e) => e.type))].slice(0, 3);
    const tip = n ? `<b>${esc(fmtShort(key))}</b><br>${n} ${n === 1 ? 'nota' : 'notas'}` : '';
    cells.push(`
      <button class="cal-cell ${d.getMonth() === m ? '' : 'out'} ${key === today ? 'today' : ''} ${key === selected ? 'sel' : ''} ${level ? 'lvl' + level : ''}" data-hday="${key}"
        ${tip ? `data-tip="${tip}"` : ''} aria-pressed="${key === selected}" aria-label="${esc(fmtLong(key))}${n ? `, ${n} ${n === 1 ? 'nota' : 'notas'}` : ''}">
        <span class="cal-num">${d.getDate()}</span>
        ${types.length ? `<span class="cal-dots">${types.map((t) => `<i class="t-${t}"></i>`).join('')}</span>` : ''}
      </button>`);
  }
  return `
    <div class="mini-cal act-cal">
      <div class="cal-top">
        <h3>${fmtMonthYear(new Date(y, m, 1, 12))}</h3>
        <div class="cal-nav">
          <button class="icon-btn icon-btn-sm" data-hcal="prev" aria-label="Mes anterior">${icon('chevron-left')}</button>
          <button class="btn btn-ghost btn-xs" data-hcal="today">Hoy</button>
          <button class="icon-btn icon-btn-sm" data-hcal="next" aria-label="Mes siguiente">${icon('chevron-right')}</button>
        </div>
      </div>
      <div class="cal-grid cal-wd">${['L', 'M', 'X', 'J', 'V', 'S', 'D'].map((d) => `<span>${d}</span>`).join('')}</div>
      <div class="cal-grid">${cells.join('')}</div>
      <p class="act-summary">${monthNotes ? `${monthNotes} ${monthNotes === 1 ? 'nota' : 'notas'} en ${monthDays} ${monthDays === 1 ? 'día' : 'días'} este mes` : 'Sin notas este mes'} · <span>toca un día para ver sus notas</span></p>
    </div>`;
}

/**
 * Mapa de calor de los últimos seis meses: una columna por semana (de lunes a domingo), más intenso cuantas
 * más notas. Cada día se puede tocar, como en el calendario.
 */
function heatmap(byDay, selected, weeks = 26) {
  const today = new Date();
  today.setHours(12, 0, 0, 0);
  const monday = new Date(today);
  monday.setDate(today.getDate() - ((today.getDay() + 6) % 7));
  const start = new Date(monday);
  start.setDate(monday.getDate() - (weeks - 1) * 7);
  const todayKey = dateKey(today);
  const cells = [];
  const months = [];
  let total = 0;
  let activeDays = 0;
  for (let w = 0; w < weeks; w++) {
    for (let d = 0; d < 7; d++) {
      const date = new Date(start);
      date.setDate(start.getDate() + w * 7 + d);
      const key = dateKey(date);
      if (d === 0 && (w === 0 || date.getDate() <= 7)) months.push(`<span style="grid-column:${w + 1}">${MONTH_SHORT[date.getMonth()]}</span>`);
      if (key > todayKey) {
        cells.push('<span class="heat-cell future"></span>');
        continue;
      }
      const n = (byDay.get(key) || []).length;
      total += n;
      if (n) activeDays++;
      const level = n >= 4 ? 3 : n >= 2 ? 2 : n ? 1 : 0;
      const tip = `<b>${esc(fmtShort(key))}</b><br>${n ? `${n} ${n === 1 ? 'nota' : 'notas'}` : 'Sin notas'}`;
      cells.push(`<button class="heat-cell ${level ? 'lvl' + level : ''} ${key === selected ? 'sel' : ''} ${key === todayKey ? 'today' : ''}" data-hday="${key}" data-tip="${tip}" aria-label="${esc(fmtLong(key))}, ${n} ${n === 1 ? 'nota' : 'notas'}"></button>`);
    }
  }
  return `
    <div class="heat" style="--weeks:${weeks}">
      <div class="heat-months">${months.join('')}</div>
      <div class="heat-grid">${cells.join('')}</div>
      <p class="act-summary">${total} ${total === 1 ? 'nota' : 'notas'} en ${activeDays} ${activeDays === 1 ? 'día' : 'días'} · <span>últimos 6 meses</span>
        <span class="heat-legend" aria-hidden="true">Menos<i></i><i class="lvl1"></i><i class="lvl2"></i><i class="lvl3"></i>Más</span></p>
    </div>`;
}

const MONTH_SHORT = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];

/** Etiquetas más usadas, para filtrar Inicio por una de ellas. */
function tagFilter(entries, active) {
  const counts = new Map();
  entries.forEach((e) => (e.tags || []).forEach((t) => counts.set(t, (counts.get(t) || 0) + 1)));
  const top = [...counts].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).slice(0, 12);
  if (active && !counts.has(active)) top.unshift([active, 0]);
  if (!top.length) return '';
  return `
    <div class="home-tags" role="group" aria-label="Filtrar por etiqueta">
      ${top.map(([t, n]) => `<button class="tag-pill ${t === active ? 'active' : ''}" data-htag="${esc(t)}" aria-pressed="${t === active}">#${esc(t)} <span class="muted">${n}</span></button>`).join('')}
    </div>`;
}

/** Sección central filtrada por el día elegido en el calendario. */
function daySection(byDay, day, tag) {
  const list = byDay.get(day) || [];
  const shown = list.filter((e) => e.type !== 'private').sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  const hidden = list.length - shown.length;
  const days = [...byDay.keys()].sort();
  const prev = days.filter((k) => k < day).at(-1);
  const next = days.find((k) => k > day);
  const step = (dir, target, label) =>
    `<button class="icon-btn icon-btn-sm" data-hstep="${target || ''}" ${target ? '' : 'disabled'} aria-label="${label}" ${target ? `title="${label}: ${esc(fmtShort(target))}"` : ''}>${icon(dir)}</button>`;
  return `
    <section class="home-sec day-sec" id="daySection">
      <div class="sec-head day-head">
        <div class="day-title">
          ${step('chevron-left', prev, 'Día anterior con notas')}
          <h2>${icon('calendar')}<span>${esc(capitalize(fmtLong(day)))}</span></h2>
          ${step('chevron-right', next, 'Día siguiente con notas')}
        </div>
        ${tag ? `<span class="tag-pill active">#${esc(tag)}</span>` : ''}
        <button class="btn btn-ghost btn-sm" data-hclear>${icon('layers')}Ver todas</button>
      </div>
      <p class="day-count">${list.length ? `${list.length} ${list.length === 1 ? 'nota' : 'notas'}` : 'Sin notas'}</p>
      <div class="day-body">
        ${shown.length ? rows(shown, '', 500) : ''}
        ${hidden ? `<a class="act-private" href="#/private">${icon('lock')}${hidden} ${hidden === 1 ? 'entrada' : 'entradas'} en tu Diario personal</a>` : ''}
        ${!list.length ? `
          <div class="empty empty-day">
            <div class="empty-ic">${icon('pen')}</div>
            <h3>No escribiste nada este día</h3>
            <p>¿Quieres anotar algo?</p>
            <button class="btn btn-primary btn-sm" data-new="journal" data-date="${day}">${icon('pen')}Escribir en este día</button>
          </div>` : ''}
      </div>
    </section>`;
}

function miniCal(journal, month, { selected = '', attr = 'data-goday', nav = false, cls = 'mini-cal' } = {}) {
  const days = new Map();
  journal.forEach((e) => days.set(e.date, days.get(e.date) || e.mood || -1));
  const y = month.getFullYear();
  const m = month.getMonth();
  const offset = (new Date(y, m, 1, 12).getDay() + 6) % 7;
  const daysInMonth = new Date(y, m + 1, 0).getDate();
  const today = dateKey();
  const cells = [];
  for (let i = 0; i < 42; i++) {
    if (i >= offset + daysInMonth && i % 7 === 0) break;
    const d = new Date(y, m, 1 - offset + i, 12);
    const key = dateKey(d);
    const mood = days.get(key);
    cells.push(`
      <button class="cal-cell ${d.getMonth() === m ? '' : 'out'} ${key === today ? 'today' : ''} ${key === selected ? 'sel' : ''}" ${attr}="${key}"
        ${mood ? `data-tip="<b>${esc(fmtShort(key))}</b>${mood > 0 ? '<br>' + moodLabel(mood) : ''}"` : ''} aria-label="${esc(fmtLong(key))}${mood ? ', con entrada' : ''}">
        <span class="cal-num">${d.getDate()}</span>${mood ? `<span class="cal-dot ${mood > 0 ? 'mood-bg-' + mood : ''}"></span>` : ''}
      </button>`);
  }
  return `
    <div class="${cls}">
      <div class="cal-top">
        <h3>${fmtMonthYear(new Date(y, m, 1, 12))}</h3>
        ${nav ? `<div class="cal-nav"><button class="icon-btn icon-btn-sm" data-cal="prev" aria-label="Mes anterior">${icon('chevron-left')}</button><button class="btn btn-ghost btn-xs" data-cal="today">Hoy</button><button class="icon-btn icon-btn-sm" data-cal="next" aria-label="Mes siguiente">${icon('chevron-right')}</button></div>` : ''}
      </div>
      <div class="cal-grid cal-wd">${['L', 'M', 'X', 'J', 'V', 'S', 'D'].map((d) => `<span>${d}</span>`).join('')}</div>
      <div class="cal-grid">${cells.join('')}</div>
    </div>`;
}

function stat(value, label) {
  return `<div class="stat"><b>${value}</b><span>${label}</span></div>`;
}

function moodBars(journal, days = 30) {
  const since = addDays(dateKey(), -(days - 1));
  const recent = journal.filter((e) => e.date >= since && e.mood);
  if (!recent.length) return '<p class="muted small">Marca tu ánimo en las entradas para verlo aquí.</p>';
  const max = Math.max(...MOODS.map((m) => recent.filter((e) => e.mood === m.value).length));
  return `<div class="mood-bars">${MOODS.slice()
    .reverse()
    .map((m) => {
      const n = recent.filter((e) => e.mood === m.value).length;
      return `<div class="mood-bar" data-tip="<b>${m.label}</b><br>${n} ${n === 1 ? 'entrada' : 'entradas'}">${moodIcon(m.value)}<span class="mood-bar-label">${m.label}</span><span class="mood-bar-track"><span class="mood-bg-${m.value}" style="width:${(n / max) * 100}%"></span></span><span class="mood-bar-n">${n}</span></div>`;
    })
    .join('')}</div>`;
}

function firstOfMonthDate(d) {
  return new Date(d.getFullYear(), d.getMonth(), 1, 12);
}


export function renderHome(view, route, ctx) {
  const { entries, ready } = store.getState();
  const today = dateKey();
  // El calendario marca también los días del Diario personal (solo fechas, nunca títulos ni texto)
  const privateEntries = store.getState().privateEntries;
  // Con una etiqueta elegida, el calendario y las listas muestran solo esas notas (lo privado no tiene etiquetas)
  const tag = ctx.homeTag;
  const tagged = tag ? entries.filter((e) => (e.tags || []).includes(tag)) : entries;
  const byDay = notesByDay(tagged, tag ? [] : privateEntries);
  const journal = entries.filter((e) => e.type === 'journal').concat(privateEntries);
  const todays = entries.filter((e) => e.type === 'journal' && e.date === today);
  const privateToday = privateEntries.filter((e) => e.date === today).length;
  const pinned = entries.filter((e) => e.pinned);
  const recent = tagged.slice(0, ctx.limit > 60 ? ctx.limit : 15);
  const toRead = entries.filter((e) => e.type === 'link' && !e.read).slice(0, 5);
  const followPending = openItems(entries.filter((e) => e.type === 'meeting'));
  const openLists = entries.filter((e) => e.type === 'list' && !e.pinned && e.items.some((i) => !i.done)).slice(0, 3);
  const streak = computeStreak(journal);
  const thisMonth = entries.filter((e) => e.createdAt.slice(0, 7) === today.slice(0, 7)).length;
  const library = Object.entries(SPACES)
    .filter(([k]) => k !== 'home' && (k !== 'journal' || entries.some((e) => e.type === 'journal')))
    .map(([k, sp]) => `<a class="lib-item t-${sp.type}" href="#/${k}">${icon(sp.icon)}<span>${sp.label}</span><b>${k === 'private' ? '' : entries.filter((e) => e.type === sp.type).length}</b></a>`)
    .concat(store.customSpaces().map((s) => `<a class="lib-item" ${tint(s.color)} href="#/c/${s.id}">${icon(s.icon || 'folder')}<span class="truncate">${esc(s.name)}</span><b>${entries.filter((e) => e.type === CUSTOM && e.category === s.id).length}</b></a>`))
    .join('');

  view.innerHTML = `
    <div class="page page-dash">
      <header class="dash-head">
        <div>
          <p class="eyebrow">${esc(fmtLong(today))}</p>
          <h1 class="page-title">${greeting()}</h1>
        </div>
        <div class="stats">
          ${stat(`${streak ? icon('flame') : ''}${streak}`, streak === 1 ? 'día seguido' : 'días seguidos')}
          ${stat(thisMonth, 'notas este mes')}
          ${stat(entries.length, 'en total')}
        </div>
      </header>

      <div class="dash">
        <div class="dash-main">
          ${captureBox('Anota una idea o pega un enlace…', 'Pulsa <kbd>Enter</kbd> para guardar. Los enlaces van a <b>Enlaces</b>; el resto, a <b>Ideas</b>.')}
          <div class="quick-new">
            ${PUBLIC_TYPES
              .map(([t, info]) => `<button class="quick-btn" data-new="${t}">${typeIcon(t)}<span>${info.newLabel}</span></button>`)
              .join('')}
            ${store.customSpaces().map((s) => `<button class="quick-btn" data-new="custom:${s.id}"><span class="type-ic" ${tint(s.color)}>${icon(s.icon || 'folder')}</span><span>${esc(s.name)}</span></button>`).join('')}
            <button class="quick-btn quick-add" data-action="new-space">${icon('plus')}<span>Categoría</span></button>
          </div>

          ${ctx.homeDay ? daySection(byDay, ctx.homeDay, tag) : `
          <section class="home-sec">
            <div class="sec-head">
              <h2>${tag ? `${icon('tag')}<span>#${esc(tag)}</span>` : `${icon('history')}Reciente`}</h2>
              ${tag ? `<button class="btn btn-ghost btn-sm" data-htag="${esc(tag)}">${icon('x')}Quitar filtro</button>` : layoutToggle()}
            </div>
            ${!ready ? loading() : recent.length ? rows(recent) : tag ? empty('tag', 'Sin notas con esta etiqueta', '') : empty('layers', 'Todo empieza aquí', 'Escribe una idea arriba o crea tu primera nota.')}
            ${tagged.length > recent.length ? '<div class="more-wrap"><button class="btn btn-ghost btn-sm" data-more>Mostrar más</button></div>' : ''}
          </section>`}
        </div>

        <aside class="dash-side">
          ${widget(
            'Diario de hoy',
            'book',
            privateToday
              ? `<a class="today-cta" href="#/private">${icon('lock')}<span><b>Hoy escribiste ${privateToday} ${privateToday === 1 ? 'entrada' : 'entradas'}</b><small>En tu Diario personal</small></span>${icon('chevron-right')}</a>`
              : todays.length
              ? `<div class="rows rows-compact">${todays.map((e) => row(e)).join('')}</div>`
              : `<button class="today-cta" data-new="journal">${icon('pen')}<span><b>¿Qué tal tu día?</b><small>Aún no has escrito hoy.</small></span>${icon('chevron-right')}</button>`,
            '<a class="link-btn" href="#/private">Ver diario</a>',
          )}
          ${widget('Calendario', 'calendar', `${tagFilter(entries, tag)}${activityCal(byDay, ctx.homeMonth || firstOfMonthDate(new Date()), ctx.homeDay)}`)}
          ${widget('Actividad', 'flame', heatmap(byDay, ctx.homeDay))}
          ${followPending.length ? widget('Seguimiento', 'check-square', followUp(followPending.slice(0, 6)), `<a class="link-btn" href="#/meetings">${followPending.length > 6 ? `Ver los ${followPending.length}` : 'Reuniones'}</a>`) : ''}
          ${pinned.length ? widget('Fijado', 'pin', `<div class="rows rows-compact">${pinned.map((e) => row(e)).join('')}</div>`) : ''}
          ${openLists.length ? widget('Listas en curso', 'checklist', `<div class="widget-cards">${openLists.map((e) => card(e)).join('')}</div>`, '<a class="link-btn" href="#/lists">Ver todas</a>') : ''}
          ${toRead.length ? widget('Para leer', 'link', `<div class="rows rows-compact">${toRead.map((e) => row(e)).join('')}</div>`, '<a class="link-btn" href="#/links">Ver todos</a>') : ''}
          ${widget('Espacios', 'layers', `<div class="lib">${library}</div>`)}
          ${widget('Evangelio', 'library', `<div class="lib">${gospelLinks()}</div>`, '<a class="link-btn" href="#/gospel">Abrir</a>')}
        </aside>
      </div>
    </div>`;
}

// ---------- Diario ----------

export function renderJournal(view, route, ctx) {
  const all = store.getState().entries.filter((e) => e.type === 'journal');
  const notice = all.length
    ? `<div class="private-migrate">${icon('lock')}<span>Tu diario ahora es <b>personal y cifrado</b>. Estas ${all.length} ${all.length === 1 ? 'entrada sigue' : 'entradas siguen'} sin cifrar.</span><button class="btn btn-primary btn-sm" data-private-migrate>Pasarlas al Diario personal</button></div>`
    : '';
  const list = all.slice().sort((a, b) => b.date.localeCompare(a.date) || b.createdAt.localeCompare(a.createdAt));
  const mode = route.params.get('modo') === 'calendario' ? 'cal' : 'list';
  const streak = computeStreak(all);
  const today = dateKey();
  const monthCount = all.filter((e) => e.date.startsWith(today.slice(0, 7))).length;
  const words = all.reduce((n, e) => n + (e.words || 0), 0);

  const toggle = `
    <div class="seg-control" role="tablist">
      <a href="#/journal" class="${mode === 'list' ? 'on' : ''}" role="tab" aria-selected="${mode === 'list'}">Lista</a>
      <a href="#/journal?modo=calendario" class="${mode === 'cal' ? 'on' : ''}" role="tab" aria-selected="${mode === 'cal'}">Calendario</a>
    </div>`;
  const head = pageHead({ title: 'Diario', iconName: 'book', type: 'journal', blurb: SPACES.journal.blurb, actions: (mode === 'list' ? layoutToggle() : '') + toggle + newButton('journal', 'Entrada') });

  if (mode === 'cal') {
    view.innerHTML = `<div class="page page-dash">${head}${notice}${store.getState().ready ? calendar(list, ctx) : loading()}</div>`;
    return;
  }

  let body;
  if (!store.getState().ready) body = loading();
  else if (!list.length) body = empty('book', 'Tu diario está en blanco', 'Escribe tu primera entrada. Una línea basta.', { label: 'Escribir hoy', attrs: 'data-new="journal"' });
  else {
    // Agrupadas por mes, en cajas o en filas
    const shown = list.slice(0, ctx.limit);
    const cards = getLayout() === 'cards';
    const groups = [];
    shown.forEach((e) => {
      const m = e.date.slice(0, 7);
      if (groups.at(-1)?.month !== m) groups.push({ month: m, items: [] });
      groups.at(-1).items.push(e);
    });
    body = groups
      .map((g) => `
        <h3 class="group-head">${fmtMonthYear(parseKey(g.month + '-01'))}<span>${g.items.length}</span></h3>
        <div class="${cards ? 'boxes' : 'rows'}">${g.items.map((e) => (cards ? box(e) : row(e))).join('')}</div>`)
      .join('');
    body += moreButton(list, shown);
  }

  view.innerHTML = `
    <div class="page page-dash">
      ${head}${notice}
      <div class="dash">
        <div class="dash-main">${body}</div>
        <aside class="dash-side">
          ${widget('Calendario', 'calendar', miniCal(list, ctx.calMonth, { nav: true }))}
          ${widget('Resumen', 'chart', `<div class="stats stats-grid">${stat(`${streak ? icon('flame') : ''}${streak}`, streak === 1 ? 'día seguido' : 'días seguidos')}${stat(monthCount, 'este mes')}${stat(list.length, 'entradas')}${stat(words.toLocaleString('es-ES'), 'palabras')}</div>`)}
          ${widget('Ánimo · 30 días', 'smile', moodBars(all))}
        </aside>
      </div>
    </div>`;
}

function calendar(list, ctx) {
  const selected = ctx.calDay;
  const dayEntries = list.filter((e) => e.date === selected);
  return `
    <div class="cal-layout">
      <div class="cal">${miniCal(list, ctx.calMonth, { selected, attr: 'data-day', nav: true, cls: 'big-cal' })}</div>
      <section class="day-panel">
        <div class="sec-head">
          <h2>${esc(relativeDays(selected) || capitalize(parseKey(selected).toLocaleDateString('es-ES', { weekday: 'long', day: 'numeric', month: 'long' })))}</h2>
          <button class="btn btn-ghost btn-xs" data-new="journal" data-date="${selected}">${icon('plus')}Entrada</button>
        </div>
        ${dayEntries.length ? `<div class="rows">${dayEntries.map((e) => row(e)).join('')}</div>` : '<p class="muted small day-empty">Sin entradas este día.</p>'}
      </section>
    </div>`;
}

// ---------- Estudio ----------

export function renderStudy(view, route, ctx) {
  const { entries } = store.getState();
  const notebooks = store.subjects();
  const notes = entries.filter((e) => e.type === 'note');
  const subjectId = route.parts[1] || '';
  const subject = subjectId && store.getNotebook(subjectId);
  const list = subjectId === 'sin-materia' ? notes.filter((e) => !e.category) : subject ? notes.filter((e) => e.category === subject.id) : notes;
  const loose = notes.filter((e) => !e.category).length;

  const sideRow = (href, on, lead, label, n) =>
    `<a class="side-row ${on ? 'on' : ''}" href="${href}">${lead}<span class="truncate">${label}</span><span class="count">${n}</span></a>`;
  const subjects = `
    <div class="side-rows">
      ${sideRow('#/study', !subjectId, icon('layers'), 'Todas', notes.length)}
      ${notebooks.map((n) => sideRow(`#/study/${n.id}`, subjectId === n.id, `<i class="dot" style="background:${n.color}"></i>`, esc(n.name), notes.filter((e) => e.category === n.id).length)).join('')}
      ${loose && notebooks.length ? sideRow('#/study/sin-materia', subjectId === 'sin-materia', icon('folder'), 'Sin materia', loose) : ''}
    </div>
    ${notebooks.length ? '' : '<p class="muted small widget-note">Agrupa tus apuntes por asignatura o tema: Historia, Inglés, Programación…</p>'}
    <button class="btn btn-ghost btn-sm btn-block" data-action="new-subject">${icon('plus')}Nueva materia</button>`;

  const tagCounts = new Map();
  list.forEach((e) => e.tags.forEach((t) => tagCounts.set(t, (tagCounts.get(t) || 0) + 1)));
  const tags = [...tagCounts].sort((a, b) => b[1] - a[1]).slice(0, 20);

  const chips = `
    <div class="subject-bar narrow-only">
      <a class="subject-chip ${!subjectId ? 'on' : ''}" href="#/study">Todas<span>${notes.length}</span></a>
      ${notebooks.map((n) => `<a class="subject-chip ${subjectId === n.id ? 'on' : ''}" href="#/study/${n.id}"><i class="dot" style="background:${n.color}"></i>${esc(n.name)}<span>${notes.filter((e) => e.category === n.id).length}</span></a>`).join('')}
      <button class="subject-chip add" data-action="new-subject">${icon('plus')}Materia</button>
    </div>`;

  view.innerHTML = `
    <div class="page page-dash">
      ${pageHead({
        title: subject ? subject.name : subjectId === 'sin-materia' ? 'Sin materia' : 'Estudio',
        iconName: 'study',
        type: 'note',
        blurb: `${list.length} ${list.length === 1 ? 'nota' : 'notas'}${subject ? '' : ' · ' + SPACES.study.blurb}`,
        actions: layoutToggle() + (subject ? `<button class="icon-btn" data-subject-menu="${subject.id}" aria-label="Opciones de materia">${icon('more')}</button>` : '') + newButton('note', 'Nota', subject ? `data-category="${subject.id}"` : ''),
      })}
      ${chips}
      <div class="dash">
        <div class="dash-main">
          ${!store.getState().ready ? loading() : list.length ? rows(list, '', ctx.limit) : empty('study', 'Sin apuntes todavía', subject ? `Crea la primera nota de ${subject.name}.` : 'Crea tu primera nota de estudio.', { label: 'Nueva nota', attrs: `data-new="note" ${subject ? `data-category="${subject.id}"` : ''}` })}
        </div>
        <aside class="dash-side wide-only">
          ${widget('Materias', 'study', subjects)}
          ${tags.length ? widget('Etiquetas', 'tag', `<div class="tag-cloud">${tags.map(([t, n]) => `<a class="tag-pill" href="#/tag/${encodeURIComponent(t)}">#${esc(t)} <span class="muted">${n}</span></a>`).join('')}</div>`) : ''}
        </aside>
      </div>
    </div>`;
}

// ---------- Espacios en cuadrícula / lista ----------

export function renderIdeas(view, route, ctx) {
  const list = store.getState().entries.filter((e) => e.type === 'idea');
  view.innerHTML = `
    <div class="page page-wide">
      ${pageHead({ title: 'Ideas', iconName: 'idea', type: 'idea', blurb: SPACES.ideas.blurb, actions: newButton('idea', 'Idea') })}
      ${captureBox('Escribe una idea y pulsa Enter…')}
      ${!store.getState().ready ? loading() : list.length ? grid(list, '', ctx.limit) : empty('idea', 'Sin ideas aún', 'Captura cualquier cosa que se te ocurra. Ya la ordenarás después.')}
    </div>`;
}

export function renderClips(view, route, ctx) {
  const list = store.getState().entries.filter((e) => e.type === 'clip');
  view.innerHTML = `
    <div class="page page-wide">
      ${pageHead({ title: 'Recortes', iconName: 'quote-mark', type: 'clip', blurb: SPACES.clips.blurb, actions: newButton('clip', 'Recorte') })}
      ${!store.getState().ready ? loading() : list.length ? grid(list, '', ctx.limit) : empty('quote-mark', 'Sin recortes', 'Guarda citas, fragmentos de libros o textos de internet junto con su fuente.', { label: 'Nuevo recorte', attrs: 'data-new="clip"' })}
    </div>`;
}

export function renderLists(view, route, ctx) {
  const list = store.getState().entries.filter((e) => e.type === 'list');
  view.innerHTML = `
    <div class="page page-wide">
      ${pageHead({ title: 'Listas', iconName: 'checklist', type: 'list', blurb: SPACES.lists.blurb, actions: newButton('list', 'Lista') })}
      ${!store.getState().ready ? loading() : list.length ? grid(list, '', ctx.limit) : empty('checklist', 'Sin listas', 'Crea listas de pendientes, libros por leer o lo que necesites.', { label: 'Nueva lista', attrs: 'data-new="list"' })}
    </div>`;
}

export function renderLinks(view, route, ctx) {
  const all = store.getState().entries.filter((e) => e.type === 'link');
  const f = route.params.get('ver') || 'pendientes';
  const list = f === 'leidos' ? all.filter((e) => e.read) : f === 'todos' ? all : all.filter((e) => !e.read);
  const tab = (k, label, n) => `<a href="#/links?ver=${k}" class="${f === k ? 'on' : ''}" role="tab" aria-selected="${f === k}">${label}<span>${n}</span></a>`;
  view.innerHTML = `
    <div class="page">
      ${pageHead({ title: 'Enlaces', iconName: 'link', type: 'link', blurb: SPACES.links.blurb, actions: layoutToggle() + newButton('link', 'Enlace') })}
      ${captureBox('Pega un enlace y pulsa Enter…')}
      <div class="seg-control seg-tabs" role="tablist">
        ${tab('pendientes', 'Por leer', all.filter((e) => !e.read).length)}${tab('leidos', 'Leídos', all.filter((e) => e.read).length)}${tab('todos', 'Todos', all.length)}
      </div>
      ${!store.getState().ready ? loading() : list.length ? rows(list, '', ctx.limit) : empty('link', f === 'pendientes' && all.length ? 'Todo leído' : 'Sin enlaces', f === 'pendientes' && all.length ? 'No tienes enlaces pendientes.' : 'Pega un enlace arriba para guardarlo y leerlo después.')}
    </div>`;
}

// ---------- Categorías propias ----------

export function renderSpace(view, route, ctx) {
  const s = store.getNotebook(route.parts[1]);
  if (!s || s.kind !== 'space') {
    view.innerHTML = `<div class="page">${empty('folder', 'No se encontró', 'Puede que la categoría se haya eliminado.')}</div>`;
    return;
  }
  const list = store.getState().entries.filter((e) => e.type === CUSTOM && e.category === s.id);
  view.innerHTML = `
    <div class="page">
      <header class="page-head">
        <div class="page-head-main">
          <span class="page-ic" ${tint(s.color)}>${icon(s.icon || 'folder')}</span>
          <div>
            <h1 class="page-title">${esc(s.name)}</h1>
            <p class="page-blurb">${list.length} ${list.length === 1 ? 'nota' : 'notas'}</p>
          </div>
        </div>
        <div class="page-actions">
          ${layoutToggle()}
          <button class="icon-btn" data-space-menu="${s.id}" aria-label="Opciones de la categoría">${icon('more')}</button>
          <button class="btn btn-primary btn-sm" data-new="custom:${s.id}">${icon('plus')}Nota</button>
        </div>
      </header>
      ${!store.getState().ready ? loading() : list.length ? rows(list, '', ctx.limit) : empty(s.icon || 'folder', 'Todavía no hay notas', `Crea la primera nota de ${s.name}.`, { label: 'Nueva nota', attrs: `data-new="custom:${s.id}"` })}
    </div>`;
}

// ---------- Listados mixtos ----------

export function renderFavorites(view, route, ctx) {
  const list = store.getState().entries.filter((e) => e.favorite);
  view.innerHTML = `
    <div class="page">
      ${pageHead({ title: 'Favoritos', iconName: 'star', type: 'fav', blurb: `${list.length} ${list.length === 1 ? 'elemento' : 'elementos'}`, actions: layoutToggle() })}
      ${list.length ? rows(list, '', ctx.limit) : empty('star', 'Sin favoritos', 'Marca con la estrella lo que quieras tener a mano.')}
    </div>`;
}

export function renderTag(view, route, ctx) {
  const tag = decodeURIComponent(route.parts[1] || '');
  const list = store.getState().entries.filter((e) => e.tags.includes(tag));
  view.innerHTML = `
    <div class="page">
      ${pageHead({ title: '#' + tag, iconName: 'tag', blurb: `${list.length} ${list.length === 1 ? 'elemento' : 'elementos'}`, actions: layoutToggle() })}
      ${list.length ? rows(list, '', ctx.limit) : empty('tag', 'Sin resultados', 'Nada usa esta etiqueta todavía.')}
    </div>`;
}

export function renderSearch(view, route, ctx) {
  const q = route.params.get('q') || '';
  const type = route.params.get('tipo') || '';
  const entries = store.getState().entries;
  const hits = q ? entries.filter((e) => matches(e, q)) : [];
  const list = type ? hits.filter((e) => e.type === type) : hits;
  const counts = Object.keys(TYPE_INFO).map((t) => [t, hits.filter((e) => e.type === t).length]).filter(([, n]) => n);
  const qs = (t) => `#/search?q=${encodeURIComponent(q)}${t ? '&tipo=' + t : ''}`;
  // Una referencia de escrituras se ofrece para abrirla en la Biblioteca del Evangelio
  const ref = q && parseReference(q);
  const refCard = ref
    ? `<a class="search-ref" href="${ref.url}" target="_blank" rel="noopener noreferrer"><span class="search-ref-ic">${icon('scroll')}</span><span><b>${esc(ref.label)}</b><small>Abrir en la Biblioteca del Evangelio</small></span>${icon('external')}</a>`
    : '';
  const tagCounts = new Map();
  entries.forEach((e) => e.tags.forEach((t) => tagCounts.set(t, (tagCounts.get(t) || 0) + 1)));
  const tags = [...tagCounts].sort((a, b) => b[1] - a[1]).slice(0, 16);
  const idle = `
    <p class="muted search-hint">Busca en títulos, texto, etiquetas, autores y enlaces. No importan las tildes. Escribe una referencia como <b>Alma 32:21</b> para abrirla en la Biblioteca del Evangelio.</p>
    ${tags.length ? `<h3 class="search-sub">Etiquetas</h3><div class="tag-cloud">${tags.map(([t, n]) => `<a class="tag-pill" href="#/tag/${encodeURIComponent(t)}">#${esc(t)} <span class="muted">${n}</span></a>`).join('')}</div>` : ''}`;

  view.innerHTML = `
    <div class="page">
      <div class="search-box">
        ${icon('search')}
        <input id="searchInput" type="search" value="${esc(q)}" placeholder="Buscar en todo…" autocomplete="off" aria-label="Buscar" />
      </div>
      ${refCard}
      ${q && list.length ? `<div class="filter-row">${counts.length > 1 ? `<a href="${qs('')}" class="filter-pill ${!type ? 'on' : ''}">Todo<span>${hits.length}</span></a>${counts.map(([t, n]) => `<a href="${qs(t)}" class="filter-pill ${type === t ? 'on' : ''}">${TYPE_INFO[t].short}<span>${n}</span></a>`).join('')}` : ''}<span class="grow"></span>${layoutToggle()}</div>` : ''}
      ${!q ? idle : list.length ? rows(list, q, ctx.limit) : ref ? '' : empty('search', 'Sin resultados', `Nada coincide con “${q}”.`)}
    </div>`;
}

export const VIEWS = {
  home: renderHome,
  journal: renderJournal,
  study: renderStudy,
  ideas: renderIdeas,
  clips: renderClips,
  lists: renderLists,
  links: renderLinks,
  favorites: renderFavorites,
  tag: renderTag,
  search: renderSearch,
  gospel: renderGospel,
  c: renderSpace,
  meetings: renderMeetings,
  private: renderPrivate,
};
