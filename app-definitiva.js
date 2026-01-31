/**
 * APP-DEFINITIVA.JS - VERSION COMPRA DEFINITIVA
 * NotesApp Pro - Sistema completo de gestion de notas
 */

// FIREBASE IMPORTS
import { initializeApp } from "https://www.gstatic.com/firebasejs/10.8.0/firebase-app.js";
import { 
  getFirestore, 
  collection, 
  doc, 
  getDocs, 
  setDoc, 
  deleteDoc 
} from "https://www.gstatic.com/firebasejs/10.8.0/firebase-firestore.js";

// CONFIGURACION FIREBASE
const firebaseConfig = {
  apiKey: "AIzaSyBURDTLh6yjCaRg6V2PhudIuOTg7OZE87k",
  authDomain: "diario-estudio.firebaseapp.com",
  projectId: "diario-estudio",
  storageBucket: "diario-estudio.firebasestorage.app",
  messagingSenderId: "571351197520",
  appId: "1:571351197520:web:d8641dd74d55b89ec86e55"
};

const app = initializeApp(firebaseConfig);
const db = getFirestore(app);

// CONFIGURACION
const STORAGE_KEYS = {
  notes: 'notesAppDefinitiva_notes',
  categories: 'notesAppDefinitiva_categories',
  pin: 'notesAppDefinitiva_pin',
  theme: 'notesAppDefinitiva_theme',
  isLoggedIn: 'notesAppDefinitiva_isLoggedIn'
};

const DEFAULT_CATEGORIES = [
  { id: 'cat1', name: 'Personal', icon: '🏠' },
  { id: 'cat2', name: 'Trabajo', icon: '💼' },
  { id: 'cat3', name: 'Ideas', icon: '💡' },
  { id: 'cat4', name: 'Estudio', icon: '📚' }
];

const DEFAULT_PIN = '1234';
const MAX_FILE_SIZE = 10 * 1024 * 1024; // 10MB
const SESSION_KEY = 'notesAppDefinitiva_session';

let isLoggedIn = false;
let currentEditingNoteId = null;
let currentFilter = 'all';
let allNotes = [];
let allCategories = [];
let isSyncing = false;
let syncEnabled = true;
let uploadedFiles = [];

// UTILIDADES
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

function formatBytes(bytes) {
  if (bytes === 0) return '0 Bytes';
  const k = 1024;
  const sizes = ['Bytes', 'KB', 'MB', 'GB'];
  const i = Math.floor(Math.log(bytes) / Math.log(k));
  return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + ' ' + sizes[i];
}

function showToast(message, type = 'info') {
  const toast = document.createElement('div');
  toast.textContent = message;
  
  const colors = {
    success: '#10b981',
    error: '#ef4444',
    info: '#6366f1'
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
    box-shadow: 0 4px 12px rgba(0,0,0,0.2);
  `;
  
  document.body.appendChild(toast);
  
  setTimeout(() => {
    toast.style.animation = 'slideOutRight 0.3s ease';
    setTimeout(() => document.body.removeChild(toast), 300);
  }, 3000);
}

function validateURL(url) {
  try {
    new URL(url);
    return true;
  } catch {
    return false;
  }
}

function sanitizeHTML(text) {
  const div = document.createElement('div');
  div.textContent = text;
  return div.innerHTML;
}

// FIRESTORE
async function syncNotesToFirestore() {
  if (!syncEnabled || isSyncing || allNotes.length === 0) return;
  
  try {
    isSyncing = true;
    updateSyncStatus('Sincronizando...');
    
    for (const note of allNotes) {
      await setDoc(doc(db, 'notes', note.id), note);
    }
    
    updateSyncStatus('Sincronizado');
    isSyncing = false;
    
    setTimeout(() => updateSyncStatus('En linea'), 2000);
  } catch (error) {
    console.error('Error sincronizando:', error);
    updateSyncStatus('Error de sync');
    isSyncing = false;
  }
}

async function loadNotesFromFirestore() {
  if (!syncEnabled) return;
  
  try {
    updateSyncStatus('Cargando...');
    
    const notesSnapshot = await getDocs(collection(db, 'notes'));
    const firestoreNotes = [];
    
    notesSnapshot.forEach((docSnap) => {
      firestoreNotes.push(docSnap.data());
    });
    
    if (firestoreNotes.length > 0) {
      const localNotes = loadFromLocal(STORAGE_KEYS.notes, []);
      const mergedNotes = mergeNotes(localNotes, firestoreNotes);
      
      allNotes = mergedNotes;
      saveNotes();
      renderNotes();
      
      showToast('Notas cargadas de la nube', 'success');
    }
    
    updateSyncStatus('En linea');
  } catch (error) {
    console.error('Error cargando de Firestore:', error);
    updateSyncStatus('Modo local');
    allNotes = loadFromLocal(STORAGE_KEYS.notes, []);
    renderNotes();
  }
}

async function syncCategoriesToFirestore() {
  if (!syncEnabled || allCategories.length === 0) return;
  
  try {
    for (const category of allCategories) {
      await setDoc(doc(db, 'categories', category.id), category);
    }
  } catch (error) {
    console.error('Error sincronizando categorias:', error);
  }
}

async function loadCategoriesFromFirestore() {
  if (!syncEnabled) return;
  
  try {
    const catSnapshot = await getDocs(collection(db, 'categories'));
    const firestoreCategories = [];
    
    catSnapshot.forEach((docSnap) => {
      firestoreCategories.push(docSnap.data());
    });
    
    if (firestoreCategories.length > 0) {
      allCategories = firestoreCategories;
      saveCategories();
    }
  } catch (error) {
    console.error('Error cargando categorias:', error);
  }
}

function mergeNotes(localNotes, cloudNotes) {
  const notesMap = new Map();
  
  localNotes.forEach(note => notesMap.set(note.id, note));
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

// SISTEMA DE LOGIN
async function loadPinFromFirestore() {
  if (!syncEnabled) return;
  
  try {
    const configSnapshot = await getDocs(collection(db, 'config'));
    let pinLoaded = false;
    
    configSnapshot.forEach((docSnap) => {
      if (docSnap.id === 'userPin') {
        const cloudPin = docSnap.data().pin;
        if (cloudPin) {
          const localPin = loadFromLocal(STORAGE_KEYS.pin, DEFAULT_PIN);
          if (cloudPin !== localPin) {
            saveToLocal(STORAGE_KEYS.pin, cloudPin);
            console.log('PIN sincronizado desde la nube:', cloudPin);
            pinLoaded = true;
          }
        }
      }
    });
    
    if (!pinLoaded) {
      console.log('No hay PIN en la nube, usando local');
    }
  } catch (error) {
    console.error('Error cargando PIN de Firestore:', error);
  }
}

async function syncPinToFirestore(pin) {
  if (!syncEnabled) return;
  
  try {
    await setDoc(doc(db, 'config', 'userPin'), { pin: pin, updatedAt: new Date().toISOString() });
    console.log('PIN sincronizado a la nube');
  } catch (error) {
    console.error('Error sincronizando PIN:', error);
  }
}

function setupPinLogin() {
  const pinBtn = document.getElementById('pinBtn');
  const pinInput = document.getElementById('pinInput');
  
  // Cargar PIN desde Firebase al iniciar
  loadPinFromFirestore().catch(console.error);
  
  if (pinBtn) {
    pinBtn.addEventListener('click', checkPin);
  }
  
  if (pinInput) {
    pinInput.addEventListener('keypress', (e) => {
      if (e.key === 'Enter') {
        checkPin();
      }
    });
    
    setTimeout(() => pinInput.focus(), 500);
  }
}

function checkPin() {
  const pinInput = document.getElementById('pinInput');
  const pinMsg = document.getElementById('pinMsg');
  
  const inputPin = pinInput.value.trim();
  const storedPin = loadFromLocal(STORAGE_KEYS.pin, DEFAULT_PIN);
  
  console.log('Verificando PIN...');
  
  if (inputPin === storedPin) {
    console.log('✅ PIN correcto, guardando sesión');
    isLoggedIn = true;
    localStorage.setItem('notesAppDefinitiva_isLoggedIn', 'true');
    sessionStorage.setItem(SESSION_KEY, 'true');
    
    console.log('localStorage después de login:', localStorage.getItem('notesAppDefinitiva_isLoggedIn'));
    
    document.getElementById('pinScreen').style.display = 'none';
    document.getElementById('mainLayout').style.display = 'grid';
    
    showToast('Acceso concedido - Bienvenido a NotesApp Pro', 'success');
    
    initApp();
  } else {
    console.log('❌ PIN incorrecto');
    pinMsg.style.display = 'block';
    pinMsg.innerHTML = 'PIN incorrecto.<br><small style="font-size:11px;font-weight:400">Primer acceso desde este dispositivo? Usa: <strong>1234</strong></small>';
    pinInput.value = '';
    pinInput.focus();
  }
}

function logout() {
  console.log('🚪 Cerrando sesión...');
  isLoggedIn = false;
  localStorage.setItem('notesAppDefinitiva_isLoggedIn', 'false');
  sessionStorage.removeItem(SESSION_KEY);
  
  console.log('localStorage después de logout:', localStorage.getItem('notesAppDefinitiva_isLoggedIn'));
  
  document.getElementById('pinScreen').style.display = 'flex';
  document.getElementById('mainLayout').style.display = 'none';
  
  document.getElementById('pinInput').value = '';
  document.getElementById('pinMsg').style.display = 'none';
  
  showToast('Sesion cerrada correctamente', 'info');
}

// CAMBIO DE PIN
function showChangePinModal() {
  document.getElementById('changePinOverlay').classList.add('open');
  document.getElementById('currentPin').value = '';
  document.getElementById('newPin').value = '';
  document.getElementById('confirmPin').value = '';
  document.getElementById('changePinMsg').style.display = 'none';
}

function changePin() {
  const currentPin = document.getElementById('currentPin').value.trim();
  const newPin = document.getElementById('newPin').value.trim();
  const confirmPin = document.getElementById('confirmPin').value.trim();
  const msgEl = document.getElementById('changePinMsg');
  
  const storedPin = loadFromLocal(STORAGE_KEYS.pin, DEFAULT_PIN);
  
  if (!currentPin || !newPin || !confirmPin) {
    msgEl.style.display = 'block';
    msgEl.textContent = 'Completa todos los campos';
    return;
  }
  
  if (currentPin !== storedPin) {
    msgEl.style.display = 'block';
    msgEl.textContent = 'PIN actual incorrecto';
    return;
  }
  
  if (newPin.length < 4) {
    msgEl.style.display = 'block';
    msgEl.textContent = 'El nuevo PIN debe tener al menos 4 digitos';
    return;
  }
  
  if (newPin !== confirmPin) {
    msgEl.style.display = 'block';
    msgEl.textContent = 'Los PINs nuevos no coinciden';
    return;
  }
  
  saveToLocal(STORAGE_KEYS.pin, newPin);
  syncPinToFirestore(newPin).catch(console.error);
  
  document.getElementById('changePinOverlay').classList.remove('open');
  showToast('PIN actualizado y sincronizado en todos los dispositivos', 'success');
}

// GESTION DE CATEGORIAS
function loadCategories() {
  allCategories = loadFromLocal(STORAGE_KEYS.categories, DEFAULT_CATEGORIES);
  if (allCategories.length === 0) {
    allCategories = [...DEFAULT_CATEGORIES];
    saveCategories();
  }
  renderCategories();
  loadCategoriesFromFirestore().catch(console.error);
}

function saveCategories() {
  saveToLocal(STORAGE_KEYS.categories, allCategories);
  syncCategoriesToFirestore().catch(console.error);
}

function renderCategories() {
  const categoryList = document.getElementById('categoryList');
  const noteCategory = document.getElementById('noteCategory');
  
  if (!categoryList) return;
  
  const allItem = `
    <li class="cat-item ${currentFilter === 'all' ? 'active' : ''}" data-category="all" onclick="filterByCategory('all')">
      <span>📝 Todas</span>
      <span class="cat-count">${allNotes.length}</span>
    </li>
  `;
  
  const categoryItems = allCategories.map(cat => {
    const count = allNotes.filter(n => n.category === cat.id).length;
    return `
      <li class="cat-item ${currentFilter === cat.id ? 'active' : ''}" data-category="${cat.id}" onclick="filterByCategory('${cat.id}')">
        <span>${cat.icon} ${cat.name}</span>
        <div style="display:flex;align-items:center;gap:8px">
          <span class="cat-count">${count}</span>
          <div class="cat-actions">
            <button class="cat-btn" onclick="event.stopPropagation();deleteCategory('${cat.id}')" title="Eliminar">🗑️</button>
          </div>
        </div>
      </li>
    `;
  }).join('');
  
  categoryList.innerHTML = allItem + categoryItems;
  
  if (noteCategory) {
    noteCategory.innerHTML = `
      <option value="">Sin categoria</option>
      ${allCategories.map(cat => `
        <option value="${cat.id}">${cat.icon} ${cat.name}</option>
      `).join('')}
    `;
  }
}

function openCategoryModal() {
  document.getElementById('catModalTitle').textContent = 'Nueva Categoria';
  document.getElementById('catName').value = '';
  document.getElementById('catIcon').value = '';
  document.getElementById('categoryOverlay').classList.add('open');
  setTimeout(() => document.getElementById('catName').focus(), 100);
}

function saveCategory() {
  const name = document.getElementById('catName').value.trim();
  const icon = document.getElementById('catIcon').value.trim() || '📁';
  
  if (!name) {
    showToast('El nombre es obligatorio', 'error');
    return;
  }
  
  const newCategory = {
    id: generateId(),
    name,
    icon,
    createdAt: new Date().toISOString()
  };
  
  allCategories.push(newCategory);
  saveCategories();
  renderCategories();
  
  document.getElementById('categoryOverlay').classList.remove('open');
  showToast('Categoria creada', 'success');
}

function deleteCategory(catId) {
  if (confirm('Eliminar esta categoria? Las notas asociadas quedaran sin categoria.')) {
    allCategories = allCategories.filter(c => c.id !== catId);
    
    allNotes = allNotes.map(note => {
      if (note.category === catId) {
        note.category = '';
      }
      return note;
    });
    
    saveCategories();
    saveNotes();
    renderCategories();
    renderNotes();
    showToast('Categoria eliminada', 'info');
  }
}

// GESTION DE NOTAS
function loadNotes() {
  if (syncEnabled) {
    loadNotesFromFirestore().catch(() => {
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
  
  if (saved && syncEnabled) {
    syncNotesToFirestore().catch(console.error);
  }
  
  renderCategories();
  return saved;
}

function createNote() {
  const title = document.getElementById('noteTitle').value.trim();
  const content = document.getElementById('noteContent').value.trim();
  const tags = document.getElementById('noteTags').value.trim();
  const category = document.getElementById('noteCategory').value;
  const links = document.getElementById('noteLinks').value.trim();
  
  if (!title && !content) {
    showToast('Agrega un titulo o contenido', 'error');
    return;
  }
  
  const note = {
    id: currentEditingNoteId || generateId(),
    title: title || 'Sin titulo',
    content: content,
    category: category,
    tags: tags ? tags.split(',').map(tag => tag.trim()).filter(t => t) : [],
    links: links ? links.split(',').map(link => link.trim()).filter(validateURL) : [],
    attachments: uploadedFiles,
    createdAt: currentEditingNoteId ? 
      (allNotes.find(n => n.id === currentEditingNoteId)?.createdAt || new Date().toISOString()) : 
      new Date().toISOString(),
    updatedAt: new Date().toISOString(),
    favorite: currentEditingNoteId ? 
      (allNotes.find(n => n.id === currentEditingNoteId)?.favorite || false) : 
      false
  };
  
  if (currentEditingNoteId) {
    const index = allNotes.findIndex(n => n.id === currentEditingNoteId);
    if (index !== -1) {
      allNotes[index] = note;
      showToast('Nota actualizada', 'success');
    }
  } else {
    allNotes.unshift(note);
    showToast('Nota creada', 'success');
  }
  
  saveNotes();
  renderNotes();
  closeNoteModal();
}

function editNote(noteId) {
  const note = allNotes.find(n => n.id === noteId);
  if (!note) return;
  
  currentEditingNoteId = noteId;
  uploadedFiles = note.attachments || [];
  
  document.getElementById('modalTitle').textContent = 'Editar nota';
  document.getElementById('noteTitle').value = note.title;
  document.getElementById('noteContent').value = note.content;
  document.getElementById('noteCategory').value = note.category || '';
  document.getElementById('noteTags').value = note.tags.join(', ');
  document.getElementById('noteLinks').value = note.links ? note.links.join(', ') : '';
  
  renderFileList();
  openNoteModal();
}

function deleteNote(noteId) {
  if (confirm('Estas seguro de eliminar esta nota?')) {
    allNotes = allNotes.filter(n => n.id !== noteId);
    saveNotes();
    renderNotes();
    showToast('Nota eliminada', 'info');
    
    deleteNoteFromFirestore(noteId).catch(console.error);
  }
}

function toggleFavorite(noteId) {
  const note = allNotes.find(n => n.id === noteId);
  if (note) {
    note.favorite = !note.favorite;
    note.updatedAt = new Date().toISOString();
    saveNotes();
    renderNotes();
    showToast(note.favorite ? 'Agregada a favoritas' : 'Removida de favoritas', 'success');
  }
}

// GESTION DE ARCHIVOS
function setupFileUpload() {
  const fileInput = document.getElementById('noteFiles');
  
  if (fileInput) {
    fileInput.addEventListener('change', handleFileSelect);
  }
}

async function handleFileSelect(event) {
  const files = Array.from(event.target.files);
  
  for (const file of files) {
    if (file.size > MAX_FILE_SIZE) {
      showToast(`${file.name} excede los 10MB`, 'error');
      continue;
    }
    
    const base64 = await fileToBase64(file);
    
    uploadedFiles.push({
      id: generateId(),
      name: file.name,
      size: file.size,
      type: file.type,
      data: base64,
      uploadedAt: new Date().toISOString()
    });
  }
  
  renderFileList();
  showToast(`${files.length} archivo(s) agregado(s)`, 'success');
}

function fileToBase64(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.readAsDataURL(file);
    reader.onload = () => resolve(reader.result);
    reader.onerror = error => reject(error);
  });
}

function renderFileList() {
  const fileList = document.getElementById('fileList');
  if (!fileList || uploadedFiles.length === 0) {
    if (fileList) fileList.innerHTML = '';
    return;
  }
  
  fileList.innerHTML = uploadedFiles.map((file, index) => `
    <div class="file-item">
      <div style="display:flex;align-items:center;gap:8px">
        <span>${getFileIcon(file.type)}</span>
        <div>
          <div style="font-weight:600">${file.name}</div>
          <div style="font-size:11px;color:var(--text-muted)">${formatBytes(file.size)}</div>
        </div>
      </div>
      <button class="cat-btn" onclick="removeFile(${index})" title="Eliminar">🗑️</button>
    </div>
  `).join('');
}

function getFileIcon(type) {
  if (type.includes('pdf')) return '📄';
  if (type.includes('image')) return '🖼️';
  if (type.includes('text')) return '📝';
  if (type.includes('word')) return '📘';
  return '📎';
}

function removeFile(index) {
  uploadedFiles.splice(index, 1);
  renderFileList();
  showToast('Archivo eliminado', 'info');
}

// RENDERIZADO DE NOTAS
function renderNotes() {
  const container = document.getElementById('notesGrid');
  let notesToShow = allNotes;
  
  if (currentFilter !== 'all') {
    if (currentFilter === 'favorites') {
      notesToShow = allNotes.filter(n => n.favorite);
    } else if (currentFilter === 'withfiles') {
      notesToShow = allNotes.filter(n => n.attachments && n.attachments.length > 0);
    } else {
      notesToShow = allNotes.filter(n => n.category === currentFilter);
    }
  }
  
  if (notesToShow.length === 0) {
    container.innerHTML = `
      <div class="empty-state">
        <div style="font-size:64px;margin-bottom:16px">🔍</div>
        <h3>No hay notas aqui</h3>
        <p>${currentFilter === 'all' ? 'Crea tu primera nota para comenzar' : 'No hay notas en esta categoria'}</p>
      </div>
    `;
    return;
  }
  
  container.innerHTML = notesToShow.map(note => {
    const category = allCategories.find(c => c.id === note.category);
    const categoryBadge = category ? `<span class="card-tag">${category.icon} ${category.name}</span>` : '';
    const tags = note.tags.map(tag => `<span class="card-tag">🏷️ ${tag}</span>`).join('');
    const hasFiles = note.attachments && note.attachments.length > 0;
    const hasLinks = note.links && note.links.length > 0;
    
    return `
      <div class="card" onclick="editNote('${note.id}')">
        <div style="display:flex;justify-content:space-between;align-items:flex-start">
          <h4>${sanitizeHTML(note.title)}</h4>
          <div style="display:flex;gap:8px">
            <span onclick="event.stopPropagation();toggleFavorite('${note.id}')" 
                  style="cursor:pointer;font-size:20px;${note.favorite ? 'filter:drop-shadow(0 2px 4px rgba(255,193,7,0.6))' : ''}"
                  title="${note.favorite ? 'Quitar de favoritas' : 'Agregar a favoritas'}">
              ${note.favorite ? '⭐' : '☆'}
            </span>
            <span onclick="event.stopPropagation();deleteNote('${note.id}')" 
                  style="cursor:pointer;font-size:18px;opacity:0.6;transition:all 0.3s ease" 
                  onmouseover="this.style.opacity='1';this.style.color='#ef4444'"
                  onmouseout="this.style.opacity='0.6';this.style.color=''"
                  title="Eliminar">
              🗑️
            </span>
          </div>
        </div>
        
        ${note.content ? `
          <div style="color:var(--text-secondary);line-height:1.5;display:-webkit-box;-webkit-line-clamp:3;-webkit-box-orient:vertical;overflow:hidden">
            ${sanitizeHTML(note.content.substring(0, 150))}${note.content.length > 150 ? '...' : ''}
          </div>
        ` : ''}
        
        <div style="display:flex;gap:6px;flex-wrap:wrap">
          ${categoryBadge}
          ${tags}
        </div>
        
        ${hasFiles ? `
          <div class="card-attachment">
            📎 ${note.attachments.length} archivo(s) adjunto(s)
          </div>
        ` : ''}
        
        ${hasLinks ? `
          <div class="card-attachment">
            🔗 ${note.links.length} enlace(s)
          </div>
        ` : ''}
        
        <div class="meta" style="display:flex;flex-direction:column;gap:6px;padding-top:8px;border-top:1px solid var(--border-light)">
          <div style="display:flex;align-items:center;gap:8px;font-size:12px">
            <span style="color:var(--success);font-weight:700">📅 Creada:</span>
            <span style="font-weight:600">${formatDate(note.createdAt)}</span>
            <span style="color:var(--text-muted);font-size:11px">${new Date(note.createdAt).toLocaleTimeString('es-ES', {hour: '2-digit', minute: '2-digit'})}</span>
          </div>
          ${note.updatedAt !== note.createdAt ? `
            <div style="display:flex;align-items:center;gap:8px;font-size:12px">
              <span style="color:#f59e0b;font-weight:700">✏️ Editada:</span>
              <span style="font-weight:600">${formatDate(note.updatedAt)}</span>
              <span style="color:var(--text-muted);font-size:11px">${new Date(note.updatedAt).toLocaleTimeString('es-ES', {hour: '2-digit', minute: '2-digit'})}</span>
            </div>
          ` : ''}
        </div>
      </div>
    `;
  }).join('');
  
  updateTitleCount(notesToShow.length);
}

function updateTitleCount(count) {
  const currentTitle = document.getElementById('currentTitle');
  if (currentTitle) {
    const filterName = getFilterName(currentFilter);
    currentTitle.textContent = `${filterName} (${count})`;
  }
}

function getFilterName(filter) {
  if (filter === 'all') return '📝 Todas las Notas';
  if (filter === 'favorites') return '⭐ Favoritas';
  if (filter === 'withfiles') return '📎 Con Archivos';
  
  const category = allCategories.find(c => c.id === filter);
  return category ? `${category.icon} ${category.name}` : '📝 Notas';
}

// FILTROS Y BUSQUEDA
function filterByCategory(categoryId) {
  currentFilter = categoryId;
  renderCategories();
  renderNotes();
}

function showFavorites() {
  currentFilter = 'favorites';
  renderNotes();
}

function showWithFiles() {
  currentFilter = 'withfiles';
  renderNotes();
}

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
      
      renderFilteredNotes(filtered, `🔍 Busqueda: "${query}"`);
    });
  }
}

function renderFilteredNotes(notes, title) {
  const container = document.getElementById('notesGrid');
  document.getElementById('currentTitle').textContent = title;
  
  if (notes.length === 0) {
    container.innerHTML = `
      <div class="empty-state">
        <div style="font-size:64px;margin-bottom:16px">🔍</div>
        <h3>Sin resultados</h3>
        <p>No se encontraron notas que coincidan</p>
      </div>
    `;
    return;
  }
  
  const originalNotes = allNotes;
  allNotes = notes;
  renderNotes();
  allNotes = originalNotes;
}

// SISTEMA DE DIAGNOSTICO
function showDiagnostic() {
  const title = document.getElementById('noteTitle').value;
  const content = document.getElementById('noteContent').value;
  const tags = document.getElementById('noteTags').value;
  const links = document.getElementById('noteLinks').value;
  
  const noteData = {
    title,
    content,
    tags,
    links,
    attachments: uploadedFiles
  };
  
  const jsonString = JSON.stringify(noteData);
  const bytes = new Blob([jsonString]).size;
  const charCount = content.length;
  const fileCount = uploadedFiles.length;
  const maxSize = 1024 * 1024; // 1MB
  
  document.getElementById('diagSize').textContent = formatBytes(bytes);
  document.getElementById('diagChars').textContent = charCount.toLocaleString();
  document.getElementById('diagFiles').textContent = fileCount;
  
  const limitEl = document.getElementById('diagLimit');
  if (bytes < maxSize * 0.7) {
    limitEl.textContent = 'Dentro del limite';
    limitEl.className = 'size-ok';
  } else if (bytes < maxSize) {
    limitEl.textContent = 'Cerca del limite';
    limitEl.className = 'size-warning';
  } else {
    limitEl.textContent = 'Excede el limite';
    limitEl.className = 'size-error';
  }
  
  document.getElementById('diagnosticOverlay').classList.add('open');
}

// MODALES
function openNoteModal() {
  document.getElementById('noteOverlay').classList.add('open');
  setTimeout(() => document.getElementById('noteTitle').focus(), 100);
}

function closeNoteModal() {
  document.getElementById('noteOverlay').classList.remove('open');
  
  document.getElementById('modalTitle').textContent = 'Nueva nota';
  document.getElementById('noteTitle').value = '';
  document.getElementById('noteContent').value = '';
  document.getElementById('noteCategory').value = '';
  document.getElementById('noteTags').value = '';
  document.getElementById('noteLinks').value = '';
  document.getElementById('noteFiles').value = '';
  
  currentEditingNoteId = null;
  uploadedFiles = [];
  renderFileList();
}

// FUNCIONES DE FORMATO PARA TEXTAREA
function insertBulletList() {
  const textarea = document.getElementById('noteContent');
  const start = textarea.selectionStart;
  const end = textarea.selectionEnd;
  const text = textarea.value;
  const selectedText = text.substring(start, end);
  
  let formattedText;
  if (selectedText) {
    const lines = selectedText.split('\n');
    formattedText = lines.map(line => line.trim() ? `• ${line}` : line).join('\n');
  } else {
    formattedText = '• ';
  }
  
  textarea.value = text.substring(0, start) + formattedText + text.substring(end);
  textarea.focus();
  textarea.selectionStart = textarea.selectionEnd = start + formattedText.length;
}

function insertNumberedList() {
  const textarea = document.getElementById('noteContent');
  const start = textarea.selectionStart;
  const end = textarea.selectionEnd;
  const text = textarea.value;
  const selectedText = text.substring(start, end);
  
  let formattedText;
  if (selectedText) {
    const lines = selectedText.split('\n');
    formattedText = lines.map((line, index) => 
      line.trim() ? `${index + 1}. ${line}` : line
    ).join('\n');
  } else {
    formattedText = '1. ';
  }
  
  textarea.value = text.substring(0, start) + formattedText + text.substring(end);
  textarea.focus();
  textarea.selectionStart = textarea.selectionEnd = start + formattedText.length;
}

// TEMA OSCURO/CLARO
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

// MENU HAMBURGUESA
function setupMobileMenu() {
  const menuToggle = document.getElementById('menuToggle');
  const sidebar = document.getElementById('sidebar');
  const overlay = document.getElementById('sidebarOverlay');
  const closeSidebarBtn = document.getElementById('closeSidebarBtn');
  
  if (menuToggle && sidebar && overlay) {
    // Abrir/cerrar con botón hamburguesa
    menuToggle.addEventListener('click', (e) => {
      e.stopPropagation();
      const isOpen = sidebar.classList.contains('mobile-open');
      
      if (isOpen) {
        closeMobileMenu();
      } else {
        openMobileMenu();
      }
    });
    
    // Cerrar con botón X del sidebar
    if (closeSidebarBtn) {
      closeSidebarBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        closeMobileMenu();
      });
    }
    
    // Cerrar al hacer clic en overlay
    overlay.addEventListener('click', (e) => {
      e.stopPropagation();
      closeMobileMenu();
    });
    
    // Cerrar al hacer clic en una categoría
    document.addEventListener('click', (e) => {
      if (window.innerWidth <= 768 && 
          (e.target.classList.contains('cat-item') || e.target.closest('.cat-item')) && 
          sidebar.classList.contains('mobile-open')) {
        closeMobileMenu();
      }
    });
    
    // Cerrar al hacer clic en filtros o botones del sidebar
    const sidebarButtons = sidebar.querySelectorAll('button.ghost');
    sidebarButtons.forEach(btn => {
      btn.addEventListener('click', () => {
        if (window.innerWidth <= 768) {
          closeMobileMenu();
        }
      });
    });
  }
}

function openMobileMenu() {
  const sidebar = document.getElementById('sidebar');
  const overlay = document.getElementById('sidebarOverlay');
  
  if (sidebar && overlay) {
    sidebar.classList.add('mobile-open');
    overlay.classList.add('active');
    document.body.style.overflow = 'hidden';
  }
}

function closeMobileMenu() {
  const sidebar = document.getElementById('sidebar');
  const overlay = document.getElementById('sidebarOverlay');
  
  if (sidebar && overlay) {
    sidebar.classList.remove('mobile-open');
    overlay.classList.remove('active');
    document.body.style.overflow = '';
  }
}

function handleBulletPoints(e) {
  if (e.key === 'Enter') {
    const textarea = e.target;
    // ... (same implementation as ap-local.js)
    const cursorPosition = textarea.selectionStart;
    const currentContent = textarea.value;
    const previousLines = currentContent.substr(0, cursorPosition).split('\n');
    const currentLine = previousLines[previousLines.length - 1];
    const bulletRegex = /^(\s*)([-*•]|\d+\.)(\s+)/;
    const match = currentLine.match(bulletRegex);
    if (match) {
      const fullMarker = match[0];
      const indentation = match[1];
      const marker = match[2];
      const spacing = match[3];
      if (currentLine.trim() === marker) {
        e.preventDefault();
        const newContent = currentContent.substring(0, cursorPosition - currentLine.length) + currentContent.substring(cursorPosition);
        textarea.value = newContent;
        textarea.selectionStart = textarea.selectionEnd = cursorPosition - currentLine.length;
        return;
      }
      e.preventDefault();
      let nextMarker = marker;
      if (/^\d+\.$/.test(marker)) {
        const num = parseInt(marker);
        nextMarker = (num + 1) + '.';
      }
      const insertion = `\n${indentation}${nextMarker}${spacing}`;
      const newContent = currentContent.substring(0, cursorPosition) + insertion + currentContent.substring(textarea.selectionEnd);
      textarea.value = newContent;
      textarea.selectionStart = textarea.selectionEnd = cursorPosition + insertion.length;
      textarea.blur(); textarea.focus();
    }
  }
}

// INICIALIZACION
function initApp() {
  console.log('Inicializando NotesApp Pro');
  
  loadCategories();
  loadNotes();
  
  setupSearch();
  setupTheme();
  setupFileUpload();
  setupMobileMenu();
  
  document.getElementById('noteContent').addEventListener('keydown', handleBulletPoints);
  
  document.getElementById('btnNewNote').addEventListener('click', () => {
    currentEditingNoteId = null;
    uploadedFiles = [];
    renderFileList();
    document.getElementById('modalTitle').textContent = 'Nueva nota';
    openNoteModal();
  });
  
  document.getElementById('btnFavorites').addEventListener('click', showFavorites);
  document.getElementById('btnWithFiles').addEventListener('click', showWithFiles);
  document.getElementById('addCategory').addEventListener('click', openCategoryModal);
  
  document.getElementById('saveNoteBtn').addEventListener('click', createNote);
  document.getElementById('closeNoteBtn').addEventListener('click', closeNoteModal);
  document.getElementById('diagnosticBtn').addEventListener('click', showDiagnostic);
  
  document.getElementById('saveCatBtn').addEventListener('click', saveCategory);
  document.getElementById('closeCatBtn').addEventListener('click', () => {
    document.getElementById('categoryOverlay').classList.remove('open');
  });
  
  document.getElementById('closeDiagBtn').addEventListener('click', () => {
    document.getElementById('diagnosticOverlay').classList.remove('open');
  });
  
  document.getElementById('logoutBtn').addEventListener('click', logout);
  
  // Logout button in sidebar (mobile menu)
  const logoutBtnSidebar = document.getElementById('logoutBtnSidebar');
  if (logoutBtnSidebar) {
    logoutBtnSidebar.addEventListener('click', logout);
  }
  
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      closeNoteModal();
      document.getElementById('categoryOverlay').classList.remove('open');
      document.getElementById('diagnosticOverlay').classList.remove('open');
      document.getElementById('changePinOverlay').classList.remove('open');
    }
  });
  
  // Los modales solo se cierran con los botones de cerrar o guardar
  // No se cierran al hacer clic en el overlay
  
  console.log('NotesApp Pro inicializada');
}

// INICIO
document.addEventListener('DOMContentLoaded', async () => {
  console.log('DOM cargado - NotesApp Pro');
  
  // Verificar si hay sesión activa (localStorage + sessionStorage)
  const wasLoggedInRaw = localStorage.getItem('notesAppDefinitiva_isLoggedIn');
  const wasLoggedIn = wasLoggedInRaw === 'true' || wasLoggedInRaw === true;
  const sessionActive = sessionStorage.getItem(SESSION_KEY) === 'true';
  
  console.log('localStorage isLoggedIn RAW:', wasLoggedInRaw);
  console.log('Estado de login guardado (parsed):', wasLoggedIn);
  console.log('Estado de sesión:', sessionActive);
  
  if (wasLoggedIn || sessionActive) {
    // Restaurar sesión sin pedir PIN
    console.log('✅ Restaurando sesión activa...');
    isLoggedIn = true;
    localStorage.setItem('notesAppDefinitiva_isLoggedIn', 'true');
    sessionStorage.setItem(SESSION_KEY, 'true');
    
    document.getElementById('pinScreen').style.display = 'none';
    document.getElementById('mainLayout').style.display = 'grid';
    
    // Cargar PIN desde Firebase en segundo plano
    try {
      await loadPinFromFirestore();
    } catch (error) {
      console.log('Error cargando PIN de Firebase:', error);
    }
    
    initApp();
  } else {
    // No hay sesión, mostrar login
    console.log('❌ No hay sesión activa, mostrando login');
    setupPinLogin();
  }
  
  console.log('Sistema inicializado');
});

// FUNCIONES GLOBALES
window.editNote = editNote;
window.deleteNote = deleteNote;
window.toggleFavorite = toggleFavorite;
window.filterByCategory = filterByCategory;
window.deleteCategory = deleteCategory;
window.removeFile = removeFile;
window.showChangePinModal = showChangePinModal;
window.changePin = changePin;
window.insertBulletList = insertBulletList;
window.insertNumberedList = insertNumberedList;
