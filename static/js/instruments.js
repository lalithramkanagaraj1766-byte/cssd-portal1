// ==========================================================================
// js/instruments.js — Instrument Registration, Lifespan Tracking, RFID & Search
// ==========================================================================
let instFilter = "";

function populateInstrumentDropdowns() {
    const typeSelect = document.getElementById("inst-type"), setSelect = document.getElementById("inst-set"), deptSelect = document.getElementById("inst-dept");
    const types = dbGet(KEYS.types), sets = dbGet(KEYS.sets), depts = dbGet(KEYS.departments);
    if (typeSelect) {
        typeSelect.innerHTML = `<option value="">-- Select Type --</option>` +
            types.map(t => `<option value="${esc(t.name)}" data-life="${esc(t.default_lifespan)}">${esc(t.name)}</option>`).join("");
        typeSelect.addEventListener("change", () => {
            const opt = typeSelect.options[typeSelect.selectedIndex], life = document.getElementById("inst-max-lifespan");
            if (opt && opt.dataset.life && life) life.value = opt.dataset.life;
        });
    }
    if (setSelect) setSelect.innerHTML = `<option value="">-- Individual (No Set) --</option>` +
        sets.map(s => `<option value="${esc(s.set_code)}">${esc(s.set_code)} - ${esc(s.set_name)}</option>`).join("");
    if (deptSelect) deptSelect.innerHTML = `<option value="">-- Select Department --</option>` +
        depts.map(d => `<option value="${esc(d.name)}">${esc(d.name)}</option>`).join("");
}

function registerInstrument(e) {
    if (e) e.preventDefault();
    if (!requireUser()) return;
    const barcode = document.getElementById("inst-barcode")?.value.trim().toUpperCase();
    const name = document.getElementById("inst-name")?.value.trim();
    const type = document.getElementById("inst-type")?.value || "General";
    const setCode = document.getElementById("inst-set")?.value || "-";
    const dept = document.getElementById("inst-dept")?.value || "CSSD";
    const rfid = (document.getElementById("inst-rfid")?.value || "").trim().toUpperCase();
    const maxLifespan = parseInt(document.getElementById("inst-max-lifespan")?.value || "100", 10);

    if (!barcode || !name) return alert("Barcode and Instrument Name are required.");
    if (!(maxLifespan > 0)) return alert("Max lifespan must be a positive number.");

    const instruments = dbGet(KEYS.instruments);
    if (instruments.some(i => i.barcode === barcode)) return alert("An instrument with barcode " + barcode + " already exists!");
    if (rfid && instruments.some(i => i.rfid_tag && i.rfid_tag.toUpperCase() === rfid)) return alert("RFID tag " + rfid + " is already assigned.");

    instruments.unshift({
        id: uid("inst"), barcode, name, type, set_code: setCode, department: dept,
        rfid_tag: rfid,                                   // FIX #15: RFID stored on master record
        max_lifespan: maxLifespan, current_uses: 0, status: "Active",
        current_stage: "Sterile Store", created_at: new Date().toISOString()
    });
    dbSet(KEYS.instruments, instruments);
    logAudit("REGISTER_INSTRUMENT", "instruments", barcode, `${name} (${type})`);
    renderInstrumentsTable(instFilter);
    const f = document.getElementById("instrument-form") || e?.target; if (f && f.reset) f.reset();
    populateInstrumentDropdowns();
}

function assignRfid(id) {   // FIX #15: write rfid_tag back into the master cssd_instruments array
    if (!requireUser()) return;
    const list = dbGet(KEYS.instruments), inst = list.find(i => i.id === id); if (!inst) return;
    const tag = (prompt("Scan / enter RFID tag for " + inst.barcode + " (blank to clear):", inst.rfid_tag || "") ?? null);
    if (tag === null) return;
    const t = tag.trim().toUpperCase();
    if (t && list.some(i => i.id !== id && i.rfid_tag && i.rfid_tag.toUpperCase() === t)) return alert("RFID tag already assigned to another instrument.");
    inst.rfid_tag = t; dbSet(KEYS.instruments, list);
    logAudit("ASSIGN_RFID", "instruments", inst.barcode, "RFID " + (t || "cleared"));
    renderInstrumentsTable(instFilter);
}

function renderInstrumentsTable(filterText = "") {
    instFilter = filterText;
    const tbody = document.getElementById("instruments-table-body"); if (!tbody) return;
    const admin = isAdmin();
    const q = filterText.toLowerCase();
    const all = dbGet(KEYS.instruments);
    const filtered = q ? all.filter(i => [i.barcode, i.name, i.type, i.rfid_tag, i.set_code].some(v => (v || "").toLowerCase().includes(q))) : all;
    if (!filtered.length) { tbody.innerHTML = `<tr><td colspan="8">No instruments found. Register one above!</td></tr>`; return; }
    tbody.innerHTML = filtered.map(i => {
        const pct = i.max_lifespan > 0 ? Math.round((i.current_uses / i.max_lifespan) * 100) : 0;
        const cls = i.status === "Retired" ? "pill-retired" : (pct >= 80 ? "pill-warn" : "pill-active");
        return `<tr>
            <td><strong>${esc(i.barcode)}</strong>${i.rfid_tag ? `<br><small>RFID: ${esc(i.rfid_tag)}</small>` : ""}</td>
            <td>${esc(i.name)}</td><td>${esc(i.type)}</td><td>${esc(i.set_code || "-")}</td><td>${esc(i.department || "-")}</td>
            <td>${i.current_uses} / ${i.max_lifespan} (${pct}%)</td>
            <td><span class="pill ${cls}">${esc(i.status)} — ${esc(i.current_stage)}</span></td>
            <td><button class="btn-secondary" onclick="assignRfid('${i.id}')">RFID</button>
                ${admin ? `<button class="btn-danger" onclick="deleteInstrument('${i.id}')">Delete</button>` : ""}</td></tr>`;
    }).join("");
}

function deleteInstrument(id) {
    if (!isAdmin()) return alert("Only admins can delete instruments.");
    if (!confirm("Admin Action: Permanently delete this instrument?")) return;
    const inst = dbGet(KEYS.instruments).find(i => i.id === id);
    dbSet(KEYS.instruments, dbGet(KEYS.instruments).filter(i => i.id !== id));
    logAudit("DELETE_INSTRUMENT", "instruments", inst ? inst.barcode : id, "Deleted instrument");
    renderInstrumentsTable(instFilter);
}

async function toggleInstCamera() {
    const box = document.getElementById("inst-camera-container");
    if (box && !box.classList.contains("hidden")) return stopCameraScan();
    await startCameraScan("inst-qr-reader", "inst-camera-container", code => {
        document.getElementById("inst-barcode").value = code.toUpperCase(); stopCameraScan();
    });
}

document.addEventListener("DOMContentLoaded", () => {
    populateInstrumentDropdowns();
    renderInstrumentsTable();
    setupLiveSearch("inst-search-input", "inst-search-dropdown",
        () => dbGet(KEYS.instruments).map(i => ({
            title: `${i.barcode} — ${i.name}`,
            subtitle: `${i.type} | Stage: ${i.current_stage} | Uses: ${i.current_uses}/${i.max_lifespan}`, raw: i
        })),
        item => renderInstrumentsTable(item.raw.barcode));          // FIX: item.raw.barcode (was item.barcode -> undefined)
    document.getElementById("inst-search-input")?.addEventListener("input", e => { if (!e.target.value.trim()) renderInstrumentsTable(); });
});
