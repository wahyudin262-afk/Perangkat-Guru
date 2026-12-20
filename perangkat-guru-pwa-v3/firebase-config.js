// Konfigurasi Firebase Project: perangkat-guru-fb1d6
import { initializeApp } from "https://www.gstatic.com/firebasejs/11.1.0/firebase-app.js";
import { getAuth } from "https://www.gstatic.com/firebasejs/11.1.0/firebase-auth.js";
import { getFirestore } from "https://www.gstatic.com/firebasejs/11.1.0/firebase-firestore.js";

const firebaseConfig = {
  apiKey: "AIzaSyAThNC7eDzCYvevYIbqSVl4PtcEQpVn6HM",
  authDomain: "perangkat-guru-fb1d6.firebaseapp.com",
  projectId: "perangkat-guru-fb1d6",
  storageBucket: "perangkat-guru-fb1d6.firebasestorage.app",
  messagingSenderId: "1059864423129",
  appId: "1:1059864423129:web:65d9f3c926a96e5651ecc8",
  measurementId: "G-DNEQL9EFGV"
};

export const app = initializeApp(firebaseConfig);
export const auth = getAuth(app);
export const db = getFirestore(app);
