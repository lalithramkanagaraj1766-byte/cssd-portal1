// ==========================================================================
// js/sterilization.js — Stage 6: load, start & complete sterilizer cycles
// ==========================================================================
const STERILIZERS = ["Steam Autoclave", "ETO / Plasma Sterilizer"];

function machineList() { return dbGet(KEYS.machines).filter(m => STERILIZERS.includes(m.type) && m.status !== "Maintenance"); }

function populateSterilizationSelects() {
    const ms = document.getElementById("steril-machine-select");
    ms.innerHTML = `<option value="">-- Choose Sterilizer Machine --</option>` +
        machineList().map(m => `<option value="${esc(m.barcode)}">${esc(m.name)} (${esc(m.barcode)})</option>`).join("");
    const meth = document.getElementById("steril-method");   // FIX #10: populate from STERILIZATION_METHODS
    if (meth) meth.innerHTML = `<option value="">-- Select Method (optional) --</option>` +
        STERILIZATION_METHODS.map(m => `<option value="${esc(m.code)}">${esc(m.name)}</option>`).join("");
}
function cycleText(name, temp, mins) { return [name, name.includes(temp) ? null : temp, mins + " mins"].filter(Boolean).join(" • "); }
function onMachineSelected() {
    const m = machineList().find(x => x.barcode === document.getElementById("steril-machine-select").value);
    if (m) document.getElementById("steril-cycle-details").value = cycleText(m.cycle_name, m.temp, m.duration);
}
function onMethodSelected() {
    const m = STERILIZATION_METHODS.find(x => x.code === document.getElementById("steril-method").value);
    if (m) document.getElementById("steril-cycle-details").value = cycleText(m.name.split(" — ")[0], m.temp, m.duration);
}
function selectMachineByCode(code) {
    const m = machineList().find(x => x.barcode === String(code).trim().toUpperCase());
    if (!m) return false;
    document.getElementById("steril-machine-select").value = m.barcode; onMachineSelected(); return true;
}

async function openSterilCamera(target) {     // FIX #9: target decides whether scan fills instrument or machine
    document.getElementById("steril-camera-label").textContent = target === "machine-scan" ? "Point camera at the MACHINE barcode..." : "Point camera at the INSTRUMENT barcode...";
    await startCameraScan("steril-qr-reader", "steril-camera-container", code => {
        if (target === "machine-scan") {
            if (selectMachineByCode(code)) showFeedback("steril-feedback", "ok", "Machine selected: " + code.toUpperCase());
            else return showFeedback("steril-feedback", "error", `Machine barcode "${code}" not recognised.`);
        } else document.getElementById("steril-inst-barcode").value = code.toUpperCase();
        stopSterilCamera();
    });
}
function stopSterilCamera() { return stopCameraScan(); }

function startCycle(e) {
    e.preventDefault();
    const user = requireUser(); if (!user) return;
    const code = document.getElementById("steril-inst-barcode").value.trim().toUpperCase();
    const machineCode = document.getElementById("steril-machine-select").value;
    const cycle = document.getElementById("steril-cycle-details").value.trim();
    const batchEl = document.getElementById("steril-batch");
    if (!batchEl.value.trim()) batchEl.value = nextBatch("L");
    const batch = batchEl.value.trim();

    const inst = findInstrument(code);
    if (!inst) return showFeedback("steril-feedback", "error", `Instrument "${code}" is not registered.`);
    if (inst.status === "Retired") return showFeedback("steril-feedback", "error", `${inst.barcode} is RETIRED and cannot be sterilized.`);
    if (inst.current_stage !== "Packing") return showFeedback("steril-feedback", "error", `${inst.barcode} is at "${inst.current_stage}". It must complete Packing before sterilization.`);
    const m = machineList().find(x => x.barcode === machineCode);
    if (!m) return showFeedback("steril-feedback", "error", "Select a valid sterilizer machine.");

    const loads = dbGet(KEYS.loads);
    loads.unshift({ id: uid("ld"), batch, barcode: inst.barcode, machine: m.name, machine_barcode: m.barcode, cycle, started_at: new Date().toISOString(), completed_at: null, status: "In Progress", started_by: user.name });
    dbSet(KEYS.loads, loads);                                   // FIX #11: persist, then re-render
    updateInstrument(inst.barcode, { current_stage: "Sterilization" });
    logAudit("CYCLE_START", "loads", inst.barcode, `${m.name} | ${cycle} | Load ${batch}`);
    showFeedback("steril-feedback", "ok", `Cycle started for ${inst.barcode} in ${m.name} (Load ${batch}).`);
    document.getElementById("steril-inst-barcode").value = ""; document.getElementById("steril-inst-barcode").focus();
    loadSterilizationLoads();
}

function completeCycle(id) {
    const user = requireUser(); if (!user) return;
    const loads = dbGet(KEYS.loads), ld = loads.find(l => l.id === id);
    if (!ld || ld.status !== "In Progress") return;
    ld.status = "Completed"; ld.completed_at = new Date().toISOString(); ld.completed_by = user.name;
    dbSet(KEYS.loads, loads);
    const inst = findInstrument(ld.barcode);
    if (inst) updateInstrument(inst.barcode, Object.assign({ current_stage: "Sterile Store", stored_at: ld.completed_at }, addUse(inst)));
    logAudit("CYCLE_COMPLETE", "loads", ld.barcode, `${ld.machine} | Load ${ld.batch}`);
    loadSterilizationLoads();
}

function loadSterilizationLoads() {
    const body = document.getElementById("sterilization-table-body"); if (!body) return;
    const rows = dbGet(KEYS.loads).slice(0, 40);
    body.innerHTML = rows.length ? rows.map(l => `<tr><td>${esc(l.batch)}</td><td><strong>${esc(l.barcode)}</strong></td><td>${esc(l.machine)}</td>
        <td>${esc(l.cycle)}</td><td>${esc(fmtDT(l.started_at))}</td>
        <td><span class="pill ${l.status === "Completed" ? "pill-active" : "pill-warn"}">${esc(l.status)}</span></td>
        <td>${l.status === "In Progress" ? `<button class="btn-primary" onclick="completeCycle('${l.id}')">Complete Cycle</button>` : esc(fmtTime(l.completed_at))}</td></tr>`).join("")
        : `<tr><td colspan="7">No sterilization loads yet.</td></tr>`;
}

document.addEventListener("DOMContentLoaded", () => {
    populateSterilizationSelects();
    document.getElementById("steril-batch").value = nextBatch("L");
    document.getElementById("sterilization-form").addEventListener("submit", startCycle);
    document.getElementById("steril-inst-barcode").addEventListener("keydown", e => {
        if (e.key !== "Enter") return; e.preventDefault();
        const v = e.target.value.trim();
        if (v && selectMachineByCode(v)) { e.target.value = ""; showFeedback("steril-feedback", "ok", "Machine selected from scan."); }   // USB gun scanned a machine
        else if (v) document.getElementById("steril-machine-select").focus();
    });
    loadSterilizationLoads();
    setupLiveSearch("steril-live-search", "steril-search-dropdown", () => {
        const ms = dbGet(KEYS.machines).map(m => ({ title: `${m.barcode} — ${m.name}`, subtitle: m.type, raw: { machine: m } }));
        const ls = dbGet(KEYS.loads).map(l => ({ title: `${l.batch} — ${l.barcode}`, subtitle: `${l.machine} | ${l.status}`, raw: l }));
        return ms.concat(ls);
    }, m => { if (m.raw.machine) selectMachineByCode(m.raw.machine.barcode); });
});
