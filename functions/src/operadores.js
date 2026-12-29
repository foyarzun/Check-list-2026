const { onCall, HttpsError } = require("firebase-functions/v2/https");
const { db } = require("./db");
const { verificarLimite, registrarFallo, limpiar, identificadorDesdeRequest } = require("./rateLimit");

/**
 * Valida el código de 6 dígitos del operador contra Firestore (colección
 * `operadores`, NUNCA legible directo desde el cliente - ver firestore.rules).
 *
 * A diferencia de la versión en Code.gs, esta función:
 *  - está protegida con rate-limiting (máx. intentos por IP antes de bloquear),
 *  - nunca expone el mapeo completo código->nombre al cliente, solo confirma
 *    el resultado de UN código a la vez.
 */
exports.validarCodigoOperador = onCall(async (request) => {
  const cod = String(request.data?.codigo || "").trim();
  if (!/^\d{4,8}$/.test(cod)) {
    throw new HttpsError("invalid-argument", "Código inválido.");
  }

  const id = identificadorDesdeRequest(request);
  await verificarLimite("operador", id);

  const snap = await db.collection("operadores").doc(cod).get();
  if (!snap.exists || snap.data().activo === false) {
    await registrarFallo("operador", id);
    return { ok: false, mensaje: "Código de operador inválido. Verifica tus dígitos." };
  }

  await limpiar("operador", id);
  const data = snap.data();
  return { ok: true, codigo: cod, nombre: data.nombre, equipos: data.equipos || [] };
});
