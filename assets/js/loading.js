export function showLoading() {
    const screen = document.getElementById("loading-screen");
    if (screen) screen.style.display = "flex";
}

export function hideLoading() {
    const screen = document.getElementById("loading-screen");
    if (screen) screen.style.display = "none";
}