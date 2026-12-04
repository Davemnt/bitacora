// Biblioteca del Evangelio: accesos a churchofjesuschrist.org y referencias de escrituras convertidas en enlaces.

import { icon, esc } from './util.js';
import { confirmDialog } from './ui.js';
import { HYMNS, HYMN_BY_PATH, OLD_PATH, NEW_PATH, hymnUrl } from './hymns.js';

const SITE = 'https://www.churchofjesuschrist.org';
const LANG = 'lang=spa';

export const SECTIONS = [
  { label: 'Jesucristo', icon: 'heart', path: 'jesus-christ', blurb: 'Su vida, Sus enseñanzas y Su expiación.' },
  { label: 'Escrituras', icon: 'scroll', path: 'scriptures', blurb: 'Los libros canónicos completos, con notas y referencias.' },
  { label: 'Conferencia General', icon: 'mic', path: 'general-conference', blurb: 'Mensajes de profetas y apóstoles vivientes.' },
  { label: 'Ven, sígueme', icon: 'calendar', path: 'come-follow-me', blurb: 'El estudio de cada semana, para ti y tu familia.' },
  { label: 'Libros y lecciones', icon: 'book', path: 'books-and-lessons', blurb: 'Manuales, revistas y materiales de enseñanza.' },
];

const VOLUMES = [
  { label: 'Antiguo Testamento', path: 'ot' },
  { label: 'Nuevo Testamento', path: 'nt' },
  { label: 'Libro de Mormón', path: 'bofm' },
  { label: 'Doctrina y Convenios', path: 'dc-testament' },
  { label: 'Perla de Gran Precio', path: 'pgp' },
];

export const sectionUrl = (path) => `${SITE}/study/${path}?${LANG}`;
const volumeUrl = (path) => `${SITE}/study/scriptures/${path}?${LANG}`;
const searchUrl = (q) => `${SITE}/search?${LANG}&query=${encodeURIComponent(q)}`;

// ---------- Libros ----------

// volumen;ruta;nombre;abreviaturas[;1 si tiene un solo capítulo]
const BOOKS = `
ot;gen;Génesis;gen|gn
ot;ex;Éxodo;ex|exo
ot;lev;Levítico;lev|lv
ot;num;Números;num|nm
ot;deut;Deuteronomio;deut|dt
ot;josh;Josué;jos
ot;judg;Jueces;jue
ot;ruth;Rut;rut
ot;1-sam;1 Samuel;1 sam
ot;2-sam;2 Samuel;2 sam
ot;1-kgs;1 Reyes;1 re
ot;2-kgs;2 Reyes;2 re
ot;1-chr;1 Crónicas;1 cro|1 cr
ot;2-chr;2 Crónicas;2 cro|2 cr
ot;ezra;Esdras;esd
ot;neh;Nehemías;neh
ot;esth;Ester;est
ot;job;Job;job
ot;ps;Salmos;salmo|sal
ot;prov;Proverbios;prov|pr
ot;eccl;Eclesiastés;ecl
ot;song;Cantares;cantar de los cantares|cant
ot;isa;Isaías;isa|is
ot;jer;Jeremías;jer
ot;lam;Lamentaciones;lam
ot;ezek;Ezequiel;ezeq|ez
ot;dan;Daniel;dan|dn
ot;hosea;Oseas;os
ot;joel;Joel;jl
ot;amos;Amós;amos
ot;obad;Abdías;abd;1
ot;jonah;Jonás;jon
ot;micah;Miqueas;miq
ot;nahum;Nahúm;nah
ot;hab;Habacuc;hab
ot;zeph;Sofonías;sof
ot;hag;Hageo;hag
ot;zech;Zacarías;zac
ot;mal;Malaquías;mal
nt;matt;Mateo;mat|mt
nt;mark;Marcos;mar|mr|mc
nt;luke;Lucas;luc|lc
nt;john;Juan;jn
nt;acts;Hechos;hech|hch
nt;rom;Romanos;rom|ro
nt;1-cor;1 Corintios;1 cor|1 co
nt;2-cor;2 Corintios;2 cor|2 co
nt;gal;Gálatas;gal|ga
nt;eph;Efesios;efe|ef
nt;philip;Filipenses;fil|flp
nt;col;Colosenses;col
nt;1-thes;1 Tesalonicenses;1 tes|1 ts
nt;2-thes;2 Tesalonicenses;2 tes|2 ts
nt;1-tim;1 Timoteo;1 tim|1 ti
nt;2-tim;2 Timoteo;2 tim|2 ti
nt;titus;Tito;tit
nt;philem;Filemón;filem|flm;1
nt;heb;Hebreos;heb
nt;james;Santiago;sant|stg
nt;1-pet;1 Pedro;1 ped|1 pe
nt;2-pet;2 Pedro;2 ped|2 pe
nt;1-jn;1 Juan;1 jn
nt;2-jn;2 Juan;2 jn;1
nt;3-jn;3 Juan;3 jn;1
nt;jude;Judas;jud;1
nt;rev;Apocalipsis;apoc|ap
bofm;1-ne;1 Nefi;1 ne
bofm;2-ne;2 Nefi;2 ne
bofm;jacob;Jacob;jac
bofm;enos;Enós;enos;1
bofm;jarom;Jarom;jarom;1
bofm;omni;Omni;omni;1
bofm;w-of-m;Palabras de Mormón;p de m|pdem;1
bofm;mosiah;Mosíah;mos
bofm;alma;Alma;alma
bofm;hel;Helamán;hel
bofm;3-ne;3 Nefi;3 ne
bofm;4-ne;4 Nefi;4 ne;1
bofm;morm;Mormón;morm
bofm;ether;Éter;eter
bofm;moro;Moroni;moro
dc-testament;dc;Doctrina y Convenios;dyc|d y c|dc
pgp;moses;Moisés;moi
pgp;abr;Abraham;abr
pgp;js-m;José Smith—Mateo;js m|jsm;1
pgp;js-h;José Smith—Historia;js h|jsh;1
pgp;a-of-f;Artículos de Fe;adf|a de f;1
`
  .trim()
  .split('\n')
  .map((line) => {
    const [vol, slug, name, aliases, single] = line.split(';');
    return { vol, slug, name, aliases: [name, ...aliases.split('|')], single: !!single };
  });

/** Minúsculas, sin tildes ni separadores: «José Smith—Historia» → «josesmithhistoria». */
const fold = (s) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[\s.—–-]+/g, '');

const BY_ALIAS = new Map();
BOOKS.forEach((b) => b.aliases.forEach((a) => BY_ALIAS.set(fold(a), b)));

// Patrón de un alias que acepta tildes, puntos y guiones opcionales
const ACCENTS = { a: '[aá]', e: '[eé]', i: '[ií]', o: '[oó]', u: '[uúü]', n: '[nñ]' };
const aliasPattern = (a) =>
  [...a.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()]
    .map((c) => (/[\s—–-]/.test(c) ? '[\\s.—–-]*' : ACCENTS[c] || c.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')))
    .join('');

const BOOK_SRC = `(${[...new Set(BOOKS.flatMap((b) => b.aliases))]
  .sort((a, b) => b.length - a.length)
  .map(aliasPattern)
  .join('|')})\\.?\\s*`;
const VERSE_SRC = `(\\d{1,3})\\s*:\\s*(\\d{1,3})(?:\\s*[-–]\\s*(\\d{1,3}))?`;
const NOT_WORD_BEFORE = '(?<![\\p{L}\\p{N}])';

// En las notas solo se enlazan referencias con capítulo y versículo, para no confundir texto normal
const SCAN_RE = new RegExp(`${NOT_WORD_BEFORE}${BOOK_SRC}${VERSE_SRC}(?![\\p{L}\\p{N}])`, 'giu');
// Lo que sigue a una cita en una cadena: «, 21» (otro versículo del mismo capítulo) o «; 3:9» (otro capítulo)
const RANGE_SRC = `(?:\\s*[-–]\\s*(\\d{1,3}))?`;
const NEXT_CHAPTER_RE = new RegExp(`^(\\s*[;,]\\s*)(\\d{1,3})\\s*:\\s*(\\d{1,3})${RANGE_SRC}(?![\\p{L}\\p{N}:])`, 'u');
const NEXT_VERSE_RE = new RegExp(`^(\\s*,\\s*)(\\d{1,3})${RANGE_SRC}(?![\\p{L}\\p{N}:])`, 'u');
// «Himno 85», «himno n.º 85», «Himnos, 85», «himno #85»
const HYMN_SRC = `himnos?\\s*,?\\s*(?:(?:n\\.?\\s*[º°o]\\.?|nro\\.?|núm(?:ero)?\\.?|#)\\s*)?(\\d{1,4})`;
const HYMN_RE = new RegExp(`${NOT_WORD_BEFORE}${HYMN_SRC}(?![\\p{L}\\p{N}])`, 'giu');
// Enlaces que crea la app solos: su texto es exactamente una cita, un número de una cadena o un himno
const AUTO_SCRIPTURE_TEXT = new RegExp(`^\\s*(?:${BOOK_SRC}${VERSE_SRC}|\\d{1,3}(?:\\s*:\\s*\\d{1,3})?${RANGE_SRC})\\s*$`, 'iu');
const AUTO_HYMN_TEXT = new RegExp(`^\\s*${HYMN_SRC}\\s*$`, 'iu');
const QUERY_RE = new RegExp(`^\\s*${BOOK_SRC}(?:(\\d{1,3})(?:\\s*:\\s*(\\d{1,3})(?:\\s*[-–]\\s*(\\d{1,3}))?)?)?\\s*$`, 'iu');

function buildRef(book, ch, v, v2) {
  if (book.single && ch && !v) [ch, v] = ['1', ch]; // «Enós 5» = versículo 5
  const base = `${SITE}/study/scriptures/${book.vol}/${book.slug}`;
  let url;
  if (!ch) url = book.vol === 'dc-testament' ? volumeUrl(book.vol) : `${base}?${LANG}`;
  else if (!v) url = `${base}/${+ch}?${LANG}`;
  else url = `${base}/${+ch}?${LANG}&id=p${+v}${v2 ? `-p${+v2}` : ''}#p${+v}`;
  const label = `${book.name}${ch ? ` ${+ch}` : ''}${v ? `:${+v}` : ''}${v2 ? `-${+v2}` : ''}`;
  return { label, url };
}

/** Interpreta lo escrito en el buscador: «Alma 32:21», «DyC 76», «Moroni». */
export function parseReference(text) {
  const m = QUERY_RE.exec(text);
  const book = m && BY_ALIAS.get(fold(m[1]));
  return book ? buildRef(book, m[2], m[3], m[4]) : null;
}

/**
 * Todas las referencias de un texto, en orden: citas («Isaías 1:2–4, 21; 3:9» da tres enlaces: «Isaías 1:2–4»,
 * «21» y «3:9») e himnos («Himno 85»). Cada una: { index, text, url }.
 */
export function scanRefs(text) {
  const found = [];
  for (const m of text.matchAll(SCAN_RE)) {
    const book = BY_ALIAS.get(fold(m[1]));
    if (!book) continue;
    found.push({ index: m.index, text: m[0], url: buildRef(book, m[2], m[3], m[4]).url });
    // Sigue la cadena mientras haya «, versículo» o «; capítulo:versículo»
    let ch = m[2];
    let pos = m.index + m[0].length;
    for (;;) {
      const rest = text.slice(pos);
      const c = NEXT_CHAPTER_RE.exec(rest);
      const v = !c && NEXT_VERSE_RE.exec(rest);
      const n = c || v;
      if (!n) break;
      const start = pos + n[1].length;
      const linkText = n[0].slice(n[1].length);
      const url = c ? buildRef(book, (ch = c[2]), c[3], c[4]).url : buildRef(book, ch, v[2], v[3]).url;
      found.push({ index: start, text: linkText, url });
      pos += n[0].length;
    }
  }
  for (const m of text.matchAll(HYMN_RE)) {
    const h = HYMNS.get(Number(m[1]));
    if (h) found.push({ index: m.index, text: m[0], url: hymnUrl(h) });
  }
  // Sin solapes (una cita dentro de otra no puede pasar, pero por si acaso), en orden de aparición
  found.sort((a, b) => a.index - b.index);
  return found.filter((r, i) => !i || r.index >= found[i - 1].index + found[i - 1].text.length);
}

function makeLink(url, text) {
  const a = document.createElement('a');
  a.href = url;
  a.target = '_blank';
  a.rel = 'noopener noreferrer';
  a.textContent = text;
  return a;
}

/** Convierte en enlaces las referencias de los nodos de texto de `root` (sin tocar enlaces existentes). */
export function linkifyRefs(root) {
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, {
    acceptNode: (n) => (n.parentElement?.closest('a') ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_ACCEPT),
  });
  const nodes = [];
  while (walker.nextNode()) nodes.push(walker.currentNode);
  for (const node of nodes) {
    const text = node.textContent;
    const frag = document.createDocumentFragment();
    let last = 0;
    for (const r of scanRefs(text)) {
      frag.append(text.slice(last, r.index), makeLink(r.url, r.text));
      last = r.index + r.text.length;
    }
    if (!last) continue;
    frag.append(text.slice(last));
    node.replaceWith(frag);
  }
}

const URL_RE = /\bhttps?:\/\/[^\s<>"«»]+[^\s<>"«».,;:!?)\]]/gi;

/** Convierte en enlaces las direcciones web sueltas de los nodos de texto de `root`. */
export function linkifyUrls(root) {
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, {
    acceptNode: (n) => (n.parentElement?.closest('a') ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_ACCEPT),
  });
  const nodes = [];
  while (walker.nextNode()) nodes.push(walker.currentNode);
  for (const node of nodes) {
    const text = node.textContent;
    const frag = document.createDocumentFragment();
    let last = 0;
    for (const m of text.matchAll(URL_RE)) {
      frag.append(text.slice(last, m.index), makeLink(m[0], urlLabel(m[0])));
      last = m.index + m[0].length;
    }
    if (!last) continue;
    frag.append(text.slice(last));
    node.replaceWith(frag);
  }
}

// ---------- Nombres legibles para direcciones ----------

const BY_SLUG = new Map(BOOKS.map((b) => [b.slug, b]));
const MONTHS = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
const monthYear = (y, m) => (y && m && MONTHS[+m - 1] ? `${MONTHS[+m - 1]} de ${y}` : y || '');

/** «alma-y-la-fe_2» → «Alma y la fe 2». */
function humanize(segment) {
  let s = segment;
  try {
    s = decodeURIComponent(segment);
  } catch {}
  s = s.replace(/\.(html?|php|aspx?)$/i, '').replace(/[-_+]+/g, ' ').trim();
  return s ? s.charAt(0).toUpperCase() + s.slice(1) : '';
}

/**
 * Un nombre que se pueda leer en lugar de la dirección: «Alma 32:21», «Himno 40: Qué firmes cimientos»,
 * «Conferencia General, octubre de 2014», «es.wikipedia.org › Fe»…
 */
export function urlLabel(href) {
  let u;
  try {
    u = new URL(href);
  } catch {
    return href;
  }
  const host = u.hostname.replace(/^www\./, '');
  const parts = u.pathname.split('/').filter(Boolean);
  if (host === 'churchofjesuschrist.org') {
    const [, kind, a, b, c] = parts; // study/<kind>/…
    if (parts[0] === 'study' && kind === 'scriptures') {
      const book = BY_SLUG.get(b);
      if (book) {
        const ids = /^p(\d+)(?:-p(\d+))?$/.exec(u.searchParams.get('id') || '');
        return buildRef(book, c, ids?.[1], ids?.[2]).label;
      }
      const vol = VOLUMES.find((v) => v.path === a);
      return vol ? vol.label : 'Escrituras';
    }
    if (parts[0] === 'study' && [OLD_PATH, NEW_PATH].includes(`${kind}/${a}`)) {
      const h = HYMN_BY_PATH.get(`${kind}/${a}/${b}`);
      return h ? `Himno ${h.num}: ${h.title}` : kind === 'music' ? 'Himnos para el hogar y la Iglesia' : 'Himnos';
    }
    if (parts[0] === 'study' && kind === 'general-conference') return a ? `Conferencia General, ${monthYear(a, b)}` : 'Conferencia General';
    if (parts[0] === 'study' && kind === 'liahona') return a ? `Liahona, ${monthYear(a, b)}` : 'Liahona';
    if (parts[0] === 'study' && kind === 'come-follow-me') return 'Ven, sígueme';
    const section = SECTIONS.find((s) => s.path === kind);
    return section ? section.label : 'Biblioteca del Evangelio';
  }
  if (/(^|\.)youtube\.com$|^youtu\.be$/.test(host)) return 'Video de YouTube';
  const last = parts.length ? humanize(parts[parts.length - 1]) : '';
  const label = last && !/^\d+$/.test(last) && last.length <= 60 ? `${host} › ${last}` : host;
  return label;
}

/** Una sola dirección web (lo que se copia con «Compartir → Copiar enlace»). */
export const asSingleUrl = (text) => {
  const t = (text || '').trim();
  return /^https?:\/\/\S+$/i.test(t) ? t : null;
};

export const librarySearchUrl = searchUrl;

/**
 * Qué enlace sale de lo escrito en el campo «Enlace»: una dirección, una referencia de escritura
 * («Alma 32:21») o, si no es ninguna de las dos, una búsqueda en la Biblioteca.
 */
export function resolveLinkTarget(text) {
  const t = (text || '').trim();
  if (!t) return null;
  if (/^mailto:/i.test(t)) return { kind: 'url', url: t };
  if (/^https?:/i.test(t)) return { kind: 'url', url: t, label: urlLabel(t) };
  if (/^[\w-]+(\.[\w-]+)+(\/\S*)?$/.test(t)) return { kind: 'url', url: `https://${t}`, label: urlLabel(`https://${t}`) };
  const hymn = AUTO_HYMN_TEXT.exec(t);
  const h = hymn && HYMNS.get(Number(hymn[1]));
  if (h) return { kind: 'hymn', url: hymnUrl(h), label: `Himno ${h.num}: ${h.title}` };
  const ref = parseReference(t);
  if (ref) return { kind: 'ref', url: ref.url, label: ref.label };
  return { kind: 'search', url: searchUrl(t), label: t };
}

export const isLibraryUrl = (url) => url.startsWith(`${SITE}/`);
/** Enlace creado por la app sola (cita o himno): se puede rehacer al editar el texto. Los hechos a mano no se tocan. */
const isRefLink = (a) =>
  (a.href.startsWith(`${SITE}/study/scriptures/`) && AUTO_SCRIPTURE_TEXT.test(a.textContent)) ||
  ((a.href.startsWith(`${SITE}/study/${OLD_PATH}/`) || a.href.startsWith(`${SITE}/study/${NEW_PATH}/`)) && AUTO_HYMN_TEXT.test(a.textContent));

/** Bloque (párrafo, elemento de lista…) donde está el cursor. */
function blockOf(node, root) {
  const el = node.nodeType === Node.ELEMENT_NODE ? node : node.parentElement;
  const block = el?.closest('p, li, h2, h3, blockquote');
  return block && root.contains(block) ? block : root;
}

function caretOffset(block, sel) {
  const range = document.createRange();
  range.selectNodeContents(block);
  range.setEnd(sel.anchorNode, sel.anchorOffset);
  return range.toString().length;
}

/** Pone el cursor en la posición `offset` del texto del bloque; al final de un enlace, mejor justo después. */
function placeCaret(block, offset, sel) {
  const walker = document.createTreeWalker(block, NodeFilter.SHOW_TEXT);
  let acc = 0;
  let target = null;
  let pos = 0;
  for (let n = walker.nextNode(); n; n = walker.nextNode()) {
    const len = n.textContent.length;
    if (offset <= acc + len) {
      target = n;
      pos = offset - acc;
      if (!(pos === len && n.parentElement.closest('a'))) break;
    }
    acc += len;
  }
  if (target) sel.collapse(target, pos);
}

/**
 * Mantiene al día los enlaces de escrituras del bloque que se está editando: al escribir «Juan 3:16» se enlaza,
 * y al corregir un número el enlace sigue ahí y apunta al versículo nuevo. Solo deja de ser enlace si el
 * texto ya no es una referencia. Solo toca el documento si algo cambió, para no molestar al teclado.
 */
export function refreshRefsAtCaret(root) {
  const sel = window.getSelection();
  if (!sel.rangeCount || !sel.isCollapsed || !root.contains(sel.anchorNode)) return;
  const block = blockOf(sel.anchorNode, root);
  const links = [...block.querySelectorAll('a[href]')].filter(isRefLink);
  const text = block.textContent;
  if (!links.length && !/\d\s*:\s*\d|himno/i.test(text)) return;
  const wanted = scanRefs(text).map((r) => `${r.text}|${r.url}`);
  const current = links.map((a) => `${a.textContent}|${a.href}`);
  if (wanted.join('\n') === current.join('\n')) return;
  const offset = caretOffset(block, sel);
  links.forEach((a) => a.replaceWith(...a.childNodes));
  block.normalize();
  linkifyRefs(block);
  placeCaret(block, offset, sel);
}

// ---------- Abrir fuera de la app ----------

/** Salida a propósito (Biblioteca, enlaces, cámara…): al volver, la sesión sigue abierta. */
export const markLeaving = () => (document.body.dataset.picking = String(Date.now()));

const isAndroid = () => /Android/i.test(navigator.userAgent);

/**
 * Abre un enlace de la Biblioteca fuera de Bitácora, donde ya tienes tu cuenta iniciada:
 * en Android, en la app Biblioteca del Evangelio; en el resto, en una pestaña nueva.
 */
export function openLibrary(url) {
  markLeaving();
  if (!isAndroid()) {
    window.open(url, '_blank', 'noopener');
    return;
  }
  const u = new URL(url);
  // El ancla (#p21) no cabe en un enlace intent; el versículo ya va marcado en ?id=p21
  location.href = `intent://${u.host}${u.pathname}${u.search}#Intent;scheme=https;package=org.lds.ldssa;end`;
  // Si la app no está instalada, la página sigue a la vista: se ofrece el navegador
  setTimeout(async () => {
    if (document.visibilityState !== 'visible') return;
    const ok = await confirmDialog({
      title: 'Abrir en el navegador',
      message: 'No se pudo abrir la app Biblioteca del Evangelio. ¿Abrir el enlace en una pestaña nueva?',
      confirmText: 'Abrir',
    });
    if (ok) {
      markLeaving();
      window.open(url, '_blank', 'noopener');
    }
  }, 1500);
}

/** Enlaces fuera del editor: los de la Biblioteca van a la app o a una pestaña nueva, y ninguno cierra la sesión. */
export function bindExternalLinks() {
  document.addEventListener(
    'click',
    (e) => {
      const a = e.target.closest('a[href]');
      if (!a || a.closest('.rte, .reader') || !/^https?:/i.test(a.getAttribute('href') || '')) return;
      if (isLibraryUrl(a.href) && isAndroid() && !e.ctrlKey && !e.metaKey && !e.shiftKey) {
        e.preventDefault();
        openLibrary(a.href);
        return;
      }
      markLeaving();
    },
    true,
  );
}

// ---------- Vista ----------

function searchHint(text) {
  const q = text.trim();
  if (!q) return 'Escribe una referencia como <b>Alma 32:21</b> o un tema como <b>fe</b>.';
  const ref = parseReference(q);
  return ref
    ? `Pulsa <kbd>Enter</kbd> para abrir <b>${esc(ref.label)}</b>`
    : `Pulsa <kbd>Enter</kbd> para buscar <b>«${esc(q)}»</b> en la biblioteca`;
}

export function updateGospelHint(input) {
  input.form.querySelector('[data-gospel-hint]').innerHTML = searchHint(input.value);
}

export function openGospelSearch(form) {
  const q = form.querySelector('input').value.trim();
  if (!q) return;
  openLibrary(parseReference(q)?.url || searchUrl(q));
}

export function gospelLinks() {
  return SECTIONS.map(
    (s) => `<a class="lib-item t-gospel" href="${sectionUrl(s.path)}" target="_blank" rel="noopener noreferrer">${icon(s.icon)}<span>${s.label}</span></a>`,
  ).join('');
}

export function renderGospel(view) {
  // Conserva lo escrito si la vista se repinta al llegar datos nuevos
  const prev = view.querySelector('[data-gospel-search] input');
  const typed = prev?.value || '';
  const hadFocus = prev && document.activeElement === prev;

  view.innerHTML = `
    <div class="page page-gospel">
      <header class="gospel-hero">
        <p class="gospel-eyebrow">La Iglesia de Jesucristo de los Santos de los Últimos Días</p>
        <h1 class="gospel-title">Biblioteca del Evangelio</h1>
        <form class="gospel-search" data-gospel-search role="search">
          ${icon('search')}
          <input type="search" value="${esc(typed)}" placeholder="Alma 32:21, Juan 3:16 o un tema…" autocomplete="off" enterkeyhint="go" aria-label="Buscar en la Biblioteca del Evangelio" />
          <button class="icon-btn gospel-go" aria-label="Abrir">${icon('external')}</button>
        </form>
        <p class="gospel-hint" data-gospel-hint>${searchHint(typed)}</p>
      </header>

      <div class="gospel-grid">
        ${SECTIONS.map(
          (s) => `
          <a class="gospel-card" href="${sectionUrl(s.path)}" target="_blank" rel="noopener noreferrer">
            <span class="gospel-card-ic">${icon(s.icon)}</span>
            <span class="gospel-card-text"><b>${s.label}</b><small>${s.blurb}</small></span>
            <span class="gospel-card-go">${icon('external')}</span>
          </a>`,
        ).join('')}
      </div>

      <section class="gospel-sec">
        <h2 class="gospel-h">Libros canónicos</h2>
        <div class="gospel-vols">
          ${VOLUMES.map((v) => `<a class="filter-pill" href="${volumeUrl(v.path)}" target="_blank" rel="noopener noreferrer">${v.label}</a>`).join('')}
        </div>
      </section>

      <p class="gospel-tip">${icon('idea')}<span>En tus notas, escribe una referencia como <b>Juan 3:16</b> seguida de un espacio y se convertirá en un enlace al versículo. Para un himno, un discurso o la cita de un líder, usa el botón de enlace del editor y pega el enlace que copias en la app con <b>Compartir → Copiar enlace</b>.</span></p>
    </div>`;

  if (hadFocus) {
    const input = view.querySelector('[data-gospel-search] input');
    input.focus();
    input.setSelectionRange(typed.length, typed.length);
  }
}
