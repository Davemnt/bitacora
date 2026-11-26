# Instalar Bitácora para un cliente

Cada cliente tiene su propio clon de este proyecto y su propio proyecto de Firebase.
Lo único que cambia entre instalaciones es `src/config.js` y `.firebaserc`.

## 1. Lo que hace el cliente (unos 15 minutos)

1. Entra en <https://console.firebase.google.com> con **su** cuenta de Google.
2. **Crear un proyecto** → un nombre, por ejemplo `bitacora-juan` → puede desactivar Google Analytics → Crear.
3. Te da acceso: ⚙️ **Configuración del proyecto → Usuarios y permisos → Agregar miembro** → tu correo → rol **Editor**.
4. Te avisa el **ID del proyecto** (aparece en Configuración del proyecto → General).

No necesita tarjeta de crédito: el plan gratuito (Spark) alcanza.

## 2. Lo que haces tú en la consola del proyecto del cliente

1. **Firestore Database → Crear base de datos** → modo de producción → ubicación `southamerica-east1 (São Paulo)`.
2. **Authentication → Comenzar → Google → Habilitar** → elige el correo de asistencia → Guardar.
3. **Hosting → Comenzar** (se pueden saltar los pasos del asistente).
4. ⚙️ **Configuración del proyecto → General → Tus apps → icono `</>`** → registra una app web llamada «Bitácora» → copia el objeto `firebaseConfig`.

## 3. El clon

```sh
git clone https://github.com/Davemnt/bitacora.git bitacora-juan
cd bitacora-juan
```

1. En `src/config.js`, reemplaza el objeto `firebaseConfig` por el que copiaste.
2. En `.firebaserc`, pon el ID del proyecto del cliente en `"default"`.
3. Guarda esos cambios **solo en el clon**:

   ```sh
   git commit -am "Configuración de Juan"
   ```

   Nunca hagas `git push` desde un clon: subiría la configuración del cliente a tu repositorio principal.

## 4. Publicar

```sh
firebase deploy --only hosting,firestore:rules
```

La app queda en `https://<id-del-proyecto>.web.app`.

## 5. Entrega

1. **El cliente entra primero** con su cuenta de Google. La primera cuenta que entra queda como dueña para siempre.
   No entres tú con tu cuenta para probar.
2. Crea su PIN y revisa que todo funcione en su celular y su computadora.
3. Al terminar, el cliente te quita de **Usuarios y permisos** (o te deja, si contrató mantenimiento).

Si por error entró primero otra cuenta: en Firestore Database, borra el documento `config/owner` y vuelve a entrar con la cuenta correcta.

## Actualizar a un cliente

Cuando mejores la app en el repositorio principal:

```sh
cd bitacora-juan
git pull
firebase deploy --only hosting,firestore:rules
```

`git pull` trae las mejoras y conserva la configuración del cliente.
