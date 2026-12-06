// ==========================================================================
// js/config.js — SINGLE SOURCE OF TRUTH (load FIRST on every page)
// Storage keys, workflow constants, seed data, shared helpers, audit/activity log.
// ==========================================================================
const KEYS = {
    instruments: "cssd_instruments", types: "cssd_types", sets: "cssd_sets",
    departments: "cssd_departments", machines: "cssd_machines", users: "cssd_users",
    processLogs: "cssd_process_logs", loads: "cssd_loads", issues: "cssd_issues",
    attendance: "cssd_attendance", audit: "cssd_audit_log", activity: "cssd_activity_log",
    session: "cssd_session", lang: "cssd_lang"
};

// Unidirectional 8-stage workflow
const STAGES = ["Intake", "Decontamination", "Cleaning", "Inspection", "Packing", "Sterilization", "Sterile Store", "Issued"];

const STERILIZATION_METHODS = [
    { code: "STEAM_134", name: "Steam Autoclave — 134°C / 18 min (Prevacuum)", temp: "134°C", duration: 18 },
    { code: "STEAM_121", name: "Steam Autoclave — 121°C / 30 min (Gravity)", temp: "121°C", duration: 30 },
    { code: "PLASMA", name: "Low-Temp H2O2 Plasma — 50°C / 45 min", temp: "50°C", duration: 45 },
    { code: "ETO", name: "Ethylene Oxide (ETO) — 55°C / 180 min", temp: "55°C", duration: 180 }
];

// ---------- storage helpers ----------
function dbGet(key, fallback = []) {
    try { const v = localStorage.getItem(key); return v === null ? fallback : JSON.parse(v); }
    catch (e) { return fallback; }
}
function dbSet(key, value) {
    try { localStorage.setItem(key, JSON.stringify(value)); return true; }
    catch (e) { alert("Browser storage is full or blocked. Data was not saved."); return false; }
}

// ---------- misc helpers ----------
function uid(prefix = "id") { return prefix + "-" + Date.now().toString(36) + Math.random().toString(36).slice(2, 6); }
function esc(v) {
    return String(v ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
}
function fmtDT(iso) { if (!iso) return "-"; const d = new Date(iso); return isNaN(d) ? "-" : d.toLocaleString(); }
function fmtTime(iso) { if (!iso) return "-"; const d = new Date(iso); return isNaN(d) ? "-" : d.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }); }
function dateStr(d = new Date()) {
    const p = n => String(n).padStart(2, "0");
    return d.getFullYear() + "-" + p(d.getMonth() + 1) + "-" + p(d.getDate());
}
function nextBatch(prefix) {
    const day = dateStr().replace(/-/g, ""), k = "cssd_seq_" + prefix + "_" + day;
    const n = (parseInt(localStorage.getItem(k) || "0", 10) || 0) + 1;
    localStorage.setItem(k, String(n));
    return prefix + "-" + day + "-" + String(n).padStart(3, "0");
}
function showFeedback(id, type, msg) {
    const el = document.getElementById(id); if (!el) return;
    el.className = "feedback-banner " + (type === "error" ? "feedback-error" : "feedback-ok");
    el.textContent = msg;
    clearTimeout(el._t); el._t = setTimeout(() => el.classList.add("hidden"), 7000);
}

// ---------- session ----------
function getCurrentUser() {
    try { return JSON.parse(sessionStorage.getItem(KEYS.session) || "null"); } catch (e) { return null; }
}
function isAdmin() { const u = getCurrentUser(); return !!u && u.role === "admin"; }

// ---------- instrument helpers (one master array: cssd_instruments) ----------
function findInstrument(code) {
    const c = String(code || "").trim().toUpperCase(); if (!c) return null;
    return dbGet(KEYS.instruments).find(i => i.barcode === c || (i.rfid_tag && i.rfid_tag.toUpperCase() === c)) || null;
}
function updateInstrument(barcode, patch) {
    const list = dbGet(KEYS.instruments);
    const i = list.findIndex(x => x.barcode === barcode);
    if (i < 0) return null;
    Object.assign(list[i], patch);
    dbSet(KEYS.instruments, list);
    return list[i];
}
function addUse(inst) { // +1 cycle; auto-retire at end-of-life
    const uses = (inst.current_uses || 0) + 1;
    const retired = uses >= inst.max_lifespan;
    return { current_uses: uses, status: retired ? "Retired" : inst.status };
}

// ---------- audit + shared activity feed ----------
function logAudit(action, module, recordId, details, actorOverride) {
    const u = getCurrentUser();
    const entry = {
        id: uid("log"), ts: new Date().toISOString(),
        user: actorOverride || (u ? u.name : "anonymous"), role: u ? u.role : "-",
        action, module, record_id: recordId || "-", details: details || ""
    };
    const audit = dbGet(KEYS.audit); audit.unshift(entry); dbSet(KEYS.audit, audit.slice(0, 1000));
    const act = dbGet(KEYS.activity); act.unshift(entry); dbSet(KEYS.activity, act.slice(0, 100));
}

// ---------- first-run seed data ----------
(function seed() {
    const S = (key, data) => { if (localStorage.getItem(key) === null) dbSet(key, data); };
    S(KEYS.users, [
        { id: "u-admin", name: "CSSD Admin", email: "admin@cssd.local", password: "admin123", role: "admin", rfid_tag: "", status: "Active" },
        { id: "u-staff", name: "CSSD Staff", email: "staff@cssd.local", password: "staff123", role: "staff", rfid_tag: "", status: "Active" }
    ]);
    S(KEYS.types, [
        { id: "t1", name: "Scalpel Handle", default_lifespan: 500, description: "Reusable scalpel handle" },
        { id: "t2", name: "Forceps", default_lifespan: 300, description: "Tissue / artery forceps" },
        { id: "t3", name: "Scissors", default_lifespan: 250, description: "Surgical scissors" },
        { id: "t4", name: "Retractor", default_lifespan: 400, description: "Self-retaining retractor" },
        { id: "t5", name: "Needle Holder", default_lifespan: 300, description: "Needle driver" }
    ]);
    S(KEYS.departments, [
        { id: "d1", name: "Main OT", location: "Floor 2, East Wing" }, { id: "d2", name: "Cardiac OT", location: "Floor 4, North Wing" },
        { id: "d3", name: "Ortho OT", location: "Floor 2, West Wing" }, { id: "d4", name: "Emergency / Trauma", location: "Ground Floor" },
        { id: "d5", name: "ICU", location: "Floor 3" }
    ]);
    S(KEYS.sets, [
        { id: "s1", set_code: "SET-GEN-01", set_name: "Major Laparotomy Set", department: "Main OT" },
        { id: "s2", set_code: "SET-ORT-01", set_name: "Orthopaedic Basic Set", department: "Ortho OT" }
    ]);
    S(KEYS.machines, [
        { id: "m1", barcode: "AUTO-01", name: "Autoclave Unit 01", type: "Steam Autoclave", cycle_name: "Standard 134°C", temp: "134°C", duration: 45, status: "Active" },
        { id: "m2", barcode: "AUTO-02", name: "Autoclave Unit 02", type: "Steam Autoclave", cycle_name: "Gravity 121°C", temp: "121°C", duration: 30, status: "Active" },
        { id: "m3", barcode: "PLASMA-01", name: "Plasma Sterilizer 01", type: "ETO / Plasma Sterilizer", cycle_name: "Plasma Standard", temp: "50°C", duration: 45, status: "Active" },
        { id: "m4", barcode: "WASH-01", name: "Washer-Disinfector 01", type: "Washer-Disinfector", cycle_name: "Thermal 93°C", temp: "93°C", duration: 30, status: "Active" },
        { id: "m5", barcode: "ULTRA-01", name: "Ultrasonic Cleaner 01", type: "Ultrasonic Cleaner", cycle_name: "Ultrasonic 10 min", temp: "40°C", duration: 10, status: "Active" }
    ]);
    [KEYS.instruments, KEYS.processLogs, KEYS.loads, KEYS.issues, KEYS.attendance, KEYS.audit, KEYS.activity].forEach(k => S(k, []));
})();
