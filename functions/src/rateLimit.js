const { db } = require("./db");
const { CONFIG } = require("./config");
const { HttpsError } = require("firebase-functions/v2/https");

/**
 * Rate limiting por clave (ej: "operador", "fechaAtrasada") + identificador
 * del llamador (IP cuando está disponible, si no un bucket global).
 *
 * Reemplaza la ausencia total de límites que tenía validarCodigoOperador /
 * validarPinAdmin / validarPinFechaAtrasada en Code.gs, que permitía fuerza
 * bruta ilimitada de los PINs/códigos de 6 dígitos vía google.script.run.
 *
 * Antes de validar un código/PIN: llamar a verificarLimite(clave, id).
 * Si fue incorrecto: llamar a registrarFallo(clave, id).
 * Si fue correcto: llamar a limpiar(clave, id).
 */
function docId(clave, identificador) {
  return `${clave}__${identificador}`.replace(/[^a-zA-Z0-9_.-]/g, "_");
}

async function verificarLimite(clave, identificador) {
  const ref = db.collection("rateLimits").doc(docId(clave, identificador));
  const snap = await ref.get();
  if (!snap.exists) return;

  const data = snap.data();
  const ahora = Date.now();

  if (data.bloqueadoHasta && ahora < data.bloqueadoHasta) {
    const minutosRestantes = Math.ceil((data.bloqueadoHasta - ahora) / 60000);
    throw new HttpsError(
      "resource-exhausted",
      `Demasiados intentos fallidos. Intenta nuevamente en ${minutosRestantes} minuto(s).`
    );
  }
}

async function registrarFallo(clave, identificador) {
  const ref = db.collection("rateLimits").doc(docId(clave, identificador));
  const ahora = Date.now();
  const ventanaMs = CONFIG.rateLimit.ventanaMinutos * 60 * 1000;

  await db.runTransaction(async (tx) => {
    const snap = await tx.get(ref);
    const data = snap.exists ? snap.data() : { intentos: 0, primerIntento: ahora };

    // Si la ventana de tiempo expiró, reinicia el contador.
    const dentroDeVentana = ahora - (data.primerIntento || ahora) < ventanaMs;
    const intentos = (dentroDeVentana ? data.intentos || 0 : 0) + 1;
    const primerIntento = dentroDeVentana ? data.primerIntento || ahora : ahora;

    const nuevoEstado = {
      intentos,
      primerIntento,
      ultimoIntento: ahora
    };

    if (intentos >= CONFIG.rateLimit.maxIntentos) {
      nuevoEstado.bloqueadoHasta = ahora + CONFIG.rateLimit.bloqueoMinutos * 60 * 1000;
      nuevoEstado.intentos = 0; // reinicia contador tras aplicar el bloqueo
    }

    tx.set(ref, nuevoEstado, { merge: true });
  });
}

async function limpiar(clave, identificador) {
  const ref = db.collection("rateLimits").doc(docId(clave, identificador));
  await ref.delete().catch(() => {});
}

// Extrae un identificador razonable del request de una Callable Function v2.
function identificadorDesdeRequest(request) {
  return (request.rawRequest && request.rawRequest.ip) || "global";
}

module.exports = { verificarLimite, registrarFallo, limpiar, identificadorDesdeRequest };
