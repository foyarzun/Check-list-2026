/**
 * Script de una sola vez: carga el catálogo de equipos, ítems y operadores
 * (los mismos datos reales que estaban hardcodeados en Code.gs) a Firestore.
 *
 * Uso:
 *   cd functions
 *   npm install
 *   GOOGLE_APPLICATION_CREDENTIALS=/ruta/a/tu-service-account.json node scripts/seed.js
 *
 * (o bien, logueado con `gcloud auth application-default login` /
 *  `firebase login` en una máquina con acceso al proyecto, sin necesidad
 *  de credenciales explícitas).
 */
const { initializeApp } = require("firebase-admin/app");
const { getFirestore } = require("firebase-admin/firestore");

initializeApp();
const db = getFirestore();

// ---- Catálogo de equipos (antes CONFIG_HOJAS_MAQSUR / hoja "Equipos") ----
const EQUIPOS = {
  "MAQSUR 2446": { nombreHoja: "Grúa Horquilla", tipo: "Grúa Horquilla" },
  "BT 897": { nombreHoja: "Transpaleta 897", tipo: "Transpaleta" },
  "BT 8039": { nombreHoja: "Transpaleta 8039", tipo: "Transpaleta" },
  "BT 9004": { nombreHoja: "Apilador 9004", tipo: "Apilador" },
  "BT 9005": { nombreHoja: "Apilador 9005", tipo: "Apilador" }
};

// ---- Ítems de checklist por tipo de equipo ----------------------------
// TODO: completa esta lista con el contenido real de tu hoja
// "Items_CheckList" (número, elemento, criticidad) - estos son solo
// placeholders de ejemplo para que el sistema funcione de inmediato.
const ITEMS_POR_TIPO = {
  "Grúa Horquilla": [
    { numero: 1, elemento: "Frenos", criticidad: "crítico" },
    { numero: 2, elemento: "Dirección", criticidad: "crítico" },
    { numero: 3, elemento: "Horquillas / mástil", criticidad: "crítico" },
    { numero: 4, elemento: "Luces y alarma de retroceso", criticidad: "regular" },
    { numero: 5, elemento: "Nivel de aceite hidráulico", criticidad: "regular" },
    { numero: 6, elemento: "Neumáticos", criticidad: "regular" },
    { numero: 7, elemento: "Extintor", criticidad: "crítico" },
    { numero: 8, elemento: "Cinturón de seguridad", criticidad: "crítico" },
    { numero: 9, elemento: "Bocina", criticidad: "regular" },
    { numero: 10, elemento: "Fugas visibles", criticidad: "crítico" },
    { numero: 11, elemento: "Limpieza general", criticidad: "no crítico" },
    { numero: 12, elemento: "Documentación al día", criticidad: "no crítico" },
    { numero: 13, elemento: "Batería / carga", criticidad: "no crítico" }
  ],
  "Transpaleta": [
    { numero: 1, elemento: "Frenos", criticidad: "crítico" },
    { numero: 2, elemento: "Horquillas", criticidad: "crítico" },
    { numero: 3, elemento: "Ruedas", criticidad: "regular" },
    { numero: 4, elemento: "Batería / carga", criticidad: "regular" },
    { numero: 5, elemento: "Bocina / alarma", criticidad: "regular" },
    { numero: 6, elemento: "Fugas hidráulicas", criticidad: "crítico" },
    { numero: 7, elemento: "Limpieza general", criticidad: "no crítico" },
    { numero: 8, elemento: "Cables y conexiones", criticidad: "no crítico" }
  ],
  "Apilador": [
    { numero: 1, elemento: "Frenos", criticidad: "crítico" },
    { numero: 2, elemento: "Mástil / elevación", criticidad: "crítico" },
    { numero: 3, elemento: "Horquillas", criticidad: "crítico" },
    { numero: 4, elemento: "Batería / carga", criticidad: "regular" },
    { numero: 5, elemento: "Ruedas", criticidad: "regular" },
    { numero: 6, elemento: "Bocina / alarma", criticidad: "regular" },
    { numero: 7, elemento: "Fugas hidráulicas", criticidad: "crítico" },
    { numero: 8, elemento: "Limpieza general", criticidad: "no crítico" }
  ]
};

// ---- Operadores (antes USUARIOS_OPERADORES en Code.gs) -----------------
const OPERADORES = {
  "342464": { nombre: "Javier Ojeda", equipos: ["BT 9004", "BT 9005"], activo: true },
  "101002": { nombre: "Victor Barrientos", equipos: ["BT 9004", "BT 9005"], activo: true },
  "714513": { nombre: "Jose Luis Mendoza", equipos: ["BT 9004", "BT 9005"], activo: true },
  "345967": { nombre: "Franco Villarroel", equipos: ["BT 9004", "BT 9005"], activo: true },
  "202001": { nombre: "Sergio Ruiz", equipos: ["BT 897", "BT 8039"], activo: true },
  "202002": { nombre: "Yonatan Mansilla", equipos: ["BT 897", "BT 8039"], activo: true },
  "202003": { nombre: "Dilan Ayluardo", equipos: ["BT 897", "BT 8039"], activo: true },
  "303001": { nombre: "Kevin Conejeros", equipos: ["BT 897", "BT 8039", "MAQSUR 2446"], activo: true }
};

async function seed() {
  const batch = db.batch();

  Object.entries(EQUIPOS).forEach(([codigo, data]) => {
    batch.set(db.collection("equipos").doc(codigo), data);
  });

  Object.entries(ITEMS_POR_TIPO).forEach(([tipo, items]) => {
    batch.set(db.collection("itemsCheckList").doc(tipo), { items });
  });

  Object.entries(OPERADORES).forEach(([codigo, data]) => {
    batch.set(db.collection("operadores").doc(codigo), data);
  });

  await batch.commit();
  console.log(`Listo: ${Object.keys(EQUIPOS).length} equipos, ${Object.keys(ITEMS_POR_TIPO).length} tipos de ítems, ${Object.keys(OPERADORES).length} operadores.`);
}

seed().then(() => process.exit(0)).catch((e) => {
  console.error(e);
  process.exit(1);
});
