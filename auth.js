// auth.js - Firebase Authentication

import { auth, db } from './firebase-config.js';
import { 
    signInWithEmailAndPassword, 
    createUserWithEmailAndPassword,
    setPersistence,
    browserLocalPersistence
} from "https://www.gstatic.com/firebasejs/10.8.0/firebase-auth.js";
import { doc, setDoc } from "https://www.gstatic.com/firebasejs/10.8.0/firebase-firestore.js";

// Set persistence to LOCAL (stay logged in)
setPersistence(auth, browserLocalPersistence).catch((error) => {
    console.error("Persistence error:", error);
});

// Check if user is already logged in
auth.onAuthStateChanged((user) => {
    if (user) {
        window.location.href = "dashboard.html";
    }
});

// DOM Elements
const loginBtn = document.getElementById("loginBtn");
const signupBtn = document.getElementById("signupBtn");
const errorDiv = document.getElementById("errorMessage");
const successDiv = document.getElementById("successMessage");
const tabBtns = document.querySelectorAll(".tab-btn");
const loginForm = document.getElementById("loginForm");
const signupForm = document.getElementById("signupForm");

// Tab switching
tabBtns.forEach(btn => {
    btn.addEventListener("click", () => {
        const tab = btn.dataset.tab;
        tabBtns.forEach(b => b.classList.remove("active"));
        btn.classList.add("active");
        
        if (tab === "login") {
            loginForm.classList.add("active");
            signupForm.classList.remove("active");
        } else {
            loginForm.classList.remove("active");
            signupForm.classList.add("active");
        }
        hideMessages();
    });
});

function showError(message) {
    errorDiv.textContent = message;
    errorDiv.classList.add("show");
    setTimeout(() => {
        errorDiv.classList.remove("show");
    }, 5000);
}

function showSuccess(message) {
    successDiv.textContent = message;
    successDiv.classList.add("show");
    setTimeout(() => {
        successDiv.classList.remove("show");
    }, 3000);
}

function hideMessages() {
    errorDiv.classList.remove("show");
    successDiv.classList.remove("show");
}

function setLoading(button, isLoading) {
    if (isLoading) {
        button.disabled = true;
        button.innerHTML = '<span class="loading-spinner"></span> Please wait...';
    } else {
        button.disabled = false;
        button.innerHTML = button.id === "loginBtn" ? "Sign In" : "Create Account";
    }
}

// LOGIN
if (loginBtn) {
    loginBtn.addEventListener("click", async () => {
        const email = document.getElementById("loginEmail").value.trim();
        const password = document.getElementById("loginPassword").value;
        
        if (!email || !password) {
            showError("Please enter both email and password");
            return;
        }
        
        setLoading(loginBtn, true);
        hideMessages();
        
        try {
            const userCredential = await signInWithEmailAndPassword(auth, email, password);
            console.log("Login successful:", userCredential.user.email);
            showSuccess("Login successful! Redirecting...");
            
            setTimeout(() => {
                window.location.href = "dashboard.html";
            }, 1500);
            
        } catch (error) {
            console.error("Login error:", error);
            let errorMessage = "Login failed. ";
            
            switch (error.code) {
                case 'auth/invalid-credential':
                case 'auth/user-not-found':
                case 'auth/wrong-password':
                    errorMessage += "Invalid email or password.";
                    break;
                case 'auth/too-many-requests':
                    errorMessage += "Too many failed attempts. Please try again later.";
                    break;
                default:
                    errorMessage += error.message;
            }
            
            showError(errorMessage);
            setLoading(loginBtn, false);
        }
    });
}

// SIGNUP
if (signupBtn) {
    signupBtn.addEventListener("click", async () => {
        const name = document.getElementById("signupName").value.trim();
        const email = document.getElementById("signupEmail").value.trim();
        const password = document.getElementById("signupPassword").value;
        const confirmPassword = document.getElementById("signupConfirmPassword").value;
        
        if (!name || !email || !password || !confirmPassword) {
            showError("Please fill in all fields");
            return;
        }
        
        if (password.length < 6) {
            showError("Password must be at least 6 characters");
            return;
        }
        
        if (password !== confirmPassword) {
            showError("Passwords do not match");
            return;
        }
        
        setLoading(signupBtn, true);
        hideMessages();
        
        try {
            const userCredential = await createUserWithEmailAndPassword(auth, email, password);
            const user = userCredential.user;
            
            await setDoc(doc(db, "users", user.uid), {
                name: name,
                email: email,
                createdAt: new Date().toISOString(),
                totalTasks: 0,
                completedTasks: 0
            });
            
            console.log("Signup successful:", user.email);
            showSuccess("Account created successfully! Redirecting...");
            
            setTimeout(() => {
                window.location.href = "dashboard.html";
            }, 1500);
            
        } catch (error) {
            console.error("Signup error:", error);
            let errorMessage = "Signup failed. ";
            
            switch (error.code) {
                case 'auth/email-already-in-use':
                    errorMessage += "Email already registered. Please sign in instead.";
                    break;
                case 'auth/invalid-email':
                    errorMessage += "Invalid email address.";
                    break;
                case 'auth/weak-password':
                    errorMessage += "Password is too weak.";
                    break;
                default:
                    errorMessage += error.message;
            }
            
            showError(errorMessage);
            setLoading(signupBtn, false);
        }
    });
}

// Enter key support
document.querySelectorAll("input").forEach(input => {
    input.addEventListener("keypress", (e) => {
        if (e.key === "Enter") {
            const activeTab = document.querySelector(".tab-btn.active").dataset.tab;
            if (activeTab === "login" && loginBtn) {
                loginBtn.click();
            } else if (activeTab === "signup" && signupBtn) {
                signupBtn.click();
            }
        }
    });
});