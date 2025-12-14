// Immediately displays a toast
export function showToast(message, type) {
    const toastContainer = document.getElementById('toastContainer');

    const styles = {
        success: { color: '#d1fae5', icon: 'bx bx-check-circle text-success' },
        danger: { color: '#fee2e2', icon: 'bx bx-error text-danger' },
        warning: { color: '#fef9c3', icon: 'bx bx-info-circle text-warning' },
        info: { color: '#e0f2fe', icon: 'bx bx-info-circle text-info' }
    };

    const { color, icon } = styles[type] || styles.info;

    const toast = document.createElement('div');
    toast.className = `toast align-items-center border-0`;
    toast.setAttribute('role', 'alert');
    toast.setAttribute('aria-live', 'assertive');
    toast.setAttribute('aria-atomic', 'true');

    toast.innerHTML = `
        <div class="d-flex align-items-center gap-2 px-3 py-2 rounded-3 shadow-lg"
             style="background: ${color}cc; backdrop-filter: blur(8px);">
            <i class="${icon} fs-4"></i>
            <div class="toast-body fw-semibold flex-grow-1">${message}</div>
            <button type="button" class="btn-close ms-auto" data-bs-dismiss="toast" aria-label="Close"></button>
        </div>
    `;

    toastContainer.appendChild(toast);

    const bsToast = new bootstrap.Toast(toast, { delay: 2800 });
    bsToast.show();

    toast.addEventListener('hidden.bs.toast', () => toast.remove());
}

// Saves a toast to show after reload/redirection
export function saveToastLater(message, type) {
    localStorage.setItem("toastMessage", message);
    localStorage.setItem("toastType", type);
}

// Checks for a pending toast when the page loads
export function checkPendingToast() {
    const message = localStorage.getItem("toastMessage");
    const type = localStorage.getItem("toastType");

    if (message && type) {
        showToast(message, type);
        localStorage.removeItem("toastMessage");
        localStorage.removeItem("toastType");
    }
}

if (typeof window !== 'undefined') {
    window.showToast = showToast;
    window.saveToastLater = saveToastLater;
    window.checkPendingToast = checkPendingToast;
}