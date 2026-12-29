# Check List Multi X — Migración a Firebase

Reemplazo completo del sistema de Check List de equipos de carga MAQSUR,
antes implementado como Google Apps Script + Google Sheets. Arquitectura:

- **Firebase Hosting** — sirve `public/index.html` (formulario de operador)
  y `public/admin.html` (panel administrador).
- **Cloud Functions (Node 20)** — toda la lógica de negocio (antes en
  `Code.gs`), con las vulnerabilidades encontradas en la revisión de
  seguridad ya corregidas.
- **Firestore** — reemplaza el Google Sheet como base de datos.
- **Firebase Auth** — reemplaza el PIN de administrador por un login real.
- **Resend** — envío de correos (PINs, alertas, reportes semanales).
- **Puppeteer (Cloud Functions)** — genera los PDFs semanales por equipo.

## Qué se corrigió respecto al sistema original (Apps Script)

| Vulnerabilidad original | Corrección en este proyecto |
|---|---|
| PIN maestro hardcodeado en el código fuente | Eliminado. El admin usa Firebase Auth (usuario + contraseña real) |
| Sin límite de intentos en PINs/códigos (fuerza bruta) | Rate-limiting server-side en Cloud Functions (`functions/src/rateLimit.js`) |
| XSS almacenado vía campo "horómetro" sin validar | Validado como número en el servidor (`validarNumeroPositivo`) + escapado en el cliente (defensa en profundidad) |
| HTML sin escapar insertado en correos | Todo texto libre pasa por `escapeHtml()` antes de ir al correo |
| `XFrameOptionsMode.ALLOWALL` (clickjacking) | Headers `X-Frame-Options: DENY` en `firebase.json` |
| Operadores y PINs legibles por cualquiera con acceso al proyecto | Firestore rules bloquean toda lectura/escritura directa; todo pasa por Cloud Functions con Admin SDK |

## Qué falta que completes tú

1. **No tengo el contenido real de tu hoja "Items_CheckList".** El script
   `functions/scripts/seed.js` trae una lista de ítems de ejemplo (placeholder)
   para Grúa Horquilla / Transpaleta / Apilador. Reemplázala con tus ítems
   reales antes de correr el seed.
2. **Segundo correo de destinatarios** (`DESTINATARIOS_REPORTE` tenía un
   placeholder `segundo.correo@...`) — complétalo en `functions/src/config.js`.
3. **Dominio verificado en Resend** para el campo `remitente` en
   `functions/src/config.js` (Resend exige verificar el dominio que envía).

## Puesta en marcha, paso a paso

### 1. Habilitar servicios en la consola de Firebase (proyecto `check-list-2027`)

- **Plan Blaze** (pago por uso): Cloud Functions con llamadas salientes
  (Resend, Puppeteer) y Cloud Scheduler lo requieren. El plan Spark (gratis)
  no alcanza.
- **Firestore**: Build > Firestore Database > Crear base de datos (modo
  producción, elige la región, ej. `southamerica-west1` para Chile).
- **Authentication**: Build > Authentication > Sign-in method > habilita
  **Correo electrónico/contraseña**.
- **Hosting**: Build > Hosting > Comenzar (solo necesitas confirmarlo, el
  despliegue real se hace por CLI más abajo).

### 2. Crear el primer usuario administrador

En Authentication > Users > Add user, crea la cuenta del admin (tu correo +
una contraseña). Anota el correo para el paso siguiente.

### 3. Clonar y configurar localmente

```bash
git clone https://github.com/foyarzun/check-list-2026
cd check-list-2026
npm install -g firebase-tools   # si no lo tienes
firebase login
cd functions && npm install && cd ..
```

### 4. Configurar el secreto de Resend

Crea una cuenta gratis en https://resend.com, verifica un dominio tuyo y
genera una API key. Luego:

```bash
firebase functions:secrets:set RESEND_API_KEY
# pega la API key cuando te la pida
```

### 5. Completar la config pública de Firebase Web

En Firebase Console > Configuración del proyecto > Tus apps > agrega una
app web (si no existe) y copia el objeto de configuración a
`public/js/firebase-config.js` (apiKey, appId, etc. — no son secretos).

### 6. Asignar el rol admin al usuario que creaste en el paso 2

```bash
cd functions
GOOGLE_APPLICATION_CREDENTIALS=/ruta/a/tu-service-account.json \
  node scripts/setAdmin.js tu-correo@multi-xsalmon.com
```
(Puedes generar un service account key en Configuración del proyecto >
Cuentas de servicio > Generar nueva clave privada — **nunca lo subas al
repositorio**, ya está en `.gitignore`.)

### 7. Cargar el catálogo de equipos, ítems y operadores

Primero edita `functions/scripts/seed.js` con tus ítems reales, luego:

```bash
node scripts/seed.js
cd ..
```

### 8. Desplegar reglas, funciones y hosting

```bash
firebase deploy --only firestore:rules,firestore:indexes,functions,hosting
```

### 9. Probar

- Formulario de operador: `https://check-list-2027.web.app/`
- Panel admin: `https://check-list-2027.web.app/admin.html`

### Probar todo localmente antes de desplegar (opcional pero recomendado)

```bash
firebase emulators:start
```
Y abre `http://localhost:5000/index.html?emulators=1` /
`admin.html?emulators=1` (el `?emulators=1` hace que el frontend hable con
los emuladores locales en vez del proyecto real).

## Estructura del proyecto

```
check-list-2026/
├── firebase.json / .firebaserc / firestore.rules / firestore.indexes.json
├── functions/
│   ├── index.js                  # exporta todas las Cloud Functions
│   ├── src/
│   │   ├── config.js             # constantes (antes en Code.gs)
│   │   ├── rateLimit.js          # anti fuerza-bruta
│   │   ├── operadores.js         # validarCodigoOperador
│   │   ├── pinFechaAtrasada.js   # PIN de fecha atrasada
│   │   ├── registros.js          # guardarRegistro + envío de correo
│   │   ├── admin.js              # dashboard admin + PDF + cierre semanal
│   │   ├── pdf.js                # generación de PDF con Puppeteer
│   │   └── email.js              # envío vía Resend
│   ├── templates/checklist-pdf.html
│   └── scripts/{seed.js, setAdmin.js}
└── public/
    ├── index.html   # formulario de operador
    ├── admin.html   # panel administrador
    └── js/{firebase-config.js, firebase-init.js}
```

## Pendiente conocido / simplificaciones hechas a propósito

- El PDF semanal se reconstruyó como una tabla simple (ítem × día) en vez
  de replicar exactamente las celdas combinadas de la hoja de cálculo
  original — visualmente equivalente, mucho más simple de mantener.
- El cierre semanal automático corre los **sábados 20:00 hora de Chile**
  (`functions/src/admin.js`, constante del cron) — ajústalo si tu semana
  operativa cierra otro día/hora.
