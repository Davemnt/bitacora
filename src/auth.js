// Inicio de sesión con Google. Se pide una vez por dispositivo; después la sesión queda guardada
// y en el día a día solo se usa el PIN. Las reglas de Firestore solo dejan entrar a la cuenta dueña.

import {
  getAuth, GoogleAuthProvider, signInWithPopup, signInWithRedirect, getRedirectResult, onAuthStateChanged, signOut as fbSignOut,
} from 'https://www.gstatic.com/firebasejs/10.8.0/firebase-auth.js';
import { app, checkOwner, forgetOwner } from './store.js';
import { markLeaving } from './gospel.js';

const auth = getAuth(app);
auth.languageCode = 'es';

export const currentUser = () => auth.currentUser;

/** Espera a saber si hay una sesión guardada en este dispositivo. */
function initialUser() {
  return new Promise((resolve) => {
    const off = onAuthStateChanged(auth, (u) => {
      off();
      resolve(u);
    });
  });
}

const GOOGLE_ICON = `<svg viewBox="0 0 48 48" aria-hidden="true"><path fill="#FFC107" d="M43.6 20.5H42V20H24v8h11.3C33.7 32.7 29.2 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.3-.1-2.4-.4-3.5z"/><path fill="#FF3D00" d="m6.3 14.7 6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z"/><path fill="#4CAF50" d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35.1 26.7 36 24 36c-5.2 0-9.6-3.3-11.3-8l-6.5 5C9.5 39.6 16.2 44 24 44z"/><path fill="#1976D2" d="M43.6 20.5H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 5.2C37 39.2 44 34 44 24c0-1.3-.1-2.4-.4-3.5z"/></svg>`;

/**
 * Muestra «Entrar con Google» en la pantalla de bloqueo y resuelve con la cuenta dueña.
 * Si ya hay una sesión de la cuenta dueña en este dispositivo, resuelve enseguida sin mostrar nada.
 */
export async function ensureSignedIn() {
  // Vuelta de un inicio de sesión por redirección (cuando el navegador bloqueó la ventana)
  await getRedirectResult(auth).catch((err) => console.warn('Redirección de Google', err));
  let user = await initialUser();
  let notice = '';
  while (true) {
    if (user) {
      try {
        const who = await checkOwner(user);
        if (who === 'owner') {
          restoreLock();
          return user;
        }
        notice = `Esta Bitácora pertenece a otra cuenta. ${user.email ? `Entraste como ${user.email}.` : ''}`;
        await signOut({ reload: false });
      } catch (err) {
        console.error(err);
        notice = navigator.onLine ? 'No se pudo comprobar tu cuenta. Inténtalo de nuevo.' : 'Sin conexión. Conéctate a internet para entrar por primera vez.';
      }
    }
    user = await signInScreen(notice);
  }
}

function signInScreen(notice) {
  const lock = document.getElementById('lock');
  const card = lock.querySelector('.lock-card');
  document.documentElement.removeAttribute('data-boot');
  document.getElementById('app').hidden = true;
  lock.hidden = false;
  document.getElementById('lockDate').textContent = new Date().toLocaleDateString('es', { weekday: 'long', day: 'numeric', month: 'long' });
  card.classList.add('signin');
  document.getElementById('lockSub').textContent = 'Entra con tu cuenta de Google para abrir tu Bitácora en este dispositivo.';
  const error = document.getElementById('lockError');
  error.textContent = notice || '';

  let box = card.querySelector('.signin-box');
  if (!box) {
    box = document.createElement('div');
    box.className = 'signin-box';
    box.innerHTML = `
      <button class="google-btn" type="button">${GOOGLE_ICON}<span>Entrar con Google</span></button>
      <p class="signin-note">Solo se pide la primera vez. Después abres la app con tu PIN de siempre.</p>`;
    card.appendChild(box);
  }
  const btn = box.querySelector('.google-btn');
  btn.disabled = false;

  return new Promise((resolve) => {
    btn.onclick = async () => {
      btn.disabled = true;
      error.textContent = '';
      const provider = new GoogleAuthProvider();
      provider.setCustomParameters({ prompt: 'select_account' });
      try {
        markLeaving();
        const cred = await signInWithPopup(auth, provider);
        resolve(cred.user);
      } catch (err) {
        if (err?.code === 'auth/popup-blocked' || err?.code === 'auth/operation-not-supported-in-this-environment') {
          return signInWithRedirect(auth, provider);
        }
        btn.disabled = false;
        if (err?.code === 'auth/popup-closed-by-user' || err?.code === 'auth/cancelled-popup-request') return;
        console.error(err);
        error.textContent = err?.code === 'auth/network-request-failed' ? 'Sin conexión. Revisa tu internet e inténtalo de nuevo.' : 'No se pudo entrar con Google. Inténtalo de nuevo.';
      }
    };
  });
}

/** Deja la pantalla de bloqueo como estaba, para el PIN. */
function restoreLock() {
  const card = document.querySelector('#lock .lock-card');
  card.classList.remove('signin');
  card.querySelector('.signin-box')?.remove();
  document.getElementById('lockError').textContent = '';
}

export async function signOut({ reload = true } = {}) {
  forgetOwner();
  sessionStorage.removeItem('bitacora_unlocked');
  await fbSignOut(auth).catch(console.error);
  if (reload) location.reload();
}
