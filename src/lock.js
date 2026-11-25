// Pantalla de bloqueo con PIN. El PIN se guarda como hash SHA-256, nunca en texto plano.

import { fetchPinRecord, writePinRecord } from './store.js';
import { icon } from './util.js';

const LOCAL_PIN_KEY = 'bitacora_pin';
const LEGACY_PIN_KEY = 'notesAppDefinitiva_pin';
const UNLOCK_KEY = 'bitacora_unlocked';
const LAST_ACTIVE_KEY = 'bitacora_lastActive';
const AUTOLOCK_KEY = 'bitacora_autolock'; // minutos sin actividad; 0 = nunca
const HIDE_LOCK_KEY = 'bitacora_hideLock'; // al salir de la app: 0 = al instante, n = tras n minutos, -1 = nunca

const MIN_LEN = 4;
const MAX_LEN = 8;

export async function hashPin(pin) {
  const bytes = new TextEncoder().encode(`bitacora:${pin}`);
  const digest = await crypto.subtle.digest('SHA-256', bytes);
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

function readLocal(key) {
  try {
    return JSON.parse(localStorage.getItem(key));
  } catch {
    return null;
  }
}

/** Obtiene el registro de PIN: nube primero, luego copia local, luego PIN de la versión anterior. */
async function resolvePinRecord() {
  let cloud = null;
  let cloudOk = true;
  try {
    cloud = await fetchPinRecord();
  } catch (err) {
    cloudOk = false;
    console.warn('No se pudo leer el PIN de la nube', err);
  }
  if (cloud?.pinHash) return { hash: cloud.pinHash, length: cloud.pinLength || null, upgrade: false };
  if (cloud?.pin) return { hash: await hashPin(cloud.pin), length: String(cloud.pin).length, upgrade: true };

  const local = readLocal(LOCAL_PIN_KEY);
  if (local?.hash) return { hash: local.hash, length: local.length || null, upgrade: !cloud };

  const legacy = readLocal(LEGACY_PIN_KEY);
  if (legacy) return { hash: await hashPin(String(legacy)), length: String(legacy).length, upgrade: true };

  // Sin conexión y sin copia local: no sabemos si ya existe un PIN, así que no ofrecemos crear uno.
  if (!cloudOk) return { offline: true };
  return null;
}

export async function savePin(pin) {
  const record = { pinHash: await hashPin(pin), pinLength: pin.length };
  localStorage.setItem(LOCAL_PIN_KEY, JSON.stringify({ hash: record.pinHash, length: record.pinLength }));
  localStorage.removeItem(LEGACY_PIN_KEY);
  await writePinRecord(record);
}

export async function verifyPin(pin) {
  const rec = await resolvePinRecord();
  return !!rec?.hash && rec.hash === (await hashPin(pin));
}

// ---------- Sesión ----------

export function getAutolock() {
  const v = localStorage.getItem(AUTOLOCK_KEY);
  return v === null ? 10 : Number(v);
}
export function setAutolock(min) {
  localStorage.setItem(AUTOLOCK_KEY, String(min));
}

// Antes, por defecto, se bloqueaba al instante al cambiar de pestaña o minimizar. Ahora el valor por
// defecto es «No bloquear» (sigue contando el bloqueo por inactividad), y se pasa una vez el valor viejo.
const HIDE_LOCK_V2 = 'bitacora_hideLock_v2';
export function getHideLock() {
  if (!localStorage.getItem(HIDE_LOCK_V2)) {
    if (localStorage.getItem(HIDE_LOCK_KEY) === '0') localStorage.setItem(HIDE_LOCK_KEY, '-1');
    localStorage.setItem(HIDE_LOCK_V2, '1');
  }
  const v = localStorage.getItem(HIDE_LOCK_KEY);
  return v === null ? -1 : Number(v);
}
export function setHideLock(min) {
  localStorage.setItem(HIDE_LOCK_KEY, String(min));
}

// La sesión vive en sessionStorage: se pierde al cerrar la pestaña o el navegador.
export function isUnlocked() {
  localStorage.removeItem('notesAppDefinitiva_isLoggedIn'); // sesiones de la versión anterior
  localStorage.removeItem(UNLOCK_KEY); // sesiones guardadas antes de este cambio
  if (sessionStorage.getItem(UNLOCK_KEY) !== '1') return false;
  const mins = getAutolock();
  const last = Number(localStorage.getItem(LAST_ACTIVE_KEY) || 0);
  return !(mins && last && Date.now() - last > mins * 60000);
}

/** Hay una sesión desbloqueada en esta pestaña (sin mirar la inactividad). */
export const hasSession = () => sessionStorage.getItem(UNLOCK_KEY) === '1';

export function markActive() {
  localStorage.setItem(LAST_ACTIVE_KEY, String(Date.now()));
}

export function lockSession() {
  sessionStorage.removeItem(UNLOCK_KEY);
  localStorage.removeItem(UNLOCK_KEY);
  localStorage.removeItem('notesAppDefinitiva_isLoggedIn');
}

// ---------- UI ----------

/**
 * Muestra la pantalla de bloqueo y resuelve cuando el usuario se desbloquea.
 * Si no existe ningún PIN, guía la creación de uno nuevo.
 */
export function showLock() {
  const lock = document.getElementById('lock');
  const dots = document.getElementById('pinDots');
  const sub = document.getElementById('lockSub');
  const error = document.getElementById('lockError');
  const keypad = document.getElementById('keypad');

  document.getElementById('lockDate').textContent = new Date().toLocaleDateString('es', { weekday: 'long', day: 'numeric', month: 'long' });
  lock.hidden = false;
  document.getElementById('app').hidden = true;

  return new Promise(async (resolve) => {
    let value = '';
    let busy = true;
    let mode = 'enter'; // enter | create | confirm
    let firstPin = '';
    let record = null;

    const keys = ['1', '2', '3', '4', '5', '6', '7', '8', '9', 'ok', '0', 'del'];
    keypad.innerHTML = keys
      .map((k) => {
        if (k === 'del') return `<button class="key key-fn" data-key="del" aria-label="Borrar">${icon('backspace')}</button>`;
        if (k === 'ok') return `<button class="key key-fn" data-key="ok" aria-label="Aceptar">${icon('check')}</button>`;
        return `<button class="key" data-key="${k}">${k}</button>`;
      })
      .join('');

    const render = () => {
      const len = Math.max(record?.length || (mode === 'enter' ? 4 : MIN_LEN), value.length);
      dots.innerHTML = Array.from({ length: Math.min(len, MAX_LEN) }, (_, i) => `<span class="${i < value.length ? 'on' : ''}"></span>`).join('');
    };

    const setError = (msg) => {
      error.textContent = msg;
      if (msg) {
        dots.classList.remove('shake');
        void dots.offsetWidth;
        dots.classList.add('shake');
      }
    };

    const unlock = async () => {
      sessionStorage.setItem(UNLOCK_KEY, '1');
      markActive();
      cleanup();
      lock.classList.add('leaving');
      setTimeout(() => {
        lock.hidden = true;
        lock.classList.remove('leaving');
      }, 280);
      resolve();
    };

    const submit = async () => {
      if (busy) return;
      if (value.length < MIN_LEN) {
        setError(`El PIN debe tener al menos ${MIN_LEN} dígitos`);
        return;
      }
      busy = true;
      if (mode === 'enter') {
        const ok = (await hashPin(value)) === record.hash;
        if (ok) {
          if (record.upgrade) savePin(value).catch(console.error);
          else localStorage.setItem(LOCAL_PIN_KEY, JSON.stringify({ hash: record.hash, length: value.length }));
          return unlock();
        }
        setError('PIN incorrecto');
      } else if (mode === 'create') {
        firstPin = value;
        mode = 'confirm';
        sub.textContent = 'Repite el PIN para confirmarlo';
        setError('');
      } else if (mode === 'confirm') {
        if (value === firstPin) {
          try {
            await savePin(value);
          } catch (err) {
            console.error(err);
          }
          return unlock();
        }
        mode = 'create';
        sub.textContent = 'Crea un PIN de 4 a 8 dígitos';
        setError('Los PIN no coinciden. Inténtalo de nuevo');
      }
      value = '';
      busy = false;
      render();
    };

    const press = (k) => {
      if (busy) return;
      if (k === 'del') value = value.slice(0, -1);
      else if (k === 'ok') return submit();
      else if (value.length < MAX_LEN) value += k;
      if (error.textContent && k !== 'del') setError('');
      render();
      if (mode === 'enter' && record?.length && value.length === record.length) submit();
    };

    const onClick = (e) => {
      const b = e.target.closest('[data-key]');
      if (b) press(b.dataset.key);
    };
    const onKey = (e) => {
      if (/^\d$/.test(e.key)) press(e.key);
      else if (e.key === 'Backspace') press('del');
      else if (e.key === 'Enter') press('ok');
      else return;
      e.preventDefault();
    };
    const cleanup = () => {
      keypad.removeEventListener('click', onClick);
      document.removeEventListener('keydown', onKey);
    };

    keypad.addEventListener('click', onClick);
    document.addEventListener('keydown', onKey);

    sub.textContent = 'Cargando…';
    setError('');
    render();
    record = await resolvePinRecord();
    while (record?.offline) {
      sub.textContent = 'Sin conexión';
      setError('Conéctate a internet para desbloquear este dispositivo por primera vez');
      await new Promise((r) => setTimeout(r, 4000));
      record = await resolvePinRecord();
    }
    setError('');
    if (!record) {
      mode = 'create';
      sub.textContent = 'Crea un PIN de 4 a 8 dígitos';
    } else {
      sub.textContent = 'Introduce tu PIN';
    }
    busy = false;
    render();
  });
}
