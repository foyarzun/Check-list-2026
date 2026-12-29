const { onCall, HttpsError } = require("firebase-functions/v2/https");
const { onDocumentCreated } = require("firebase-functions/v2/firestore");
const { db } = require("./db");
const { CONFIG } = require("./config");
const { escapeHtml, calcularDiasAtraso, obtenerSemanaISO, validarNumeroPositivo } = require("./util");
const { enviarCorreo, RESEND_API_KEY } = require("./email");
const { pinFechaAtrasadaValido } = require("./pinFechaAtrasada");
const { verificarLimite, identificadorDesdeRequest } = require("./rateLimit");

/**
 * Equivalente a guardarRegistro() en Code.gs, con las correcciones de
 * seguridad vistas en la revisión:
 *  - horómetro validado como número (cierra el XSS almacenado que se
 *    renderizaba sin escapar en el dashboard admin),
 *  - todo texto libre (observaciones, fallas críticas, etc.) se escapa
 *    antes de insertarse en el HTML del correo,
 *  - rate-limit básico por IP para evitar abuso del endpoint.
 */
exports.guardarRegistro = onCall(async (request) => {
  const payload = request.data || {};
  const id = identificadorDesdeRequest(request);
  await verificarLimite("guardarRegistro", id);

  // 1) Validar código de operador contra Firestore (nunca confiar en el cliente).
  const codOp = String(payload.codigoOperador || "").trim();
  const opSnap = await db.collection("operadores").doc(codOp).get();
  if (!opSnap.exists || opSnap.data().activo === false) {
    throw new HttpsError("permission-denied", "Código de operador inválido o sesión expirada.");
  }
  const operador = opSnap.data();
  const equipoCodigo = String(payload.equipo || "").trim();
  if (!(operador.equipos || []).includes(equipoCodigo)) {
    throw new HttpsError("permission-denied", `El operador ${operador.nombre} no está autorizado para el equipo ${equipoCodigo}.`);
  }

  // 2) Validar equipo contra catálogo.
  const eqSnap = await db.collection("equipos").doc(equipoCodigo).get();
  if (!eqSnap.exists) {
    throw new HttpsError("not-found", `Equipo no encontrado: ${equipoCodigo}`);
  }

  // 3) Validar fecha / PIN de atraso.
  const fecha = String(payload.fecha || "");
  if (!/^\d{4}-\d{2}-\d{2}$/.test(fecha)) {
    throw new HttpsError("invalid-argument", "Fecha inválida.");
  }
  const diasAtraso = calcularDiasAtraso(fecha);
  if (diasAtraso < 0) {
    throw new HttpsError("invalid-argument", "No se permiten registros con fecha futura.");
  }
  let conPin = false;
  if (diasAtraso > CONFIG.maxDiasAtrasoSinPin) {
    const ok = await pinFechaAtrasadaValido(payload.pinFechaAtrasada);
    if (!ok) {
      throw new HttpsError(
        "failed-precondition",
        `La fecha seleccionada tiene ${diasAtraso} días de retraso. Requiere un PIN de autorización válido.`
      );
    }
    conPin = true;
  }

  // 4) Validar horómetro como número (cierra el hallazgo de XSS almacenado).
  const horometro = validarNumeroPositivo(payload.horometro, "Horómetro");

  // 5) Validar turno.
  const turno = String(payload.turno || "").trim();
  if (!CONFIG.turnosSistema.includes(turno)) {
    throw new HttpsError("invalid-argument", "Turno inválido.");
  }

  const { semana, anio } = obtenerSemanaISO(fecha);
  const respuestas = payload.respuestas && typeof payload.respuestas === "object" ? payload.respuestas : {};
  const fallasCriticas = Array.isArray(payload.fallasCriticas) ? payload.fallasCriticas.map(String) : [];
  const fueraDeServicio = Boolean(payload.fueraDeServicio) && fallasCriticas.length > 0;

  const registro = {
    timestamp: new Date(),
    fecha,
    semana,
    anio,
    equipoCodigo,
    horometro,
    operadorCodigo: codOp,
    operadorNombre: operador.nombre,
    supervisor: String(payload.supervisor || ""),
    observaciones: String(payload.observaciones || "Sin novedades"),
    gestionSupervisor: String(payload.gestionSupervisor || ""),
    respuestas,
    turno,
    fueraDeServicio,
    fallasCriticas,
    diasAtraso,
    conPin
  };

  const ref = await db.collection("registros").add(registro);

  return {
    ok: true,
    id: ref.id,
    mensaje: fueraDeServicio
      ? `Registro guardado (${turno}). ALERTA: ${equipoCodigo} queda FUERA DE SERVICIO.`
      : `Registro guardado (${turno} - ${fecha}).`
  };
});

/**
 * Trigger de Firestore: se dispara automáticamente al crear un registro.
 * Reemplaza el envío de correo "en línea" que hacía guardarRegistro() en
 * Code.gs - aquí corre desacoplado, así que un error de envío de correo
 * nunca bloquea ni hace fallar el guardado del registro.
 */
exports.onRegistroCreado = onDocumentCreated({ document: "registros/{id}", secrets: [RESEND_API_KEY] }, async (event) => {
  const r = event.data.data();

  const eqSnap = await db.collection("equipos").doc(r.equipoCodigo).get();
  const nombreHoja = eqSnap.exists ? eqSnap.data().nombreHoja : r.equipoCodigo;

  const prefijoAsunto = r.fueraDeServicio ? "🚨 FUERA DE SERVICIO + " : "✅ ";
  const notaAtraso = r.conPin ? " [CON PIN]" : "";
  const asunto = `${prefijoAsunto}Check List ${r.equipoCodigo} (${r.turno}) - ${r.fecha} listo${notaAtraso}`;

  const alertaHtml = r.fueraDeServicio
    ? `<div style="border: 2px solid #dc2626; background-color: #fee2e2; padding: 10px; margin-top: 12px; color: #991b1b;">
         <strong>🚨 ALERTA CRÍTICA — EQUIPO FUERA DE SERVICIO:</strong>
         <ul>${r.fallasCriticas.map((f) => `<li>${escapeHtml(f)}</li>`).join("")}</ul>
       </div>`
    : "";

  const cuerpoHtml = `
    <div style="font-family: Arial, sans-serif; font-size: 13px; color: #111827;">
      <p>Se completó el check list diario del equipo <strong>${escapeHtml(r.equipoCodigo)} (${escapeHtml(r.turno)})</strong>.</p>
      <p>
        • <strong>Equipo:</strong> ${escapeHtml(nombreHoja)}<br>
        • <strong>Fecha:</strong> ${escapeHtml(r.fecha)}<br>
        • <strong>Operador:</strong> ${escapeHtml(r.operadorNombre)}<br>
        • <strong>Horómetro:</strong> ${r.horometro}<br>
        • <strong>Observaciones:</strong> ${escapeHtml(r.observaciones)}
      </p>
      ${alertaHtml}
    </div>`;

  await enviarCorreo({ subject: asunto, html: cuerpoHtml, text: asunto }).catch((e) => {
    console.error("Error enviando correo de registro:", e);
  });
});
