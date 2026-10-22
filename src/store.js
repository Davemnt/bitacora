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
import { dateKey, htmlToText, plainToHtml, countWords, uid } from './util.js';

const firebaseConfig = {
  apiKey: 'AIzaSyBURDTLh6yjCaRg6V2PhudIuOTg7OZE87k',
  authDomain: 'diario-estudio.firebaseapp.com',
  projectId: 'diario-estudio',
  storageBucket: 'diario-estudio.firebasestorage.app',
  messagingSenderId: '571351197520',
  appId: '1:571351197520:web:d8641dd74d55b89ec86e55',
};

const app = initializeApp(firebaseConfig);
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

export const TYPES = ['journal', 'note', 'idea', 'clip', 'list', 'link'];

function normalizeEntry(d) {
  const createdAt = d.createdAt || new Date().toISOString();
  const html = d.html ?? plainToHtml(d.content || '', d.links || []);
  const content = d.html != null ? d.content ?? htmlToText(html) : d.content || '';
  const source = d.source || {};
  return {
    id: d.id,
    // Las notas de la versión anterior no tienen tipo: se tratan como notas de estudio
    type: TYPES.includes(d.type) ? d.type : 'note',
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
      state.entries = sortEntries(snap.docs.map((s) => normalizeEntry({ id: s.id, ...s.data() })));
      state.ready = true;
      updateStatus(snap.metadata);
      if (!snap.metadata.fromCache) migrateLegacyLocalNotes();
      emit();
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
  return state.entries.find((e) => e.id === id);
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
  return deleteDoc(doc(db, 'notes', id)).catch(onWriteError);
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

export function getNotebook(id) {
  return state.notebooks.find((n) => n.id === id);
}

export { NOTEBOOK_COLORS };

// ---------- PIN ----------

const PIN_DOC = () => doc(db, 'config', 'userPin');

export async function fetchPinRecord(timeoutMs = 5000) {
  const timeout = new Promise((_, rej) => setTimeout(() => rej(new Error('timeout')), timeoutMs));
  const snap = await Promise.race([getDoc(PIN_DOC()), timeout]);
  return snap.exists() ? snap.data() : null;
}

export function writePinRecord(record) {
  return setDoc(PIN_DOC(), { ...record, updatedAt: new Date().toISOString() });
}
