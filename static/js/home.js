// js/home.js — dashboard "Recent Activity" feed (reads the shared cssd_activity_log; includes LOGIN / LOGOUT)
function renderRecentActivity() {
    const body = document.getElementById("recent-activity-body"); if (!body) return;
    const rows = dbGet(KEYS.activity).slice(0, 15);
    body.innerHTML = rows.length ? rows.map(a => `<tr><td>${esc(fmtDT(a.ts))}</td><td>${esc(a.user)}</td><td><span class="pill ${/LOGIN|LOGOUT/.test(a.action) ? "pill-active" : "pill-warn"}">${esc(a.action)}</span></td><td>${esc(a.module)}</td><td>${esc(a.details)}</td></tr>`).join("")
        : `<tr><td colspan="5">No activity yet.</td></tr>`;
}
document.addEventListener("DOMContentLoaded", renderRecentActivity);
