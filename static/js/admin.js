// ==========================================================================
// js/admin.js — Admin Control Center (users, machines, departments, types, sets, audit)
// ==========================================================================
const ENT = {   // generic CRUD config; cols() returns already-escaped cell HTML
    machines: { key: KEYS.machines, form: "machine-form", edit: "machine-edit-id", body: "machines-table-body", unique: "barcode", num: ["duration"],
        map: { barcode: "machine-barcode", name: "machine-name", type: "machine-type", cycle_name: "machine-cycle", temp: "machine-temp", duration: "machine-duration" },
        cols: m => [`<strong>${esc(m.barcode)}</strong>`, esc(m.name), esc(m.type), esc(m.cycle_name), esc(m.temp + " / " + m.duration + " min"), `<span class="pill ${m.status === "Active" ? "pill-active" : "pill-warn"}">${esc(m.status)}</span>`],
        extra: m => `<button class="btn-secondary" onclick="toggleMachine('${m.id}')">${m.status === "Active" ? "Set Maintenance" : "Activate"}</button>` },
    departments: { key: KEYS.departments, form: "dept-form", edit: "dept-edit-id", body: "departments-table-body", unique: "name", num: [],
        map: { name: "dept-name", location: "dept-location" }, cols: d => [`<strong>${esc(d.name)}</strong>`, esc(d.location || "-")] },
    types: { key: KEYS.types, form: "type-form", edit: "type-edit-id", body: "types-table-body", unique: "name", num: ["default_lifespan"],
        map: { name: "type-name", default_lifespan: "type-lifespan", description: "type-desc" }, cols: t => [`<strong>${esc(t.name)}</strong>`, esc(t.default_lifespan), esc(t.description || "-")] },
    sets: { key: KEYS.sets, form: "set-form", edit: "set-edit-id", body: "sets-table-body", unique: "set_code", num: [],
        map: { set_code: "set-code", set_name: "set-name", department: "set-dept" }, cols: s => [`<strong>${esc(s.set_code)}</strong>`, esc(s.set_name), esc(s.department || "-")] }
};
const $ = id => document.getElementById(id);

function switchAdminTab(id, btn) {
    document.querySelectorAll(".admin-tab-panel").forEach(p => p.classList.add("hidden"));
    $(id).classList.remove("hidden");
    document.querySelectorAll(".tab-bar .tab-btn").forEach(b => b.classList.remove("active"));
    if (btn) btn.classList.add("active");
    if (id === "tab-audit") loadAuditLogs();
}
function renderEntity(n) {
    const c = ENT[n], list = dbGet(c.key);
    $(c.body).innerHTML = list.length ? list.map(r => `<tr>${c.cols(r).map(x => `<td>${x}</td>`).join("")}<td>${c.extra ? c.extra(r) + " " : ""}
        <button class="btn-secondary" onclick="editEntity('${n}','${r.id}')">Edit</button> <button class="btn-danger" onclick="deleteEntity('${n}','${r.id}')">Delete</button></td></tr>`).join("")
        : `<tr><td colspan="9">No records yet.</td></tr>`;
    if (n === "departments") fillSetDepts();
}
function fillSetDepts() {
    const sel = $("set-dept"); if (!sel) return; const v = sel.value;
    sel.innerHTML = `<option value="">-- Select Department --</option>` + dbGet(KEYS.departments).map(d => `<option value="${esc(d.name)}">${esc(d.name)}</option>`).join(""); sel.value = v;
}
function saveEntity(n, e) {
    e.preventDefault(); if (!isAdmin()) return alert("Admin only.");
    const c = ENT[n], list = dbGet(c.key), editId = $(c.edit).value, rec = {};
    for (const [f, el] of Object.entries(c.map)) { let v = $(el).value.trim(); if (c.num.includes(f)) { v = parseInt(v, 10); if (!(v > 0)) return alert("Enter a positive number for " + f.replace("_", " ")); } rec[f] = v; }
    if (n === "machines") rec.barcode = rec.barcode.toUpperCase();
    if (list.some(x => x.id !== editId && String(x[c.unique]).toLowerCase() === String(rec[c.unique]).toLowerCase())) return alert("A record with this " + c.unique.replace("_", " ") + " already exists.");
    if (editId) { Object.assign(list.find(x => x.id === editId), rec); logAudit("EDIT_" + n.toUpperCase(), n, editId, JSON.stringify(rec)); }
    else { list.unshift(Object.assign({ id: uid(n[0]), status: "Active" }, rec)); logAudit("ADD_" + n.toUpperCase(), n, rec[c.unique], JSON.stringify(rec)); }
    dbSet(c.key, list); resetEntityForm(n); renderEntity(n);
}
function editEntity(n, id) {
    const c = ENT[n], r = dbGet(c.key).find(x => x.id === id); if (!r) return;
    if (n === "sets") fillSetDepts();
    for (const [f, el] of Object.entries(c.map)) $(el).value = r[f] ?? ""; $(c.edit).value = id; $(c.form).scrollIntoView({ behavior: "smooth" });
}
function deleteEntity(n, id) {
    if (!isAdmin() || !confirm("Delete this record permanently?")) return;
    const c = ENT[n], r = dbGet(c.key).find(x => x.id === id);
    dbSet(c.key, dbGet(c.key).filter(x => x.id !== id)); logAudit("DELETE_" + n.toUpperCase(), n, r ? r[c.unique] : id, "Deleted"); renderEntity(n);
}
function resetEntityForm(n) { const c = ENT[n]; $(c.form).reset(); $(c.edit).value = ""; }
function resetMachineForm() { resetEntityForm("machines"); }
function toggleMachine(id) {
    const l = dbGet(KEYS.machines), m = l.find(x => x.id === id); if (!m) return;
    m.status = m.status === "Active" ? "Maintenance" : "Active"; dbSet(KEYS.machines, l); logAudit("MACHINE_STATUS", "machines", m.barcode, m.status); renderEntity("machines");
}

// ---------- users ----------
function renderUsers() {
    const me = getCurrentUser(), list = dbGet(KEYS.users);
    $("users-table-body").innerHTML = list.map(u => `<tr><td>${esc(u.name)}</td><td>${esc(u.email)}</td><td>${esc(u.role)}</td><td>${esc(u.rfid_tag || "-")}</td>
        <td><span class="pill ${u.status === "Active" ? "pill-active" : "pill-retired"}">${esc(u.status)}</span></td>
        <td><button class="btn-secondary" onclick="editUser('${u.id}')">Edit</button>
        ${me && me.id !== u.id ? `<button class="btn-secondary" onclick="toggleUser('${u.id}')">${u.status === "Active" ? "Deactivate" : "Activate"}</button> <button class="btn-danger" onclick="deleteUser('${u.id}')">Delete</button>` : ""}</td></tr>`).join("");
}
function saveUser(e) {
    e.preventDefault(); if (!isAdmin()) return alert("Admin only.");
    const list = dbGet(KEYS.users), uidv = $("user-uid").value.trim(), name = $("user-name").value.trim(), email = $("user-email").value.trim().toLowerCase();
    const role = $("user-role").value, rfid = $("user-rfid").value.trim().toUpperCase(), pw = $("user-password").value;
    const existing = list.find(u => (uidv && u.id === uidv) || u.email.toLowerCase() === email);
    if (list.some(u => u !== existing && u.email.toLowerCase() === email)) return alert("Email already in use.");
    if (rfid && list.some(u => u !== existing && u.rfid_tag && u.rfid_tag.toUpperCase() === rfid)) return alert("RFID tag already assigned.");
    if (!existing && pw.length < 6) return alert("Password (min 6 characters) is required for new staff.");
    if (existing) { Object.assign(existing, { name, email, role, rfid_tag: rfid }); if (pw) existing.password = pw; logAudit("EDIT_USER", "users", existing.id, `${name} (${role})`); }
    else { const id = uidv || uid("u"); list.push({ id, name, email, role, rfid_tag: rfid, password: pw, status: "Active" }); logAudit("ADD_USER", "users", id, `${name} (${role})`); }
    dbSet(KEYS.users, list); $("user-form").reset(); renderUsers();
}
function editUser(id) {
    const u = dbGet(KEYS.users).find(x => x.id === id); if (!u) return;
    $("user-uid").value = u.id; $("user-name").value = u.name; $("user-email").value = u.email; $("user-role").value = u.role; $("user-rfid").value = u.rfid_tag || ""; $("user-password").value = "";
    $("user-form").scrollIntoView({ behavior: "smooth" });
}
function toggleUser(id) { const l = dbGet(KEYS.users), u = l.find(x => x.id === id); if (!u) return; u.status = u.status === "Active" ? "Inactive" : "Active"; dbSet(KEYS.users, l); logAudit("USER_STATUS", "users", id, u.status); renderUsers(); }
function deleteUser(id) {
    if (!confirm("Delete this staff profile?")) return;
    const u = dbGet(KEYS.users).find(x => x.id === id); dbSet(KEYS.users, dbGet(KEYS.users).filter(x => x.id !== id)); logAudit("DELETE_USER", "users", id, u ? u.name : ""); renderUsers();
}

// ---------- audit ----------
function loadAuditLogs() {
    const rows = dbGet(KEYS.audit).slice(0, 200);
    $("audit-table-body").innerHTML = rows.length ? rows.map(l => `<tr><td>${esc(fmtDT(l.ts))}</td><td>${esc(l.user)}</td><td>${esc(l.action)}</td><td>${esc(l.module)}</td><td>${esc(l.record_id)}</td><td>${esc(l.details)}</td></tr>`).join("")
        : `<tr><td colspan="6">No audit entries.</td></tr>`;
}

// ---------- scanner for machine barcode ----------
function openScannerForInput(inputId) { return startCameraScan("admin-qr-reader", "admin-camera-box", code => { $(inputId).value = code.toUpperCase(); stopCameraScan(); }); }
function stopActiveScanner() { return stopCameraScan(); }

document.addEventListener("DOMContentLoaded", () => {
    if (!isAdmin()) return;                      // page is hidden by auth.js for non-admins
    Object.keys(ENT).forEach(n => { renderEntity(n); $(ENT[n].form).addEventListener("submit", e => saveEntity(n, e)); });
    $("user-form").addEventListener("submit", saveUser); renderUsers(); loadAuditLogs();
    setupLiveSearch("admin-global-search", "admin-search-dropdown", () => [
        ...dbGet(KEYS.users).map(u => ({ title: u.name, subtitle: `Staff | ${u.email}`, raw: "tab-users" })),
        ...dbGet(KEYS.machines).map(m => ({ title: `${m.barcode} — ${m.name}`, subtitle: "Machine | " + m.type, raw: "tab-machines" })),
        ...dbGet(KEYS.departments).map(d => ({ title: d.name, subtitle: "Department", raw: "tab-departments" })),
        ...dbGet(KEYS.instruments).map(i => ({ title: `${i.barcode} — ${i.name}`, subtitle: "Instrument | " + i.current_stage, raw: null }))
    ], m => { if (m.raw) switchAdminTab(m.raw, [...document.querySelectorAll(".tab-bar .tab-btn")].find(b => b.getAttribute("onclick").includes(m.raw))); });
});
