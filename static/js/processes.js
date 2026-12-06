// ==========================================================================
// js/processes.js — Stages 1-5: Intake, Decontamination, Cleaning, Inspection, Packing
// ==========================================================================
const STAGE_INFO = {
    Intake: ["Stage 1: Intake (Soiled Receiving — Zone I)", "Receive soiled surgical instruments and sets from Operating Theatres (OT) and clinical wards. Verify item counts against tray manifests, check for sharps/biohazard containment, and assign a batch number before entry into the decontamination area."],
    Decontamination: ["Stage 2: Decontamination (Zone I)", "Manual enzymatic pre-soaking and gross soil removal in the negative-pressure room using full PPE to reduce bioburden safely."],
    Cleaning: ["Stage 3: Mechanical Cleaning & Disinfection (Zone I)", "Automated ultrasonic cleaning and thermal washer-disinfection. Select the machine used and confirm wash temperature and chemical dosing."],
    Inspection: ["Stage 4: Inspection & Functionality Check (Zone II)", "Magnified visual inspection for cleanliness, box-lock integrity, sharpness, lubrication and remaining lifespan."],
    Packing: ["Stage 5: Packing & Labelling (Zone II)", "Assemble sets, wrap in sterilization wrap or pouch, seal with chemical indicator and batch label. Packed items proceed to Sterilization."]
};
let currentStage = "Intake", procFilter = "";

function stageAllowed(inst, stage) {
    const cur = inst.current_stage, idx = STAGES.indexOf(stage);
    if (stage === "Intake") return cur === "Sterile Store" || cur === "Issued";   // returns from OT / wards
    return cur === STAGES[idx - 1];
}

function selectProcessStage(stage, btn) {
    currentStage = stage;
    document.querySelectorAll(".tab-bar .tab-btn").forEach(b => b.classList.remove("active"));
    if (btn) btn.classList.add("active");
    document.getElementById("selected-stage").value = stage;
    document.getElementById("form-stage-label").textContent = stage;
    document.getElementById("table-stage-label").textContent = stage;
    document.getElementById("stage-title").textContent = STAGE_INFO[stage][0];
    document.getElementById("stage-desc").textContent = STAGE_INFO[stage][1];
    const mg = document.getElementById("machine-field-group");
    mg.style.display = stage === "Cleaning" ? "" : "none";
    if (stage === "Cleaning") {
        const ms = dbGet(KEYS.machines).filter(m => /Washer|Ultrasonic/.test(m.type) && m.status !== "Maintenance");
        document.getElementById("proc-machine").innerHTML = `<option value="">-- Manual / Select Machine --</option>` +
            ms.map(m => `<option value="${esc(m.name)}">${esc(m.name)} (${esc(m.barcode)})</option>`).join("");
    }
    stopCameraScan();
    loadStageLogs();
}

function submitStage(e) {
    e.preventDefault();
    const user = requireUser(); if (!user) return;
    const code = document.getElementById("proc-barcode").value.trim().toUpperCase();
    const batchEl = document.getElementById("proc-batch");
    if (!batchEl.value.trim()) batchEl.value = nextBatch("B");
    const batch = batchEl.value.trim();
    const notes = document.getElementById("proc-notes").value.trim();
    const machine = currentStage === "Cleaning" ? document.getElementById("proc-machine").value : "";

    const inst = findInstrument(code);
    if (!inst) return showFeedback("proc-feedback", "error", `Instrument "${code}" is not registered. Register it on the Instruments page first.`);
    if (inst.status === "Retired") return showFeedback("proc-feedback", "error", `${inst.barcode} is RETIRED (end of lifespan) and cannot be processed.`);
    if (!stageAllowed(inst, currentStage)) {
        const need = currentStage === "Intake" ? "Sterile Store or Issued" : STAGES[STAGES.indexOf(currentStage) - 1];
        return showFeedback("proc-feedback", "error", `${inst.barcode} is at "${inst.current_stage}". For ${currentStage} it must be at "${need}".`);
    }
    const logs = dbGet(KEYS.processLogs);
    logs.unshift({ id: uid("pl"), ts: new Date().toISOString(), batch, barcode: inst.barcode, stage: currentStage, machine, notes, user: user.name, user_id: user.id, status: "Completed" });
    dbSet(KEYS.processLogs, logs);
    updateInstrument(inst.barcode, { current_stage: currentStage });
    logAudit("STAGE_" + currentStage.toUpperCase(), "process_logs", inst.barcode, `Batch ${batch}${machine ? " | " + machine : ""}${notes ? " | " + notes : ""}`);
    showFeedback("proc-feedback", "ok", `${inst.barcode} logged for ${currentStage}.`);
    document.getElementById("proc-barcode").value = ""; document.getElementById("proc-notes").value = "";
    document.getElementById("proc-barcode").focus();
    loadStageLogs();
}

function loadStageLogs() {
    const body = document.getElementById("process-logs-body"); if (!body) return;
    const q = procFilter.toLowerCase();
    const rows = dbGet(KEYS.processLogs).filter(l => l.stage === currentStage &&
        (!q || [l.batch, l.barcode, l.user, l.notes].some(v => (v || "").toLowerCase().includes(q)))).slice(0, 30);
    body.innerHTML = rows.length ? rows.map(l => `<tr><td>${esc(fmtDT(l.ts))}</td><td>${esc(l.batch)}</td><td><strong>${esc(l.barcode)}</strong></td>
        <td>${esc(l.stage)}</td><td>${esc([l.machine, l.notes].filter(Boolean).join(" — ") || "-")}</td><td>${esc(l.user)}</td>
        <td><span class="pill pill-active">${esc(l.status)}</span></td></tr>`).join("")
        : `<tr><td colspan="7">No ${esc(currentStage)} records yet.</td></tr>`;
}

async function toggleProcessCamera() {
    const box = document.getElementById("proc-camera-container");
    if (!box.classList.contains("hidden")) return stopProcessCamera();
    await startCameraScan("proc-qr-reader", "proc-camera-container", code => {
        document.getElementById("proc-barcode").value = code.toUpperCase(); stopProcessCamera();
        document.getElementById("process-form").requestSubmit();
    });
}
function stopProcessCamera() { return stopCameraScan(); }

document.addEventListener("DOMContentLoaded", () => {
    document.getElementById("proc-batch").value = nextBatch("B");
    document.getElementById("process-form").addEventListener("submit", submitStage);
    // FIX #4: Enter in barcode field submits (USB scanner sends Enter)
    document.getElementById("proc-barcode").addEventListener("keydown", e => {
        if (e.key === "Enter") { e.preventDefault(); if (e.target.value.trim()) document.getElementById("process-form").requestSubmit(); }
    });
    selectProcessStage("Intake", document.querySelector(".tab-bar .tab-btn"));
    setupLiveSearch("proc-live-search", "proc-search-dropdown", () => {
        const logs = dbGet(KEYS.processLogs).map(l => ({ title: `${l.batch} — ${l.barcode}`, subtitle: `${l.stage} | ${l.user}`, raw: l }));
        const ins = dbGet(KEYS.instruments).map(i => ({ title: `${i.barcode} — ${i.name}`, subtitle: `Stage: ${i.current_stage}`, raw: i }));
        return logs.concat(ins);
    }, m => { procFilter = m.raw.barcode; loadStageLogs(); });
    document.getElementById("proc-live-search").addEventListener("input", e => { if (!e.target.value.trim()) { procFilter = ""; loadStageLogs(); } });
});
