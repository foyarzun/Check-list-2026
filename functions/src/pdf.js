const fs = require("fs");
const path = require("path");
const { CONFIG } = require("./config");
const { escapeHtml } = require("./util");

const TEMPLATE_PATH = path.join(__dirname, "..", "templates", "checklist-pdf.html");

function celdaEstado(estado) {
  const colores = {
    Bueno: "#16A34A",
    Regular: "#D97706",
    Malo: "#DC2626",
    "No Aplica": "#64748B"
  };
  if (!estado) return "";
  return `<span style="color:${colores[estado] || "#000"}; font-weight:bold;">${escapeHtml(estado)}</span>`;
}

/**
 * Arma el HTML del reporte semanal de un equipo a partir de los registros
 * de Firestore y lo renderiza a PDF con Puppeteer (headless Chromium).
 *
 * Es una reconstrucción simplificada de la hoja de cálculo original
 * (filas = ítem, columnas = día) en vez de replicar el grid con celdas
 * combinadas 1:1 - mucho más simple de mantener y visualmente equivalente.
 */
async function generarPdfEquipoSemana({ equipoCodigo, nombreHoja, tipo, items, registros, semana, anio, turno, firmaCompleta }) {
  const DIAS = ["Lunes", "Martes", "Miércoles", "Jueves", "Viernes", "Sábado"];
  const porDia = {}; // dow(1-6) -> registro
  registros.forEach((r) => {
    const dow = new Date(r.fecha + "T12:00:00Z").getUTCDay();
    if (dow >= 1 && dow <= 6) porDia[dow] = r;
  });

  const filasItems = items.map((item) => {
    const celdas = [1, 2, 3, 4, 5, 6].map((d) => {
      const r = porDia[d];
      const estado = r && r.respuestas ? r.respuestas[String(item.numero)] : null;
      return `<td>${celdaEstado(estado)}</td>`;
    }).join("");
    return `<tr><td class="num">${item.numero}</td><td class="elemento">${escapeHtml(item.elemento)}</td>${celdas}</tr>`;
  }).join("");

  const filaHorometro = [1, 2, 3, 4, 5, 6].map((d) => `<td>${porDia[d] ? porDia[d].horometro : ""}</td>`).join("");
  const filaOperador = [1, 2, 3, 4, 5, 6].map((d) => `<td>${porDia[d] ? escapeHtml(porDia[d].operadorNombre) : ""}</td>`).join("");
  const filaObs = [1, 2, 3, 4, 5, 6]
    .map((d) => `<tr><td class="obs-dia">${DIAS[d - 1]}</td><td class="obs-texto" colspan="6">${porDia[d] ? escapeHtml(porDia[d].observaciones) : ""}</td></tr>`)
    .join("");

  const firmaHtml = firmaCompleta
    ? `<div class="firma">Nombre y Firma Jefe de Área:<br><strong>${escapeHtml(CONFIG.nombreJefeArea)}</strong><br><em>(Firmado digitalmente - semana completa 6/6)</em></div>`
    : `<div class="firma">Nombre y Firma Jefe de Área:<br><br>____________________________</div>`;

  let template = fs.readFileSync(TEMPLATE_PATH, "utf8");
  template = template
    .replace("{{TITULO}}", `CHECK LIST DIARIO DE EQUIPO DE CARGA - ${escapeHtml(tipo.toUpperCase())}`)
    .replace("{{SUBTITULO}}", `Frigorífico Multi X | Semana: ${semana} | Año: ${anio} | Turno: ${escapeHtml(turno)}`)
    .replace("{{EQUIPO}}", escapeHtml(equipoCodigo))
    .replace("{{DIAS_HEADER}}", DIAS.map((d) => `<th>${d}</th>`).join(""))
    .replace("{{FILAS_ITEMS}}", filasItems)
    .replace("{{FILA_HOROMETRO}}", filaHorometro)
    .replace("{{FILA_OPERADOR}}", filaOperador)
    .replace("{{FILAS_OBS}}", filaObs)
    .replace("{{FIRMA}}", firmaHtml);

  const chromium = require("@sparticuz/chromium");
  const puppeteer = require("puppeteer-core");

  const browser = await puppeteer.launch({
    args: chromium.args,
    defaultViewport: chromium.defaultViewport,
    executablePath: await chromium.executablePath(),
    headless: chromium.headless
  });

  try {
    const page = await browser.newPage();
    await page.setContent(template, { waitUntil: "networkidle0" });
    const pdfBuffer = await page.pdf({
      format: "Letter",
      landscape: true,
      printBackground: true,
      margin: { top: "0.3in", bottom: "0.3in", left: "0.3in", right: "0.3in" }
    });
    return pdfBuffer;
  } finally {
    await browser.close();
  }
}

module.exports = { generarPdfEquipoSemana };
