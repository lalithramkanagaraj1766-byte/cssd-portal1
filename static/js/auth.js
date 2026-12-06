// ==========================================================================
// js/auth.js — client-side demo authentication (localStorage users + sessionStorage session)
// NOTE: front-end only. For real patient/hospital data replace with a server/Supabase auth.
// ==========================================================================
const CURRENT_PAGE = (location.pathname.split("/").pop() || "index.html");

function ensureLoginModal() {
    if (document.getElementById("login-modal")) return;
    const div = document.createElement("div");
    div.id = "login-modal"; div.className = "modal hidden";
    div.innerHTML = `
      <div class="modal-content">
        <div class="modal-header"><h3 data-i18n="login_title">Staff & Admin Login</h3>
          <button type="button" class="btn-close" onclick="closeLoginModal()">&times;</button></div>
        <form onsubmit="return loginUser(event)">
          <div class="form-group"><label for="login-email" data-i18n="email">Email Address</label>
            <input type="email" id="login-email" placeholder="admin@cssd.local" required autocomplete="username"></div>
          <div class="form-group" style="margin-top:0.85rem;"><label for="login-password" data-i18n="password">Password</label>
            <input type="password" id="login-password" placeholder="Enter password" required autocomplete="current-password"></div>
          <p id="login-error" class="error-text"></p>
          <button type="submit" class="btn-primary full-width" style="margin-top:0.75rem;" data-i18n="sign_in">Sign In</button>
        </form>
      </div>`;
    document.body.appendChild(div);
}
function openLoginModal() { ensureLoginModal(); document.getElementById("login-modal").classList.remove("hidden"); document.getElementById("login-email")?.focus(); }
function closeLoginModal() { document.getElementById("login-modal")?.classList.add("hidden"); }

function loginUser(e) {
    if (e) e.preventDefault();                       // FIX #2: stop form submit page-refresh
    const email = document.getElementById("login-email").value.trim().toLowerCase();
    const pw = document.getElementById("login-password").value;
    const err = document.getElementById("login-error");
    const u = dbGet(KEYS.users).find(x => x.email.toLowerCase() === email && x.password === pw);
    if (!u || u.status === "Inactive") {
        err.textContent = u ? "This account is deactivated." : "Invalid email or password.";
        logAudit("LOGIN_FAILED", "auth", email, "Failed login attempt");
        return false;
    }
    sessionStorage.setItem(KEYS.session, JSON.stringify({ id: u.id, name: u.name, email: u.email, role: u.role }));
    logAudit("LOGIN", "auth", u.id, u.name + " logged in");   // FIX #6: shows in Recent Activity
    location.reload();
    return false;
}
function logoutUser() {
    const u = getCurrentUser();
    if (u) logAudit("LOGOUT", "auth", u.id, u.name + " logged out");
    sessionStorage.removeItem(KEYS.session);
    location.href = "index.html";
}
function requireUser() {
    const u = getCurrentUser();
    if (!u) { openLoginModal(); const e = document.getElementById("login-error"); if (e) e.textContent = "Please log in to continue."; }
    return u;
}
function renderAuthArea() {
    const area = document.getElementById("header-auth-area"); if (!area) return;
    const u = getCurrentUser();
    area.innerHTML = u
        ? `<span class="user-chip">${esc(u.name)} (${esc(u.role)})</span> <button type="button" class="btn-secondary" onclick="logoutUser()" data-i18n="logout">Logout</button>`
        : `<button type="button" class="btn-primary" onclick="openLoginModal()" data-i18n="login">Login</button>`;
    document.querySelectorAll(".admin-only").forEach(el => { el.style.display = (u && u.role === "admin") ? "" : "none"; });
}
function guardPage() {
    if (CURRENT_PAGE === "index.html") return;
    const u = getCurrentUser();
    if (!u) { openLoginModal(); return; }
    if (CURRENT_PAGE === "admin.html" && u.role !== "admin") {
        const main = document.querySelector("main.container");
        if (main) { main.style.display = "none"; main.insertAdjacentHTML("beforebegin", '<main class="container"><section class="card"><h2>Access denied</h2><p class="subtitle">The Admin Panel is restricted to administrators.</p></section></main>'); }
    }
}
document.addEventListener("DOMContentLoaded", () => { ensureLoginModal(); renderAuthArea(); guardPage(); });
