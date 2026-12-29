import { initializeApp } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-app.js";
import { getFunctions, httpsCallable, connectFunctionsEmulator } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-functions.js";
import { getFirestore, collection, getDocs, connectFirestoreEmulator } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";
import { getAuth, signInWithEmailAndPassword, signOut, onAuthStateChanged, connectAuthEmulator } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js";

const app = initializeApp(window.FIREBASE_CONFIG);
const functions = getFunctions(app, "us-central1"); // ajusta la región si desplegaste en otra
const db = getFirestore(app);
const auth = getAuth(app);

// Para probar todo localmente con `firebase emulators:start`, agrega
// ?emulators=1 a la URL.
if (new URLSearchParams(location.search).has("emulators")) {
  connectFunctionsEmulator(functions, "localhost", 5001);
  connectFirestoreEmulator(db, "localhost", 8080);
  connectAuthEmulator(auth, "http://localhost:9099");
}

export { app, functions, db, auth, httpsCallable, collection, getDocs, signInWithEmailAndPassword, signOut, onAuthStateChanged };

// Pequeño helper para escapar HTML en el cliente (defensa en profundidad,
// además de la validación de servidor) antes de insertar texto dinámico
// con innerHTML - cierra el mismo tipo de XSS que encontramos en el panel
// admin original de Apps Script.
export function escapeHtml(valor) {
  const d = document.createElement("div");
  d.textContent = String(valor ?? "");
  return d.innerHTML;
}
