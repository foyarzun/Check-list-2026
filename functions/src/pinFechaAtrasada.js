const { onCall, HttpsError } = require("firebase-functions/v2/https");
const { db } = require("./db");
const { CONFIG } = require("./config");
const { nuevoPinNumerico, escapeHtml } = require("./util");
const { enviarCorreo, RESEND_API_KEY } = require("./email");
const { verificarLimite, registrarFallo, limpiar, identificadorDesdeRequest } = require("./rateLimit");

const PIN_DOC = db.collection("config").doc("pinFechaAtrasada");

exports.solicitarPinFechaAtrasada = onCall({ secrets: [RESEND_API_KEY] }, async (request) => {
  const info = request.data || {};
  const snap = await PIN_DOC.get();
  const data = snap.exists ? snap.data() : {};

  if (data.pin && Date.now() < (data.expiraMs || 0)) {
    return {
      ok: true,
      mensaje: `Ya hay un PIN vigente para este turno (${CONFIG.duracionPinHoras} h). Solicítaselo a tu supervisor.`
    };
  }

  const pin = nuevoPinNumerico();
  const expiraMs = Date.now() + CONFIG.duracionPinMs;
  await PIN_DOC.set({ pin, expiraMs }, { merge: true });

  const eq = escapeHtml(info.equipo || "No seleccionado");
  const op = escapeHtml(info.trabajador || "No seleccionado");
  const tur = escapeHtml(info.turno || "No seleccionado");

  await enviarCorreo({
    subject: `📅 PIN Autorización Fecha Atrasada (+${CONFIG.maxDiasAtrasoSinPin} días) - ${info.equipo || ""}`,
    text:
      `Solicitud de PIN para ingresar Check List con más de ${CONFIG.maxDiasAtrasoSinPin} días de retraso.\n\n` +
      `Equipo: ${info.equipo || ""}\nOperador: ${info.trabajador || ""}\nTurno: ${info.turno || ""}\n\n` +
      `PIN de autorización: ${pin}\nVálido por ${CONFIG.duracionPinHoras} horas.`,
    html: `
      <div style="font-family: Arial, sans-serif; max-width: 480px; margin: 0 auto; border: 1px solid #e2e8f0; border-radius: 10px; overflow: hidden;">
        <div style="background-color: #002855; padding: 16px 20px; text-align: center;">
          <h2 style="color: #FFFFFF; margin: 0; font-size: 16px;">MULTI X · Autorización Fecha Atrasada</h2>
        </div>
        <div style="padding: 20px; text-align: center; color: #1e293b;">
          <p style="font-size: 12px; text-align: left;"><strong>Equipo:</strong> ${eq}<br><strong>Operador:</strong> ${op}<br><strong>Turno:</strong> ${tur}</p>
          <div style="background: #fef3c7; border: 2px dashed #d97706; border-radius: 8px; padding: 12px 28px; display: inline-block;">
            <span style="font-size: 28px; font-weight: bold; letter-spacing: 6px; color: #92400e;">${pin}</span>
          </div>
          <p style="font-size: 11px; color: #64748b;">Válido por ${CONFIG.duracionPinHoras} horas.</p>
        </div>
      </div>`
  });

  return { ok: true, mensaje: `PIN enviado al correo autorizado (válido por ${CONFIG.duracionPinHoras} horas).` };
});

exports.validarPinFechaAtrasada = onCall(async (request) => {
  const pinIngresado = String(request.data?.pin || "").trim();
  const id = identificadorDesdeRequest(request);
  await verificarLimite("fechaAtrasada", id);

  const snap = await PIN_DOC.get();
  const data = snap.exists ? snap.data() : {};

  if (!data.pin || !data.expiraMs) {
    return { ok: false, mensaje: "Primero presiona 'Solicitar PIN al correo'." };
  }
  if (Date.now() > data.expiraMs) {
    return { ok: false, mensaje: `El PIN ha expirado (${CONFIG.duracionPinHoras} h). Solicita uno nuevo.` };
  }
  if (pinIngresado === String(data.pin)) {
    await limpiar("fechaAtrasada", id);
    return { ok: true, mensaje: "Calendario desbloqueado para fechas anteriores." };
  }

  await registrarFallo("fechaAtrasada", id);
  return { ok: false, mensaje: "PIN incorrecto. Verifica el último correo recibido." };
});

// Uso interno (no expuesto como callable): valida un PIN ya recibido en el
// payload de guardarRegistro, sin aplicar rate-limit de nuevo (ya se aplicó
// al momento de solicitarlo/validarlo desde la UI).
async function pinFechaAtrasadaValido(pinIngresado) {
  const snap = await PIN_DOC.get();
  if (!snap.exists) return false;
  const data = snap.data();
  if (!data.pin || !data.expiraMs) return false;
  if (Date.now() > data.expiraMs) return false;
  return String(pinIngresado || "").trim() === String(data.pin);
}

// NOTA: se usa exports.<nombre> (no module.exports = {...}) para no pisar
// los onCall ya adjuntados a `exports` más arriba en este mismo archivo.
exports.pinFechaAtrasadaValido = pinFechaAtrasadaValido;
