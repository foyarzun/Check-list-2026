// Punto de entrada de Cloud Functions - re-exporta todas las funciones.
const operadores = require("./src/operadores");
const pinFechaAtrasada = require("./src/pinFechaAtrasada");
const registros = require("./src/registros");
const admin = require("./src/admin");
const { RESEND_API_KEY } = require("./src/email");

exports.validarCodigoOperador = operadores.validarCodigoOperador;

exports.solicitarPinFechaAtrasada = pinFechaAtrasada.solicitarPinFechaAtrasada;
exports.validarPinFechaAtrasada = pinFechaAtrasada.validarPinFechaAtrasada;

exports.guardarRegistro = registros.guardarRegistro;
exports.onRegistroCreado = registros.onRegistroCreado;

exports.obtenerResumenAdmin = admin.obtenerResumenAdmin;
exports.generarPdfEquipoAdmin = admin.generarPdfEquipoAdmin;
exports.cierreSemanalAutomatico = admin.cierreSemanalAutomatico;

// Secreto declarado para que `firebase deploy` sepa que estas funciones lo
// necesitan (se enlaza en cada función vía runWith/secrets si se usa v1,
// aquí con v2 basta con importarlo antes de llamarlo en email.js).
module.exports.RESEND_API_KEY = RESEND_API_KEY;
