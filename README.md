# Bitácora

Aplicacion web de bitacora desplegada con Firebase Hosting.

## URL

[https://diario-estudio.web.app](https://diario-estudio.web.app)

Tambien esta disponible en [https://diario-estudio.firebaseapp.com](https://diario-estudio.firebaseapp.com).

## Desarrollo y despliegue

La pagina principal es `index.html` y Firebase Hosting sirve el contenido de la raiz del proyecto.
No hay paso de compilacion: son modulos ES nativos.

| Archivo | Contenido |
| --- | --- |
| `index.html` | Estructura de la app |
| `styles.css` | Estilos (tema claro/oscuro, responsive, impresion) |
| `src/main.js` | Arranque, rutas (`#/...`) y barra lateral |
| `src/store.js` | Firestore: notas de todos los tipos (`notes`), materias (`categories`) y PIN (`config/userPin`) |
| `src/lock.js` | Pantalla de bloqueo con PIN (guardado como hash SHA-256) |
| `src/types.js` | Tipos de contenido (diario, estudio, idea, recorte, lista, enlace) y sus espacios |
| `src/editor.js` | Pagina de nota con propiedades por tipo y guardado automatico |
| `src/views.js` | Vistas: Inicio, Diario, Estudio, Ideas, Recortes, Listas, Enlaces, busqueda |
| `src/gospel.js` | Biblioteca del Evangelio: accesos a churchofjesuschrist.org y referencias de escrituras (p. ej. "Alma 32:21") convertidas en enlaces |
| `src/meetings.js` | Reuniones: grupos (p. ej. «Presidencia de estaca»), apuntes y seguimiento de compromisos |
| `src/private.js` | Sección Privado: crear/abrir con su propio código y lista de entradas |
| `src/vault.js` | Cifrado de lo privado (AES-GCM 256 con clave derivada del código, PBKDF2-SHA-256); la clave solo vive en memoria |
| `src/settings.js` | Ajustes, materias y copias de seguridad |
| `src/ui.js`, `src/util.js` | Componentes y utilidades |

Para probar en local, sirve la carpeta con cualquier servidor estatico, por ejemplo `python -m http.server 8000`, y abre `http://localhost:8000`.

Para desplegar una nueva version, instala e inicia sesion en Firebase CLI y ejecuta desde este directorio:

```sh
firebase deploy --only hosting
```

El proyecto de Firebase configurado para la aplicacion es `diario-estudio`.
