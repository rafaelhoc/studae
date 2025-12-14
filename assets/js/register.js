import { showToast } from './toast.js';
import { showLoading, hideLoading } from './loading.js';

const loginURL = "login.html";
const apiURL = "http://localhost:3000/users";
let usersDB = [];

// Block access if already logged in
(function protectAuthPages() {
    const currentUser =
        JSON.parse(localStorage.getItem("currentUser")) ||
        JSON.parse(sessionStorage.getItem("currentUser"));

    if (currentUser) {
        window.location.href = "index.html";
    }
})();

// Fetch users for validation
function initUsers() {
    fetch(apiURL)
        .then(res => res.json())
        .then(data => usersDB = data)
        .catch(() => showToast("Erro ao conectar-se ao servidor!", "danger"));
}
initUsers();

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

// Register validation
function validateRegisterFields(name, email, username, password, confirmPassword) {
    const invalidUsername = /[^a-zA-Z0-9_]/;

    if (invalidUsername.test(username)) {
        showToast("Nome de usuário inválido! Use apenas letras, números ou underline (_).", "danger");
        highlightErrorField("username");
        return false;
    }

    if (username.length < 3) {
        showToast("Nome de usuário deve ter ao menos 3 caracteres.", "danger");
        highlightErrorField("username");
        return false;
    }

    if (usersDB.some(u => u.username === username)) {
        showToast("Este nome de usuário já está em uso!", "danger");
        highlightErrorField("username");
        return false;
    }

    if (usersDB.some(u => u.email === email)) {
        showToast("Este e-mail já está cadastrado!", "danger");
        highlightErrorField("email");
        return false;
    }

    if (password !== confirmPassword) {
        showToast("As senhas não conferem!", "danger");
        highlightErrorField("confirmPassword");
        return false;
    }

    return true;
}

// Toggle visibility for password fields
function initPasswordToggles() {
    const toggles = [
        { inputId: "password", toggleId: "togglePassword" },
        { inputId: "confirmPassword", toggleId: "toggleConfirmPassword" }
    ];

    toggles.forEach(({ inputId, toggleId }) => {
        const input = document.getElementById(inputId);
        const toggle = document.getElementById(toggleId);
        if (!input || !toggle) return;

        toggle.addEventListener("click", () => {
            const isHidden = input.type === "password";
            input.type = isHidden ? "text" : "password";
            toggle.classList.toggle("bx-hide", !isHidden);
            toggle.classList.toggle("bx-show", isHidden);
        });
    });
}

// Handle register form
function handleRegisterForm() {
    const form = document.getElementById("registerForm");
    if (!form) return;

    form.addEventListener("submit", async e => {
        e.preventDefault();

        const name = document.getElementById("name").value.trim();
        const email = document.getElementById("email").value.trim();
        const username = document.getElementById("username").value.trim();
        const password = document.getElementById("password").value;
        const confirmPassword = document.getElementById("confirmPassword").value;

        if (!validateRegisterFields(name, email, username, password, confirmPassword)) return;

        showLoading();

        try {
            const hashedPassword = await hashPassword(password);

            localStorage.setItem(
                "userToRegister",
                JSON.stringify({
                    name,
                    email,
                    username,
                    password: hashedPassword,
                    photo: null,
                    titleStatus: null
                })
            );

            setTimeout(() => {
                window.location.href = loginURL;
            }, 1400);

        } catch (err) {
            console.error(err);
            hideLoading();
            showToast("Erro ao processar o cadastro!", "danger");
        }
    });
}

// Initialization
document.addEventListener("DOMContentLoaded", () => {
    handleRegisterForm();
    initPasswordToggles();
});