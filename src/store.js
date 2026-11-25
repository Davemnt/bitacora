// Datos: entradas y cuadernos sincronizados con Firestore en tiempo real.
// Se reutilizan las colecciones existentes (`notes`, `categories`, `config`) para conservar
// las notas creadas con la versión anterior.

import { initializeApp } from 'https://www.gstatic.com/firebasejs/10.8.0/firebase-app.js';
import {
  initializeFirestore,
  persistentLocalCache,
  persistentMultipleTabManager,
  memoryLocalCache,
  collection,
  doc,
  getDoc,
  setDoc,
  deleteDoc,
  onSnapshot,
} from 'https://www.gstatic.com/firebasejs/10.8.0/firebase-firestore.js';
import { dateKey, htmlToText, plainToHtml, countWords, uid, esc } from './util.js';
import * as vault from './vault.js';

const firebaseConfig = {
  apiKey: 'AIzaSyBURDTLh6yjCaRg6V2PhudIuOTg7OZE87k',
  authDomain: 'diario-estudio.firebaseapp.com',
  projectId: 'diario-estudio',
  storageBucket: 'diario-estudio.firebasestorage.app',
  messagingSenderId: '571351197520',
  appId: '1:571351197520:web:d8641dd74d55b89ec86e55',
};

export const app = initializeApp(firebaseConfig);
let db;
try {
  db = initializeFirestore(app, { localCache: persistentLocalCache({ tabManager: persistentMultipleTabManager() }) });
} catch (err) {
  console.warn('Caché persistente no disponible, usando memoria', err);
  db = initializeFirestore(app, { localCache: memoryLocalCache() });
}

export const MAX_DOC_BYTES = 1_000_000; // límite de Firestore por documento (~1 MiB)

const NOTEBOOK_COLORS = ['#b4552d', '#3f7d5c', '#4a6fa5', '#8a5a9e', '#b8892a', '#5c8a8a', '#a34a5e', '#6b6b4a'];

const LEGACY_NOTES_KEY = 'notesAppDefinitiva_notes';
const MIGRATED_KEY = 'bitacora_localMigrated';

const state = {
  entries: [],
  notebooks: [],
  ready: false,
  status: 'connecting', // connecting | synced | saving | offline | error
  // Sección Privado: sus entradas nunca entran en `entries`, así no aparecen en otras vistas
  privateEntries: [], // descifradas; solo mientras está abierta
  privateCount: 0,
  privateOpen: false,
};
const listeners = new Set();

export function subscribe(fn) {
  listeners.add(fn);
  return () => listeners.delete(fn);
}
function emit() {
  listeners.forEach((fn) => fn(state));
}
export const getState = () => state;

// ---------- Normalización ----------

export const TYPES = ['journal', 'note', 'meeting', 'idea', 'clip', 'list', 'link', 'custom'];
export const PRIVATE = 'private';

function normalizeEntry(d) {
  const createdAt = d.createdAt || new Date().toISOString();
  const html = d.html ?? plainToHtml(d.content || '', d.links || []);
  const content = d.html != null ? d.content ?? htmlToText(html) : d.content || '';
  const source = d.source || {};
  return {
    id: d.id,
    // Las notas de la versión anterior no tienen tipo: se tratan como notas de estudio
    type: TYPES.includes(d.type) || d.type === PRIVATE ? d.type : 'note',
    from: d.from || '', // tipo que tenía una entrada antes de pasar al Diario personal
    title: d.title === 'Sin titulo' ? '' : d.title || '',
    html,
    content,
    date: d.date || dateKey(new Date(createdAt)),
    mood: Number(d.mood) || 0,
    category: d.category || '',
    tags: Array.isArray(d.tags) ? d.tags : [],
    attachments: Array.isArray(d.attachments) ? d.attachments : [],
    favorite: !!d.favorite,
    pinned: !!d.pinned,
    items: Array.isArray(d.items) ? d.items : [],
    source: { author: source.author || '', work: source.work || '', url: source.url || '' },
    url: d.url || '',
    read: !!d.read,
    createdAt,
    updatedAt: d.updatedAt || createdAt,
    words: d.words ?? countWords(content),
  };
}

function normalizeNotebook(d, i) {
  return {
    id: d.id,
    name: d.name || 'Sin nombre',
    kind: ['meeting', 'space'].includes(d.kind) ? d.kind : 'subject', // materia, grupo de reuniones o categoría propia
    color: d.color || NOTEBOOK_COLORS[i % NOTEBOOK_COLORS.length],
    icon: d.icon || '',
    createdAt: d.createdAt || '',
  };
}

function sortEntries(list) {
  return list.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
}

// ---------- Suscripción ----------

let started = false;

export function start() {
  if (started) return;
  started = true;

  onSnapshot(
    collection(db, 'notes'),
    { includeMetadataChanges: true },
    (snap) => {
      const plain = [];
      privateDocs.clear();
      snap.docs.forEach((s) => {
        const d = { id: s.id, ...s.data() };
        if (d.type === PRIVATE) privateDocs.set(d.id, d);
        else plain.push(normalizeEntry(d));
      });
      state.entries = sortEntries(plain);
      state.privateCount = privateDocs.size;
      state.ready = true;
      updateStatus(snap.metadata);
      if (!snap.metadata.fromCache) migrateLegacyLocalNotes();
      emit();
      if (vault.isOpen()) refreshPrivate();
    },
    (err) => {
      console.error(err);
      state.status = 'error';
      state.ready = true;
      emit();
    },
  );

  onSnapshot(collection(db, 'categories'), (snap) => {
    state.notebooks = snap.docs
      .map((s) => ({ id: s.id, ...s.data() }))
      .sort((a, b) => (a.createdAt || '').localeCompare(b.createdAt || '') || a.name.localeCompare(b.name))
      .map(normalizeNotebook);
    emit();
  });

  window.addEventListener('online', () => { state.status = 'saving'; emit(); });
  window.addEventListener('offline', () => { state.status = 'offline'; emit(); });
}

function updateStatus(meta) {
  if (!navigator.onLine) state.status = 'offline';
  else if (meta.hasPendingWrites) state.status = 'saving';
  else if (meta.fromCache) state.status = state.status === 'synced' ? 'synced' : 'connecting';
  else state.status = 'synced';
}

/** Sube una vez las notas que la versión anterior guardó solo en este navegador. */
async function migrateLegacyLocalNotes() {
  if (localStorage.getItem(MIGRATED_KEY)) return;
  localStorage.setItem(MIGRATED_KEY, '1');
  let local;
  try {
    local = JSON.parse(localStorage.getItem(LEGACY_NOTES_KEY) || '[]');
  } catch {
    return;
  }
  const byId = new Map(state.entries.map((e) => [e.id, e]));
  for (const note of local) {
    if (!note?.id) continue;
    const cloud = byId.get(note.id);
    if (!cloud || new Date(note.updatedAt) > new Date(cloud.updatedAt)) {
      setDoc(doc(db, 'notes', note.id), note).catch(console.error);
    }
  }
}

// ---------- Entradas ----------

export function getEntry(id) {
  return state.entries.find((e) => e.id === id) || state.privateEntries.find((e) => e.id === id);
}

export function newEntry(type = 'note', fields = {}) {
  const now = new Date().toISOString();
  return {
    id: uid(), type, title: '', html: '', content: '', date: dateKey(), mood: 0, category: '', tags: [], attachments: [],
    favorite: false, pinned: false, items: [], source: { author: '', work: '', url: '' }, url: '', read: false,
    createdAt: now, updatedAt: now, words: 0, ...fields,
  };
}

export function entryToDoc(entry) {
  const content = [entry.items.map((i) => i.text).join('\n'), htmlToText(entry.html)].filter((x) => x.trim()).join('\n');
  return {
    id: entry.id,
    type: entry.type,
    title: entry.title.trim(),
    html: entry.html,
    content,
    words: countWords(content),
    date: entry.date,
    mood: entry.mood || 0,
    category: entry.category || '',
    tags: entry.tags,
    links: [],
    attachments: entry.attachments,
    favorite: !!entry.favorite,
    pinned: !!entry.pinned,
    items: entry.items.filter((i) => i.text.trim() || i.done).map((i) => ({ id: i.id, text: i.text, done: !!i.done })),
    source: entry.source,
    url: entry.url.trim(),
    read: !!entry.read,
    createdAt: entry.createdAt,
    updatedAt: new Date().toISOString(),
  };
}

export function docSize(data) {
  return new Blob([JSON.stringify(data)]).size;
}

/** Guarda una entrada. Devuelve el documento escrito; lanza si excede el límite de tamaño. */
export function saveEntry(entry) {
  const data = entryToDoc(entry);
  if (entry.type === PRIVATE) return savePrivate({ ...data, from: entry.from || '' });
  if (docSize(data) > MAX_DOC_BYTES) {
    const err = new Error('La entrada supera 1 MB. Quita alguna foto o archivo.');
    err.code = 'too-large';
    throw err;
  }
  setDoc(doc(db, 'notes', entry.id), data).catch(onWriteError);
  return data;
}

export function patchEntry(id, fields) {
  const e = getEntry(id);
  if (!e) return;
  saveEntry({ ...e, ...fields });
}

export function deleteEntry(id) {
  decrypted.delete(id);
  return deleteDoc(doc(db, 'notes', id)).catch(onWriteError);
}

// ---------- Privado (cifrado) ----------

const privateDocs = new Map(); // id → documento cifrado tal como está en Firestore
const decrypted = new Map(); // id → { iv, entry }; caché para no descifrar dos veces lo mismo
const privateWrites = new Map(); // id → promesa; mantiene el orden de las escrituras de cada entrada
const VAULT_DOC = () => doc(db, 'config', 'privateVault');

export const isPrivateId = (id) => privateDocs.has(id);

function sortPrivate(list) {
  return list.sort((a, b) => b.date.localeCompare(a.date) || b.createdAt.localeCompare(a.createdAt));
}

/** Descifra las entradas privadas nuevas o cambiadas. */
async function refreshPrivate() {
  const out = [];
  for (const d of [...privateDocs.values()]) {
    let cached = decrypted.get(d.id);
    if (!cached || cached.iv !== d.enc?.iv) {
      try {
        const fields = await vault.decrypt(d.enc);
        cached = { iv: d.enc.iv, entry: normalizeEntry({ ...fields, id: d.id, type: PRIVATE, createdAt: d.createdAt, updatedAt: d.updatedAt }) };
        decrypted.set(d.id, cached);
      } catch (err) {
        if (!vault.isOpen()) return; // se cerró mientras descifraba
        console.error('No se pudo descifrar la entrada privada', d.id, err);
        continue;
      }
    }
    out.push(cached.entry);
  }
  if (!vault.isOpen()) return;
  state.privateEntries = sortPrivate(out);
  emit();
}

function savePrivate(data) {
  const { id, createdAt, updatedAt, title, html, content, words, date, mood, tags, attachments, from } = data;
  const payload = { title, html, content, words, date, mood, tags, attachments, from };
  // El texto cifrado en base64 ocupa alrededor de 1,34 veces el original
  if (docSize(payload) * 1.34 + 2000 > MAX_DOC_BYTES) {
    const err = new Error('La entrada supera 1 MB. Quita alguna foto o archivo.');
    err.code = 'too-large';
    throw err;
  }
  if (!vault.isOpen()) throw new Error('La sección Privado está cerrada. Ábrela para guardar.');
  const seal = vault.sealer();
  const prev = privateWrites.get(id) || Promise.resolve();
  const next = prev
    .then(async () => {
      const box = await seal(payload);
      // Sin await: Firestore aplica el cambio localmente al instante y lo sube cuando hay conexión
      setDoc(doc(db, 'notes', id), { id, type: PRIVATE, enc: box, createdAt, updatedAt }).catch(onWriteError);
    })
    .catch(onWriteError);
  privateWrites.set(id, next);
  return data;
}

/** Configuración del cofre (sal y verificador). Lanza si no se puede consultar. */
export async function fetchVaultConfig(timeoutMs = 6000) {
  const timeout = new Promise((_, rej) => setTimeout(() => rej(new Error('timeout')), timeoutMs));
  const snap = await Promise.race([getDoc(VAULT_DOC()), timeout]);
  return snap.exists() ? snap.data() : null;
}

export async function setupPrivate(code) {
  const config = await vault.createVault(code);
  setDoc(VAULT_DOC(), { ...config, createdAt: new Date().toISOString() }).catch(onWriteError);
  state.privateOpen = true;
  emit();
  await refreshPrivate();
}

export async function unlockPrivate(code, config) {
  const ok = await vault.openVault(code, config);
  if (ok) {
    state.privateOpen = true;
    await refreshPrivate();
    emit();
  }
  return ok;
}

export function lockPrivate() {
  vault.closeVault();
  decrypted.clear();
  state.privateEntries = [];
  state.privateOpen = false;
  emit();
}

/** Convierte cualquier entrada en una del Diario personal; listas, autores y enlaces pasan al texto. */
export function toPrivate(e) {
  if (e.type === PRIVATE) return e;
  let html = e.html;
  const items = e.items.filter((i) => i.text.trim());
  if (items.length) html = `<ul>${items.map((i) => `<li>${i.done ? '✓ ' : ''}${esc(i.text)}</li>`).join('')}</ul>${html}`;
  const author = [e.source.author, e.source.work].filter(Boolean).join(', ');
  const link = e.url || e.source.url;
  if (author || link) {
    html += `<p>${author ? '— ' + esc(author) : ''}${link ? ` <a href="${esc(link)}" target="_blank" rel="noopener noreferrer">${esc(link)}</a>` : ''}</p>`;
  }
  return {
    ...e, type: PRIVATE, from: e.type, html, items: [], url: '', category: '', favorite: false, pinned: false,
    source: { author: '', work: '', url: '' },
  };
}

/** Saca una entrada del Diario personal: vuelve a su tipo de texto original, sin cifrar. */
export function toPublic(e) {
  const back = ['journal', 'note', 'idea', 'clip'].includes(e.from) ? e.from : 'journal';
  return { ...e, type: back, from: '' };
}

/** Pasa al Diario personal todas las entradas del diario sin cifrar. Devuelve cuántas. */
export function moveJournalToPrivate() {
  const list = state.entries.filter((e) => e.type === 'journal');
  list.forEach((e) => saveEntry(toPrivate(e)));
  return list.length;
}

/** Copia de seguridad de lo privado: tal cual, cifrado. */
export async function privateBackup() {
  if (!privateDocs.size) return null;
  return { config: await fetchVaultConfig().catch(() => null), docs: [...privateDocs.values()] };
}

/** Restaura entradas privadas cifradas. Solo si usan el mismo cofre (o no hay ninguno todavía). */
export async function restorePrivate(backup) {
  if (!backup?.config?.salt || !Array.isArray(backup.docs)) return 0;
  const current = await fetchVaultConfig();
  if (current && current.salt !== backup.config.salt) {
    throw new Error('Las entradas privadas de la copia usan otro código y no se pueden mezclar con las actuales.');
  }
  if (!current) await setDoc(VAULT_DOC(), backup.config);
  let n = 0;
  for (const d of backup.docs) {
    if (d?.id && d.type === PRIVATE && d.enc?.iv) {
      setDoc(doc(db, 'notes', d.id), d).catch(onWriteError);
      n++;
    }
  }
  return n;
}

export function importEntries(list) {
  let n = 0;
  for (const raw of list) {
    if (!raw?.id) continue;
    const e = normalizeEntry(raw);
    try {
      const data = entryToDoc(e);
      data.updatedAt = e.updatedAt;
      setDoc(doc(db, 'notes', e.id), data).catch(onWriteError);
      n++;
    } catch (err) {
      console.warn('Entrada omitida', raw.id, err);
    }
  }
  return n;
}

let writeErrorHandler = (err) => console.error(err);
export function onWriteErrorHandler(fn) {
  writeErrorHandler = fn;
}
function onWriteError(err) {
  writeErrorHandler(err);
}

// ---------- Cuadernos ----------

export function saveNotebook(nb) {
  const data = {
    id: nb.id || uid(),
    name: nb.name.trim(),
    kind: ['meeting', 'space'].includes(nb.kind) ? nb.kind : 'subject',
    color: nb.color || NOTEBOOK_COLORS[state.notebooks.length % NOTEBOOK_COLORS.length],
    icon: nb.icon || '',
    createdAt: nb.createdAt || new Date().toISOString(),
  };
  setDoc(doc(db, 'categories', data.id), data).catch(onWriteError);
  return data;
}

export async function deleteNotebook(id) {
  for (const e of state.entries.filter((x) => x.category === id)) patchEntry(e.id, { category: '' });
  await deleteDoc(doc(db, 'categories', id)).catch(onWriteError);
}

export const subjects = () => state.notebooks.filter((n) => n.kind === 'subject');
export const customSpaces = () => state.notebooks.filter((n) => n.kind === 'space');
export const meetingGroups = () => state.notebooks.filter((n) => n.kind === 'meeting');

export function getNotebook(id) {
  return state.notebooks.find((n) => n.id === id);
}

export { NOTEBOOK_COLORS };

// ---------- PIN ----------

// ---------- Dueño ----------
// La primera cuenta de Google que entra queda como dueña de esta Bitácora (config/owner).
// Las reglas de Firestore solo dejan leer y escribir a esa cuenta, y nadie puede cambiar el dueño.

const OWNER_DOC = () => doc(db, 'config', 'owner');
const OWNER_KEY = 'bitacora_owner';

/** 'owner' si la cuenta es la dueña (o acaba de reclamar la Bitácora), 'other' si pertenece a otra cuenta. */
export async function checkOwner(user) {
  if (localStorage.getItem(OWNER_KEY) === user.uid) return 'owner';
  let snap;
  try {
    snap = await getDoc(OWNER_DOC());
  } catch (err) {
    // Con las reglas nuevas, leer el dueño de otra cuenta está prohibido
    if (err?.code === 'permission-denied') return 'other';
    throw err;
  }
  if (!snap.exists()) {
    await setDoc(OWNER_DOC(), { uid: user.uid, email: user.email || '', claimedAt: new Date().toISOString() });
  } else if (snap.data().uid !== user.uid) {
    return 'other';
  }
  localStorage.setItem(OWNER_KEY, user.uid);
  return 'owner';
}

export const forgetOwner = () => localStorage.removeItem(OWNER_KEY);

const PIN_DOC = () => doc(db, 'config', 'userPin');

export async function fetchPinRecord(timeoutMs = 5000) {
  const timeout = new Promise((_, rej) => setTimeout(() => rej(new Error('timeout')), timeoutMs));
  const snap = await Promise.race([getDoc(PIN_DOC()), timeout]);
  return snap.exists() ? snap.data() : null;
}

export function writePinRecord(record) {
  return setDoc(PIN_DOC(), { ...record, updatedAt: new Date().toISOString() });
}
