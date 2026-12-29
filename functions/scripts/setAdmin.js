/**
 * Marca un usuario de Firebase Auth como administrador (custom claim
 * admin:true), que es lo que firestore.rules y las Cloud Functions
 * (obtenerResumenAdmin, generarPdfEquipoAdmin) exigen para dar acceso
 * al panel administrador - reemplaza por completo el PIN_MAESTRO_EMERGENCIA
 * y el ADMIN_PIN de Code.gs.
 *
 * Paso previo: crea el usuario en Firebase Console > Authentication > Users
 * > Add user (con el email y clave que va a usar el admin), o pídele que
 * se registre desde /admin.html si habilitas auto-registro.
 *
 * Uso:
 *   node scripts/setAdmin.js correo@tu-dominio.com
 */
const { initializeApp } = require("firebase-admin/app");
const { getAuth } = require("firebase-admin/auth");

const email = process.argv[2];
if (!email) {
  console.error("Uso: node scripts/setAdmin.js correo@tu-dominio.com");
  process.exit(1);
}

initializeApp();
const auth = getAuth();

auth.getUserByEmail(email)
  .then((user) => auth.setCustomUserClaims(user.uid, { admin: true }))
  .then(() => {
    console.log(`Listo: ${email} ahora tiene el rol admin (debe cerrar sesión y volver a entrar para que tome efecto).`);
    process.exit(0);
  })
  .catch((e) => {
    console.error("Error:", e.message);
    process.exit(1);
  });
