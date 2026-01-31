/**
 * ========================================
 * APP-DEFINITIVA.JS - VERSIÓN COMPRA DEFINITIVA
 * ========================================
 * 
 * CARACTERÍSTICAS:
 * ✅ Solo requiere PIN (sin username)
 * ✅ Sincronización con Firestore
 * ✅ Sin vencimientos ni subscripciones
 * ✅ Interfaz simplificada color verde
 * ✅ Backup automático en la nube
 */

// =========================
// FIREBASE IMPORTS
// =========================
import { initializeApp } from "https://www.gstatic.com/firebasejs/10.8.0/firebase-app.js";
import { 
  getFirestore, 
  collection, 
  doc, 
  getDocs, 
  getDoc,
  setDoc, 
  updateDoc,
  deleteDoc,
  onSnapshot 
} from "https://www.gstatic.com/firebasejs/10.8.0/firebase-firestore.js";

// =========================
// CONFIGURACIÓN FIREBASE
// =========================
const firebaseConfig = {
  apiKey: "AIzaSyBURDTLh6yjCaRg6V2PhudIuOTg7OZE87k",
  authDomain: "diario-estudio.firebaseapp.com",
  projectId: "diario-estudio",
  storageBucket: "diario-estudio.firebasestorage.app",
  messagingSenderId: "571351197520",
  appId: "1:571351197520:web:d8641dd74d55b89ec86e55"
};

// Inicializar Firebase
const app = initializeApp(firebaseConfig);
const db = getFirestore(app);

// =========================
// CONFIGURACIÓN
// =========================

const STORAGE_KEYS = {
  notes: 'notesAppDefinitiva_notes',
  categories: 'notesAppDefinitiva_categories',
  pin: 'notesAppDefinitiva_pin',
  clientId: 'notesAppDefinitiva_clientId',
  theme: 'notesAppDefinitiva_theme',
  settings: 'notesAppDefinitiva_settings'
};

const DEFAULT_PIN = '1234';
let isLoggedIn = false;
let currentEditingNoteId = null;
let allNotes = [];
let allCategories = [];
let isSyncing = false;
let syncEnabled = true;

// =========================
// FUNCIONES DE UTILIDAD
// =========================

function loadFromLocal(key, defaultValue = null) {
  try {
    const item = localStorage.getItem(key);
    return item ? JSON.parse(item) : defaultValue;
  } catch (error) {
    console.error('Error loading from localStorage:', error);
    return defaultValue;
  }
}

function saveToLocal(key, data) {
  try {
    localStorage.setItem(key, JSON.stringify(data));
    return true;
  } catch (error) {
    console.error('Error saving to localStorage:', error);
    return false;
  }
}

function generateId() {
  return Date.now().toString(36) + Math.random().toString(36).substr(2);
}

function formatDate(date) {
  return new Date(date).toLocaleDateString('es-ES', {
    day: '2-digit',
    month: 'short',
    year: 'numeric'
  });
}

function showToast(message, type = 'info') {
  const toast = document.createElement('div');
  toast.className = 'toast';
  toast.textContent = message;
  
  const colors = {
    success: '#4CAF50',
    error: '#f44336',
    info: '#2196F3'
  };
  
  toast.style.cssText = `
    position: fixed;
    right: 24px;
    bottom: 24px;
    background: ${colors[type] || colors.info};
    color: white;
    padding: 16px 24px;
    border-radius: 12px;
    z-index: 3000;
    animation: slideInRight 0.3s ease;
    font-weight: 600;
  `;
  
  document.body.appendChild(toast);
  
  setTimeout(() => {
    toast.style.animation = 'slideOutRight 0.3s ease';
    setTimeout(() => document.body.removeChild(toast), 300);
  }, 3000);
}

// =========================
// FUNCIONES DE FIRESTORE
// =========================

async function syncNotesToFirestore() {
  if (!syncEnabled || isSyncing) return;
  
  try {
    isSyncing = true;
    updateSyncStatus('Sincronizando...');
    
    // Sincronizar cada nota
    for (const note of allNotes) {
      await setDoc(doc(db, 'notes', note.id), note);
    }
    
    updateSyncStatus('✅ Sincronizado');
    isSyncing = false;
    
    setTimeout(() => updateSyncStatus('☁️ En línea'), 2000);
  } catch (error) {
    console.error('Error sincronizando:', error);
    updateSyncStatus('⚠️ Error de sync');
    isSyncing = false;
  }
}

async function loadNotesFromFirestore() {
  if (!syncEnabled) return;
  
  try {
    updateSyncStatus('📥 Cargando...');
    
    const notesSnapshot = await getDocs(collection(db, 'notes'));
    const firestoreNotes = [];
    
    notesSnapshot.forEach((doc) => {
      firestoreNotes.push(doc.data());
    });
    
    if (firestoreNotes.length > 0) {
      // Merge con notas locales
      const localNotes = loadFromLocal(STORAGE_KEYS.notes, []);
      const mergedNotes = mergeNotes(localNotes, firestoreNotes);
      
      allNotes = mergedNotes;
      saveNotes();
      renderNotes();
      
      showToast('✅ Notas cargadas de la nube', 'success');
    }
    
    updateSyncStatus('☁️ En línea');
  } catch (error) {
    console.error('Error cargando de Firestore:', error);
    updateSyncStatus('⚠️ Modo local');
    // Cargar desde local si falla
    allNotes = loadFromLocal(STORAGE_KEYS.notes, []);
    renderNotes();
  }
}

function mergeNotes(localNotes, cloudNotes) {
  const notesMap = new Map();
  
  // Agregar notas locales
  localNotes.forEach(note => notesMap.set(note.id, note));
  
  // Agregar/actualizar con notas de la nube
  cloudNotes.forEach(note => {
    const existing = notesMap.get(note.id);
    if (!existing || new Date(note.updatedAt) > new Date(existing.updatedAt)) {
      notesMap.set(note.id, note);
    }
  });
  
  return Array.from(notesMap.values()).sort((a, b) => 
    new Date(b.updatedAt) - new Date(a.updatedAt)
  );
}

async function deleteNoteFromFirestore(noteId) {
  if (!syncEnabled) return;
  
  try {
    await deleteDoc(doc(db, 'notes', noteId));
  } catch (error) {
    console.error('Error eliminando de Firestore:', error);
  }
}

function updateSyncStatus(status) {
  const statusInfo = document.getElementById('statusInfo');
  if (statusInfo) {
    statusInfo.textContent = status;
  }
}

// =========================
// SISTEMA DE LOGIN
// =========================

function setupPinLogin() {
  const pinBtn = document.getElementById('pinBtn');
  const pinInput = document.getElementById('pinInput');
  const pinMsg = document.getElementById('pinMsg');
  
  if (pinBtn) {
    pinBtn.addEventListener('click', checkPin);
  }
  
  if (pinInput) {
    pinInput.addEventListener('keypress', (e) => {
      if (e.key === 'Enter') {
        checkPin();
      }
    });
    
    // Focus automático
    setTimeout(() => pinInput.focus(), 500);
  }
}

function checkPin() {
  const pinInput = document.getElementById('pinInput');
  const clientIdInput = document.getElementById('clientIdInput');
  const pinMsg = document.getElementById('pinMsg');
  
  const inputPin = pinInput.value.trim();
  const inputClientId = clientIdInput.value.trim();
  const storedPin = loadFromLocal(STORAGE_KEYS.pin, DEFAULT_PIN);
  
  if (inputPin === storedPin) {
    // Procesar ID de cliente
    if (inputClientId) {
      saveToLocal(STORAGE_KEYS.clientId, inputClientId);
      showToast(`🆔 ID Cliente ${inputClientId} registrado correctamente`, 'success');
    }
    
    // Actualizar display del ID
    updateClientIdDisplay();
    
    isLoggedIn = true;
    document.getElementById('pinScreen').style.display = 'none';
    document.getElementById('mainLayout').style.display = 'grid';
    
    showToast('🏆 Acceso concedido - Bienvenido a tu NotesApp Pro', 'success');
    
    // Inicializar la aplicación
    initApp();
  } else {
    pinMsg.style.display = 'block';
    pinMsg.textContent = 'PIN incorrecto. Inténtalo de nuevo.';
    pinMsg.style.color = '#f44336';
    pinInput.value = '';
    pinInput.focus();
  }
}

function logout() {
  isLoggedIn = false;
  document.getElementById('pinScreen').style.display = 'flex';
  document.getElementById('mainLayout').style.display = 'none';
  
  // Limpiar campos
  document.getElementById('pinInput').value = '';
  document.getElementById('pinMsg').style.display = 'none';
  
  showToast('Sesión cerrada correctamente', 'info');
}

// =========================
// GESTIÓN DE NOTAS
// =========================

function loadNotes() {
  // Intentar cargar desde Firestore primero
  if (syncEnabled) {
    loadNotesFromFirestore().catch(() => {
      // Si falla, cargar desde local
      allNotes = loadFromLocal(STORAGE_KEYS.notes, []);
      renderNotes();
    });
  } else {
    allNotes = loadFromLocal(STORAGE_KEYS.notes, []);
    renderNotes();
  }
}

function saveNotes() {
  const saved = saveToLocal(STORAGE_KEYS.notes, allNotes);
  
  // Sincronizar con Firestore en segundo plano
  if (saved && syncEnabled) {
    syncNotesToFirestore().catch(console.error);
  }
  
  return saved;
}

function createNote() {
  const title = document.getElementById('noteTitle').value.trim();
  const content = document.getElementById('noteContent').value.trim();
  const tags = document.getElementById('noteTags').value.trim();
  
  if (!title && !content) {
    showToast('Agrega un título o contenido para la nota', 'error');
    return;
  }
  
  const note = {
    id: generateId(),
    title: title || 'Sin título',
    content: content,
    tags: tags ? tags.split(',').map(tag => tag.trim()) : [],
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
    favorite: false
  };
  
  if (currentEditingNoteId) {
    // Editar nota existente
    const index = allNotes.findIndex(n => n.id === currentEditingNoteId);
    if (index !== -1) {
      note.id = currentEditingNoteId;
      note.createdAt = allNotes[index].createdAt;
      allNotes[index] = note;
      showToast('Nota actualizada correctamente', 'success');
    }
  } else {
    // Crear nueva nota
    allNotes.unshift(note);
    showToast('Nota creada correctamente', 'success');
  }
  
  saveNotes();
  renderNotes();
  closeNoteModal();
}

function editNote(noteId) {
  const note = allNotes.find(n => n.id === noteId);
  if (!note) return;
  
  currentEditingNoteId = noteId;
  
  document.getElementById('modalTitle').textContent = 'Editar nota';
  document.getElementById('noteTitle').value = note.title;
  document.getElementById('noteContent').value = note.content;
  document.getElementById('noteTags').value = note.tags.join(', ');
  
  openNoteModal();
}

function deleteNote(noteId) {
  if (confirm('¿Estás seguro de que quieres eliminar esta nota?')) {
    allNotes = allNotes.filter(n => n.id !== noteId);
    saveNotes();
    renderNotes();
    showToast('Nota eliminada', 'info');
    
    // Eliminar de Firestore
    deleteNoteFromFirestore(noteId).catch(console.error);
  }
}

function toggleFavorite(noteId) {
  const note = allNotes.find(n => n.id === noteId);
  if (note) {
    note.favorite = !note.favorite;
    saveNotes();
    renderNotes();
    showToast(note.favorite ? 'Agregada a favoritas' : 'Removida de favoritas', 'success');
  }
}

// =========================
// RENDERIZADO DE UI
// =========================

function renderNotes() {
  const container = document.getElementById('notesGrid');
  
  if (allNotes.length === 0) {
    container.innerHTML = `
      <div class="empty-state">
        <h3>¡Comienza a escribir!</h3>
        <p>Haz clic en "Nueva Nota" para empezar</p>
      </div>
    `;
    return;
  }
  
  container.innerHTML = allNotes.map(note => `
    <div class="card" onclick="editNote('${note.id}')">
      <div style="display:flex;justify-content:space-between;align-items:flex-start">
        <h4>${note.title}</h4>
        <div style="display:flex;gap:8px">
          <span onclick="event.stopPropagation();toggleFavorite('${note.id}')" 
                style="cursor:pointer;font-size:20px;${note.favorite ? 'filter:drop-shadow(0 2px 4px rgba(255,193,7,0.6))' : ''}"
                title="${note.favorite ? 'Quitar de favoritas' : 'Agregar a favoritas'}">
            ${note.favorite ? '⭐' : '☆'}
          </span>
          <span onclick="event.stopPropagation();deleteNote('${note.id}')" 
                style="cursor:pointer;font-size:18px;opacity:0.6;transition:all 0.3s ease" 
                onmouseover="this.style.opacity='1';this.style.color='#f44336'"
                onmouseout="this.style.opacity='0.6';this.style.color=''"
                title="Eliminar nota">
            🗑️
          </span>
        </div>
      </div>
      
      ${note.content ? `
        <div style="color:var(--text-secondary);line-height:1.5;display:-webkit-box;-webkit-line-clamp:3;-webkit-box-orient:vertical;overflow:hidden">
          ${note.content.substring(0, 150)}${note.content.length > 150 ? '...' : ''}
        </div>
      ` : ''}
      
      <div class="meta">
        <span>${formatDate(note.createdAt)}</span>
        <span>${note.tags.length > 0 ? `🏷️ ${note.tags.join(', ')}` : ''}</span>
      </div>
    </div>
  `).join('');
}

// =========================
// MODALES
// =========================

function openNoteModal() {
  document.getElementById('noteOverlay').classList.add('open');
  setTimeout(() => document.getElementById('noteTitle').focus(), 100);
}

function closeNoteModal() {
  document.getElementById('noteOverlay').classList.remove('open');
  
  // Limpiar campos
  document.getElementById('modalTitle').textContent = 'Nueva nota';
  document.getElementById('noteTitle').value = '';
  document.getElementById('noteContent').value = '';
  document.getElementById('noteTags').value = '';
  
  currentEditingNoteId = null;
}

// =========================
// BÚSQUEDA
// =========================

function setupSearch() {
  const searchInput = document.getElementById('search');
  
  if (searchInput) {
    searchInput.addEventListener('input', (e) => {
      const query = e.target.value.toLowerCase().trim();
      
      if (!query) {
        renderNotes();
        return;
      }
      
      const filtered = allNotes.filter(note => 
        note.title.toLowerCase().includes(query) ||
        note.content.toLowerCase().includes(query) ||
        note.tags.some(tag => tag.toLowerCase().includes(query))
      );
      
      renderFilteredNotes(filtered, `Resultados para: "${query}"`);
    });
  }
}

function renderFilteredNotes(notes, title) {
  const container = document.getElementById('notesGrid');
  document.getElementById('currentTitle').textContent = title;
  
  if (notes.length === 0) {
    container.innerHTML = `
      <div class="empty-state">
        <h3>Sin resultados</h3>
        <p>No se encontraron notas que coincidan con la búsqueda</p>
      </div>
    `;
    return;
  }
  
  // Usar la misma lógica de renderizado pero con notas filtradas
  const originalNotes = allNotes;
  allNotes = notes;
  renderNotes();
  allNotes = originalNotes;
}

// =========================
// TEMA OSCURO/CLARO
// =========================

function setupTheme() {
  const themeBtn = document.getElementById('themeBtn');
  const currentTheme = loadFromLocal(STORAGE_KEYS.theme, 'light');
  
  document.body.setAttribute('data-theme', currentTheme);
  themeBtn.textContent = currentTheme === 'dark' ? '☀️' : '🌙';
  
  themeBtn.addEventListener('click', () => {
    const newTheme = document.body.getAttribute('data-theme') === 'dark' ? 'light' : 'dark';
    document.body.setAttribute('data-theme', newTheme);
    themeBtn.textContent = newTheme === 'dark' ? '☀️' : '🌙';
    saveToLocal(STORAGE_KEYS.theme, newTheme);
  });
}

// =========================
// FILTROS
// =========================

function showFavorites() {
  const favorites = allNotes.filter(note => note.favorite);
  renderFilteredNotes(favorites, '⭐ Notas Favoritas');
}

function showAllNotes() {
  document.getElementById('currentTitle').textContent = '📝 Mis Notas';
  document.getElementById('search').value = '';
  renderNotes();
}

// =========================
// INICIALIZACIÓN
// =========================

function initApp() {
  console.log('🏆 Inicializando NotesApp Pro - Versión Definitiva');
  
  // Cargar datos
  loadNotes();
  
  // Configurar búsqueda
  setupSearch();
  
  // Configurar tema
  setupTheme();
  
  // Event listeners de botones principales
  document.getElementById('btnNewNote').addEventListener('click', () => {
    currentEditingNoteId = null;
    document.getElementById('modalTitle').textContent = 'Nueva nota';
    openNoteModal();
  });
  
  document.getElementById('btnFavorites').addEventListener('click', showFavorites);
  
  document.getElementById('saveNoteBtn').addEventListener('click', createNote);
  document.getElementById('closeNoteBtn').addEventListener('click', closeNoteModal);
  
  document.getElementById('logoutBtn').addEventListener('click', logout);
  
  // Cerrar modal con Escape
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      closeNoteModal();
    }
  });
  
  // Cerrar modal clickeando afuera
  document.getElementById('noteOverlay').addEventListener('click', (e) => {
    if (e.target.id === 'noteOverlay') {
      closeNoteModal();
    }
  });
  
  console.log('✅ NotesApp Pro inicializada correctamente');
}

// =========================
// INICIO
// =========================

document.addEventListener('DOMContentLoaded', () => {
  console.log('📱 DOM cargado - NotesApp Pro Definitiva');
  
  // Configurar login
  setupPinLogin();
  
  console.log('🔐 Sistema de login configurado');
});

// =========================
// SISTEMA DE ID DE CLIENTE
// =========================

function updateClientIdDisplay() {
  const clientId = loadFromLocal(STORAGE_KEYS.clientId, null);
  const clientIdText = document.getElementById('clientIdText');
  
  if (clientIdText) {
    if (clientId) {
      clientIdText.textContent = clientId;
    } else {
      clientIdText.textContent = 'No configurado';
    }
  }
}

function generateClientId() {
  // Generar ID único: LETRA + 6 dígitos + AÑO
  const letters = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';
  const letter = letters[Math.floor(Math.random() * letters.length)];
  const numbers = Math.floor(100000 + Math.random() * 900000);
  const year = new Date().getFullYear().toString().slice(-2);
  
  return `${letter}${numbers}${year}`;
}

function showClientInfo() {
  const clientId = loadFromLocal(STORAGE_KEYS.clientId, null);
  const createdDate = loadFromLocal(STORAGE_KEYS.settings, {}).createdDate || new Date().toISOString();
  
  alert(`📋 INFORMACIÓN DE LICENCIA
  
🆔 ID Cliente: ${clientId || 'No configurado'}
📅 Activado: ${new Date(createdDate).toLocaleDateString('es-ES')}
🏆 Tipo: Compra Definitiva
✅ Estado: Activo (sin vencimiento)

Esta aplicación es suya de por vida.`);
}

// Funciones globales para HTML
window.editNote = editNote;
window.deleteNote = deleteNote;
window.toggleFavorite = toggleFavorite;
window.showClientInfo = showClientInfo;