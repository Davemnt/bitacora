// Cifrado de la sección Privado: AES-GCM de 256 bits con una clave derivada del código (PBKDF2-SHA-256).
// La clave solo vive en memoria mientras la sección está abierta; nunca se guarda ni se sube.

const ITERATIONS = 600_000;
const CHECK_TEXT = 'bitacora-privado-ok';
const enc = new TextEncoder();
const dec = new TextDecoder();

let key = null;

// ---------- Base64 (por trozos, para adjuntos grandes) ----------

function toB64(bytes) {
  let bin = '';
  for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(bin);
}
function fromB64(text) {
  const bin = atob(text);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

async function deriveKey(code, salt, iterations) {
  const base = await crypto.subtle.importKey('raw', enc.encode(code), 'PBKDF2', false, ['deriveKey']);
  return crypto.subtle.deriveKey(
    { name: 'PBKDF2', hash: 'SHA-256', salt, iterations },
    base,
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt', 'decrypt'],
  );
}

async function encryptWith(k, value) {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const data = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, k, enc.encode(JSON.stringify(value)));
  return { iv: toB64(iv), data: toB64(new Uint8Array(data)) };
}

async function decryptWith(k, box) {
  const plain = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: fromB64(box.iv) }, k, fromB64(box.data));
  return JSON.parse(dec.decode(plain));
}

// ---------- API ----------

export const isOpen = () => !!key;

/** Crea la configuración del cofre para un código nuevo y lo deja abierto. */
export async function createVault(code) {
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const k = await deriveKey(code, salt, ITERATIONS);
  const config = { v: 1, salt: toB64(salt), iterations: ITERATIONS, check: await encryptWith(k, CHECK_TEXT) };
  key = k;
  return config;
}

/** Abre el cofre si el código es correcto. Devuelve true o false. */
export async function openVault(code, config) {
  try {
    const k = await deriveKey(code, fromB64(config.salt), config.iterations);
    if ((await decryptWith(k, config.check)) !== CHECK_TEXT) return false;
    key = k;
    return true;
  } catch {
    return false; // AES-GCM falla al descifrar con una clave incorrecta
  }
}

export function closeVault() {
  key = null;
}

/** Función de cifrado atada a la clave actual: sigue sirviendo aunque el cofre se cierre justo después. */
export function sealer() {
  const k = key;
  if (!k) throw new Error('La sección Privado está cerrada');
  return (value) => encryptWith(k, value);
}

export function decrypt(box) {
  if (!key) throw new Error('La sección Privado está cerrada');
  return decryptWith(key, box);
}
