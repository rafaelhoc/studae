import { showToast, checkPendingToast, saveToastLater } from './toast.js';
import { showLoading } from './loading.js';
import { checkAndUpdateAchievements } from './achievements.js';

// DOM Elements
const menu = document.getElementById('menu');
const sidebar = document.getElementById('sidebar');
const main = document.getElementById('main');
const profileBtn = document.getElementById("profileBtn");
const profileModalEl = document.getElementById("profileModal");

// Toggle menu lateral
menu.addEventListener('click', () => {
    sidebar.classList.toggle('menu-toggle');
    menu.classList.toggle('menu-toggle');
    main.classList.toggle('menu-toggle');
});

// Login page URL
const loginURL = "/login.html";

document.addEventListener("DOMContentLoaded", () => {
    checkPendingToast();
});

// Logout
const logoutBtn = document.getElementById("logoutBtn");
if (logoutBtn) {
    logoutBtn.addEventListener("click", (e) => {
        e.preventDefault();
        showLoading();
        localStorage.removeItem("currentUser");
        sessionStorage.removeItem("currentUser");
        saveToastLater("Você saiu da sua conta.", "success");
        setTimeout(() => { window.location.href = loginURL; }, 1400);
    });
}

// Private pages protection
(function protectPrivatePages() {
    const pagePath = window.location.pathname.toLowerCase();
    const isLogin = pagePath.includes("login.html");
    const isRegister = pagePath.includes("register.html");
    const currentUserJSON = localStorage.getItem("currentUser") || sessionStorage.getItem("currentUser");
    if (!currentUserJSON && !isLogin && !isRegister) {
        localStorage.removeItem("toastMessage");
        localStorage.removeItem("toastType");
        window.location.href = loginURL;
    }
})();

// Function to render user avatar
function renderUserAvatar(avatarElementId) {
    const avatarEl = document.getElementById(avatarElementId);
    if (!avatarEl) return;
    const userJSON = localStorage.getItem("currentUser") || sessionStorage.getItem("currentUser");
    avatarEl.innerHTML = "";
    if (!userJSON) {
        avatarEl.textContent = "?";
        return;
    }
    const user = JSON.parse(userJSON);
    if (user.photo) {
        const img = document.createElement("img");
        img.src = user.photo;
        img.alt = user.name || "Avatar";
        avatarEl.appendChild(img);
    } else {
        avatarEl.textContent = user.name ? user.name.charAt(0).toUpperCase() : "?";
    }
}

// Initial render
renderUserAvatar("userAvatar");
renderUserAvatar("profileAvatar");

// User profile modal
let newPhoto = null;

if (profileBtn && profileModalEl) {
    const avatarContainer = document.getElementById("profileAvatar");
    const photoActions = document.getElementById("photoActions");
    const photoInput = document.getElementById("profilePhotoInput");

    let definePhotoBtn, removePhotoBtn;

    function createPhotoButtons(hasPhoto) {
        photoActions.innerHTML = "";

        // Define/Change photo
        definePhotoBtn = document.createElement("button");
        definePhotoBtn.className = "text-primary border-0 bg-transparent py-2";
        definePhotoBtn.textContent = hasPhoto ? "Alterar foto" : "Definir foto";
        definePhotoBtn.addEventListener("click", () => photoInput.click());
        photoActions.appendChild(definePhotoBtn);

        if (hasPhoto) {
            const separator = document.createElement("span");
            separator.textContent = " | ";
            separator.style.color = "#6c757d";
            photoActions.appendChild(separator);

            // Remove photo
            removePhotoBtn = document.createElement("button");
            removePhotoBtn.className = "text-danger border-0 bg-transparent py-2";
            removePhotoBtn.textContent = "Remover foto";
            removePhotoBtn.addEventListener("click", removePhoto);
            photoActions.appendChild(removePhotoBtn);
        }
    }

    function renderUserAvatarModal() {
        avatarContainer.innerHTML = "";
        const userJSON = localStorage.getItem("currentUser") || sessionStorage.getItem("currentUser");
        const user = userJSON ? JSON.parse(userJSON) : null;
        const hasPhoto = user ? (user.photo || newPhoto) : false;

        if (hasPhoto) {
            const img = document.createElement("img");
            img.src = newPhoto || user.photo;
            img.alt = user ? user.name || "Avatar" : "Avatar";
            avatarContainer.appendChild(img);
        } else if (user) {
            avatarContainer.textContent = user.name ? user.name.charAt(0).toUpperCase() : "?";
        } else {
            avatarContainer.textContent = "?";
        }

        createPhotoButtons(hasPhoto);
    }

    function removePhoto() {
        newPhoto = null;
        const userJSON = localStorage.getItem("currentUser") || sessionStorage.getItem("currentUser");
        if (!userJSON) return;
        const user = JSON.parse(userJSON);
        user.photo = null;
        if (localStorage.getItem("currentUser")) localStorage.setItem("currentUser", JSON.stringify(user));
        else sessionStorage.setItem("currentUser", JSON.stringify(user));
        renderUserAvatar("userAvatar");
        renderUserAvatarModal();
    }

    // Open modal
    profileBtn.addEventListener("click", () => {
        const userJSON = localStorage.getItem("currentUser") || sessionStorage.getItem("currentUser");
        if (!userJSON) return;
        const user = JSON.parse(userJSON);
        document.getElementById("profileName").value = user.name || "";
        document.getElementById("profileUsername").value = user.username || "";
        document.getElementById("profileEmail").value = user.email || "";
        renderUserAvatarModal();
        new bootstrap.Modal(profileModalEl).show();
    });

    // Reset modal on close
    profileModalEl.addEventListener('hidden.bs.modal', () => {
        newPhoto = null;
        renderUserAvatarModal(); // Reset to photo storage
        photoInput.value = ""; // Clear the file input
    });

    // Select a photo
    photoInput.addEventListener("click", () => {
        photoInput.value = ""; // Clears the value before opening the selector
    });

    photoInput.addEventListener("change", () => {
        const file = photoInput.files[0];
        if (!file) return;

        const reader = new FileReader();
        reader.onload = function (e) {
            newPhoto = e.target.result;
            renderUserAvatarModal();
        };
        reader.readAsDataURL(file);
    });

    // Save changes
    document.getElementById("saveProfileBtn").addEventListener("click", async () => {
        const userJSON = localStorage.getItem("currentUser") || sessionStorage.getItem("currentUser");
        if (!userJSON) return;
        const user = JSON.parse(userJSON);
        user.name = document.getElementById("profileName").value.trim();
        user.username = document.getElementById("profileUsername").value.trim();
        user.email = document.getElementById("profileEmail").value.trim();
        if (newPhoto) {
            user.photo = newPhoto;
            newPhoto = null;
        }
        if (localStorage.getItem("currentUser")) localStorage.setItem("currentUser", JSON.stringify(user));
        else sessionStorage.setItem("currentUser", JSON.stringify(user));
        renderUserAvatar("userAvatar");
        renderUserAvatar("profileAvatar");
        const modal = bootstrap.Modal.getInstance(profileModalEl);
        if (modal) modal.hide();
        saveToastLater("Perfil atualizado com sucesso!", "success");

        try {
            await fetch(`http://localhost:3000/users/${user.id}`, {
                method: "PATCH",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify(user),
            });
        } catch (err) {
            console.error("Erro ao atualizar backend:", err);
            showToast("Erro ao salvar alterações no servidor!", "danger");
        }
    });
}