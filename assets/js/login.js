import { showToast, checkPendingToast, saveToastLater } from './toast.js';
import { showLoading, hideLoading } from './loading.js';

const apiURL = "http://localhost:3000/users";
const indexURL = "index.html";

let usersDB = [];
let currentUser = {};

// Block access if already logged in
(function protectAuthPages() {
    const currentUser =
        JSON.parse(localStorage.getItem("currentUser")) ||
        JSON.parse(sessionStorage.getItem("currentUser"));

    if (currentUser) {
        window.location.href = "index.html";
    }
})();

// Password hash
async function hashPassword(password) {
    const encoder = new TextEncoder();
    const data = encoder.encode(password);
    const hashBuffer = await crypto.subtle.digest('SHA-256', data);
    const hashArray = Array.from(new Uint8Array(hashBuffer));
    return hashArray.map(b => b.toString(16).padStart(2, '0')).join('');
}

// Highlight error fields
function highlightErrorField(fieldId) {
    const field = document.getElementById(fieldId);
    if (!field) return;
    field.classList.add("is-invalid");
    field.focus();
    field.addEventListener("input", () => field.classList.remove("is-invalid"), { once: true });
}

// Login validation
async function validateLoginFields(login, password, keepLoggedIn) {
    const hashedPassword = await hashPassword(password);
    const user = usersDB.find(u => u.email === login || u.username === login);

    if (!user) {
        showToast("E-mail ou nome de usuário não existe!", "danger");
        highlightErrorField("login");
        return false;
    }

    if (user.password !== hashedPassword) {
        showToast("Senha incorreta!", "danger");
        highlightErrorField("passwordLogin");
        return false;
    }

    currentUser = {
        id: user.id,
        username: user.username,
        name: user.name,
        email: user.email,
        photo: user.photo || null
    };

    if (keepLoggedIn) {
        localStorage.setItem("currentUser", JSON.stringify(currentUser));
    } else {
        sessionStorage.setItem("currentUser", JSON.stringify(currentUser));
    }

    return true;
}

// Handle login form
function handleLoginForm() {
    const loginForm = document.getElementById("loginForm");
    if (!loginForm) return;

    loginForm.addEventListener("submit", async e => {
        e.preventDefault();

        const login = document.getElementById("login").value.trim();
        const password = document.getElementById("passwordLogin").value;
        const keepLoggedIn = document.getElementById("keepLogged").checked;

        const success = await validateLoginFields(login, password, keepLoggedIn);
        if (!success) return;

        showLoading();
        saveToastLater("Login realizado com sucesso!", "success");
        setTimeout(() => window.location.href = indexURL, 1400);
    });
}

// Initialize users database
function initApp() {
    const userJSON = localStorage.getItem("currentUser") || sessionStorage.getItem("currentUser");
    if (userJSON) currentUser = JSON.parse(userJSON);

    fetch(apiURL)
        .then(res => res.json())
        .then(data => usersDB = data)
        .catch(() => showToast("Erro ao conectar-se ao servidor!", "danger"));
}
initApp();

// Execute when the page loads
document.addEventListener("DOMContentLoaded", async () => {
    // Check pending toast
    checkPendingToast();

    // Add pending user (from register)
    const pending = localStorage.getItem("userToRegister");
    if (pending) {
        const user = JSON.parse(pending);

        try {
            const res = await fetch(apiURL, {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                    id: crypto.randomUUID(),
                    name: user.name,
                    email: user.email,
                    username: user.username,
                    password: user.password,
                    photo: null
                })
            });

            if (!res.ok) throw new Error("Falha ao criar usuário");

            localStorage.removeItem("userToRegister");
            saveToastLater("Conta criada com sucesso!", "success");
        } catch (err) {
            console.error(err);
            showToast("Erro ao criar usuário!", "danger");
        }
    }

    // Toggle password visibility
    const passwordInput = document.getElementById("passwordLogin");
    const toggleBtn = document.getElementById("togglePassword");
    if (passwordInput && toggleBtn) {
        toggleBtn.addEventListener("click", () => {
            const isHidden = passwordInput.type === "password";
            passwordInput.type = isHidden ? "text" : "password";
            toggleBtn.classList.toggle("bx-hide", !isHidden);
            toggleBtn.classList.toggle("bx-show", isHidden);
        });
    }

    // Initialization
    handleLoginForm();
});