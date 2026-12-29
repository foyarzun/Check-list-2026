const { defineSecret } = require("firebase-functions/params");
const { CONFIG } = require("./config");

const RESEND_API_KEY = defineSecret("RESEND_API_KEY");

async function enviarCorreo({ subject, html, text, attachments }) {
  // Import perezoso para que el secreto ya esté inyectado al momento de usarlo.
  const { Resend } = require("resend");
  const resend = new Resend(RESEND_API_KEY.value());

  await resend.emails.send({
    from: CONFIG.remitente,
    to: CONFIG.destinatariosReporte,
    subject,
    html,
    text,
    attachments // [{ filename, content: Buffer }]
  });
}

module.exports = { enviarCorreo, RESEND_API_KEY };
