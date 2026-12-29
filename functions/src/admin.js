const { onCall, HttpsError } = require("firebase-functions/v2/https");
const { onSchedule } = require("firebase-functions/v2/scheduler");
const { db } = require("./db");
const { CONFIG } = require("./config");
const { generarPdfEquipoSemana } = require("./pdf");
const { enviarCorreo, RESEND_API_KEY } = require("./email");
const { escapeHtml } = require("./util");

function requireAdmin(request) {
  if (!request.auth || request.auth.token.admin !== true) {
    throw new HttpsError("permission-denied", "Requiere sesión de administrador.");
  }
}

/**
 * Reemplaza obtenerResumenAdmin(pin, ...) de Code.gs.
 * Ya no recibe PIN: la autorización es la sesión de Firebase Auth con el
 * custom claim admin:true (ver scripts/setAdmin.js), que es mucho más
 * fuerte que un PIN de 6 dígitos compartido por correo.
 *
 * Nota: el dashboard también puede leer `registros` directo con un listener
 * en tiempo real (firestore.rules permite read si isAdmin()); esta función
 * queda disponible para una carga puntual o para clientes que prefieran
 * pedir el resumen ya agregado en vez de agregarlo ellos mismos.
 */
exports.obtenerResumenAdmin = onCall(async (request) => {
  requireAdmin(request);
  const { semana, anio, turnoFiltro } = request.data || {};

  const regsSnap = await db.collection("registros")
    .where("semana", "==", Number(semana))
    .where("anio", "==", Number(anio))
    .get();
  const registros = regsSnap.docs.map((d) => d.data());

  const equiposSnap = await db.collection("equipos").get();
  const equiposCfg = {};
  equiposSnap.forEach((d) => (equiposCfg[d.id] = d.data()));

  const turnosARevisar = (turnoFiltro && turnoFiltro !== "Todos") ? [turnoFiltro] : CONFIG.turnosSistema;
  const equipos = [];

  turnosARevisar.forEach((turno) => {
    Object.entries(equiposCfg).forEach(([codigo, cfg]) => {
      const regsEq = registros.filter((r) => r.equipoCodigo === codigo && r.turno === turno);
      const dias = {};
      regsEq.forEach((r) => {
        const dow = new Date(r.fecha + "T12:00:00Z").getUTCDay();
        if (dow < 1 || dow > 6) return;
        const vals = Object.values(r.respuestas || {});
        let estado = "bueno";
        if (vals.includes("Malo")) estado = "malo";
        else if (vals.includes("Regular")) estado = "regular";
        dias[dow] = { estado, operador: r.operadorNombre, horometro: r.horometro, turno };
      });
      const ultimo = regsEq[regsEq.length - 1];
      equipos.push({
        codigo,
        turno,
        nombreHoja: cfg.nombreHoja,
        completados: Object.keys(dias).length,
        dias,
        ultimoHorometro: ultimo ? ultimo.horometro : "-",
        ultimoOperador: ultimo ? ultimo.operadorNombre : "-"
      });
    });
  });

  return { semana: Number(semana), anio: Number(anio), turnoFiltro: turnoFiltro || "Todos", equipos };
});

async function construirYRenderizarPdf(equipoCodigo, semana, anio, turno) {
  const eqSnap = await db.collection("equipos").doc(equipoCodigo).get();
  if (!eqSnap.exists) throw new HttpsError("not-found", `Equipo no encontrado: ${equipoCodigo}`);
  const eqCfg = eqSnap.data();

  const itemsSnap = await db.collection("itemsCheckList").doc(eqCfg.tipo).get();
  const items = itemsSnap.exists ? (itemsSnap.data().items || []) : [];

  const regsSnap = await db.collection("registros")
    .where("equipoCodigo", "==", equipoCodigo)
    .where("semana", "==", Number(semana))
    .where("anio", "==", Number(anio))
    .where("turno", "==", turno)
    .get();
  const registros = regsSnap.docs.map((d) => d.data());

  const diasCompletados = new Set(
    registros
      .map((r) => new Date(r.fecha + "T12:00:00Z").getUTCDay())
      .filter((d) => d >= 1 && d <= 6)
  );

  const pdfBuffer = await generarPdfEquipoSemana({
    equipoCodigo,
    nombreHoja: eqCfg.nombreHoja,
    tipo: eqCfg.tipo,
    items,
    registros,
    semana,
    anio,
    turno,
    firmaCompleta: diasCompletados.size === 6
  });

  const nombreArchivo = `CheckList_${eqCfg.nombreHoja.replace(/\s+/g, "_")}_${equipoCodigo.replace(/\s+/g, "_")}_${turno.replace(/\s+/g, "_")}_Semana_${semana}.pdf`;
  return { pdfBuffer, nombreArchivo, eqCfg };
}

exports.generarPdfEquipoAdmin = onCall({ memory: "1GiB", timeoutSeconds: 120 }, async (request) => {
  requireAdmin(request);
  const { codigo, semana, anio, turno } = request.data || {};
  const { pdfBuffer, nombreArchivo } = await construirYRenderizarPdf(codigo, semana, anio, turno);
  return { base64: pdfBuffer.toString("base64"), nombreArchivo };
});

/**
 * Cierre semanal automático: reemplaza poblarYEnviarPdfSemanal + enviarPdfSemanal.
 * Se ejecuta todos los sábados a las 20:00 hora de Santiago (ajusta el cron
 * si tu operación cierra otro día/hora).
 */
exports.cierreSemanalAutomatico = onSchedule(
  { schedule: "0 20 * * 6", timeZone: "America/Santiago", secrets: [RESEND_API_KEY], memory: "1GiB", timeoutSeconds: 540 },
  async () => {
    const hoy = new Date();
    const semana = Math.ceil((((hoy - new Date(hoy.getFullYear(), 0, 1)) / 86400000) + 1) / 7);
    const anio = hoy.getFullYear();

    for (const turno of CONFIG.turnosSistema) {
      const equiposSnap = await db.collection("equipos").get();
      const attachments = [];
      let filasResumenHtml = "";

      for (const eqDoc of equiposSnap.docs) {
        const codigo = eqDoc.id;
        const cfg = eqDoc.data();
        try {
          const { pdfBuffer, nombreArchivo } = await construirYRenderizarPdf(codigo, semana, anio, turno);
          attachments.push({ filename: nombreArchivo, content: pdfBuffer });
          filasResumenHtml += `<tr><td>${escapeHtml(codigo)} — ${escapeHtml(cfg.nombreHoja)}</td></tr>`;
        } catch (e) {
          console.error(`Error generando PDF de ${codigo} (${turno}):`, e);
        }
      }

      if (attachments.length === 0) continue;

      await enviarCorreo({
        subject: `📄 Cierre Semanal Check List MAQSUR (${turno}) - Semana ${semana}`,
        html: `<div style="font-family:Arial, sans-serif;"><h2>MULTI X · Cierre Semanal</h2><p>Semana ${semana} · ${turno}</p><table>${filasResumenHtml}</table></div>`,
        text: `Cierre semanal ${turno} - Semana ${semana}. Adjunto ${attachments.length} PDFs.`,
        attachments
      });
    }
  }
);
