const { CONFIG } = require("./config");

// Escapa HTML para que nunca se pueda inyectar markup en los correos
// (arregla la vulnerabilidad de HTML injection que tenía Code.gs).
function escapeHtml(valor) {
  return String(valor ?? "").replace(/[&<>"']/g, (c) => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;"
  }[c]));
}

function calcularDiasAtraso(fechaStr) {
  const hoy = new Date();
  const hoyStr = hoy.toISOString().slice(0, 10);
  const [hY, hM, hD] = hoyStr.split("-").map(Number);
  const [fY, fM, fD] = String(fechaStr).split("-").map(Number);
  const hoyMs = Date.UTC(hY, hM - 1, hD);
  const fechaMs = Date.UTC(fY, fM - 1, fD);
  return Math.floor((hoyMs - fechaMs) / 86400000);
}

function obtenerSemanaISO(fechaStr) {
  const parts = String(fechaStr).split("-");
  const date = new Date(Date.UTC(Number(parts[0]), Number(parts[1]) - 1, Number(parts[2])));
  const dayNum = date.getUTCDay() || 7;
  date.setUTCDate(date.getUTCDate() + 4 - dayNum);
  const yearStart = new Date(Date.UTC(date.getUTCFullYear(), 0, 1));
  return {
    semana: Math.ceil((((date - yearStart) / 86400000) + 1) / 7),
    anio: date.getUTCFullYear()
  };
}

// Valida que el valor sea un número finito y no-negativo (ej: horómetro).
// Arregla el hallazgo de XSS almacenado: ya no se acepta texto libre.
function validarNumeroPositivo(valor, nombreCampo) {
  const n = Number(valor);
  if (!Number.isFinite(n) || n < 0) {
    const err = new Error(`${nombreCampo} inválido: debe ser un número igual o mayor a 0.`);
    err.code = "invalid-argument";
    throw err;
  }
  return n;
}

function nuevoPinNumerico() {
  // PIN de 6 dígitos con padding, generado con el RNG del runtime de Node
  // (suficiente aquí porque va protegido con rate-limiting + expiración de 8h,
  // no es el único control de acceso).
  return String(Math.floor(100000 + Math.random() * 900000));
}

module.exports = {
  escapeHtml,
  calcularDiasAtraso,
  obtenerSemanaISO,
  validarNumeroPositivo,
  nuevoPinNumerico,
  CONFIG
};
