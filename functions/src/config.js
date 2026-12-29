// ============================================================================
// Configuración general del sistema (equivalente a las const de Code.gs)
// ============================================================================

const CONFIG = {
  // TODO: reemplaza/confirma los correos reales de destino de los reportes.
  destinatariosReporte: [
    "foyarzun@multi-xsalmon.com"
    // "segundo.correo@multi-xsalmon.com",
  ],

  remitente: "Check List Multi X <checklist@tu-dominio-verificado.com>", // TODO: dominio verificado en Resend

  maxDiasAtrasoSinPin: 4,
  duracionPinHoras: 8,
  get duracionPinMs() {
    return this.duracionPinHoras * 60 * 60 * 1000;
  },

  turnosSistema: ["Turno A", "Turno B"],

  offsetEstado: { Bueno: 0, Regular: 1, Malo: 2, "No Aplica": 3 },

  meses: [
    "enero", "febrero", "marzo", "abril", "mayo", "junio",
    "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre"
  ],

  nombreJefeArea: "Fernando Oyarzun",

  // Rate limiting: intentos fallidos permitidos antes de bloquear, y minutos
  // de bloqueo. Aplica a validarCodigoOperador y validarPinFechaAtrasada.
  rateLimit: {
    maxIntentos: 5,
    bloqueoMinutos: 15,
    ventanaMinutos: 15
  },

  // Equipos MAQSUR (antes CONFIG_HOJAS_MAQSUR). codigo -> metadata.
  equiposMaqsur: {
    "MAQSUR 2446": { nombre: "Grúa Horquilla", tipo: "Grúa Horquilla" },
    "BT 897": { nombre: "Transpaleta 897", tipo: "Transpaleta" },
    "BT 8039": { nombre: "Transpaleta 8039", tipo: "Transpaleta" },
    "BT 9004": { nombre: "Apilador 9004", tipo: "Apilador" },
    "BT 9005": { nombre: "Apilador 9005", tipo: "Apilador" }
  }
};

module.exports = { CONFIG };
