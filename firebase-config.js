// firebase-config.js - Replace with YOUR Firebase config

import { initializeApp } from "https://www.gstatic.com/firebasejs/10.8.0/firebase-app.js";
import { getAuth } from "https://www.gstatic.com/firebasejs/10.8.0/firebase-auth.js";
import { getFirestore } from "https://www.gstatic.com/firebasejs/10.8.0/firebase-firestore.js";

// 🔥 REPLACE THIS with your Firebase config from Step B above!
const firebaseConfig = {
  apiKey: "AIzaSyDMsnfXyQRn2dOy276vVbl4jdgCRrsMhac",
  authDomain: "ticktask-42234.firebaseapp.com",
  projectId: "ticktask-42234",
  storageBucket: "ticktask-42234.firebasestorage.app",
  messagingSenderId: "716457450140",
  appId: "1:716457450140:web:edb84cffd792c95f3ceb59",
  measurementId: "G-RMRM318Q80"
};

// Initialize Firebase
const app = initializeApp(firebaseConfig);
export const auth = getAuth(app);
export const db = getFirestore(app);