// ==========================================================================
// js/store-issue.js — Stage 7 (Sterile Store) & Stage 8 (Issue / Delivery)
// Reads the SAME master array (cssd_instruments) written by sterilization.js
// ==========================================================================
function populateIssueDepartments() {
    document.getElementById("issue-dept").innerHTML = `<option value="">-- Select Receiving Department --</option>` +
        dbGet(KEYS.departments).map(d => `<option value="${esc(d.name)}">${esc(d.name)}</option>`).join("");
}

function storeStock() {   // FIFO: oldest stored first
    return dbGet(KEYS.instruments).filter(i => i.current_stage === "Sterile Store" && i.status !== "Retired")
        .sort((a, b) => String(a.stored_at || a.created_at).localeCompare(String(b.stored_at || b.created_at)));
}

function loadStoreAndIssueData() {            // FIX #14: renders live stock from master array
    const sb = document.getElementById("sterile-stock-body"), hb = document.getElementById("issue-history-body");
    const stock = storeStock();
    sb.innerHTML = stock.length ? stock.map(i => `<tr><td><strong>${esc(i.barcode)}</strong></td><td>${esc(i.name)}</td><td>${esc(i.type)}</td>
        <td>${i.current_uses} / ${i.max_lifespan}</td><td><span class="pill pill-active">${esc(i.current_stage)}</span></td>
        <td><button class="btn-secondary" onclick="pickForIssue('${esc(i.barcode)}')">Select to Issue</button></td></tr>`).join("")
        : `<tr><td colspan="6">No sterile stock available.</td></tr>`;
    const issues = dbGet(KEYS.issues).slice(0, 40);
    hb.innerHTML = issues.length ? issues.map(r => `<tr><td>${esc(fmtDT(r.ts))}</td><td>${esc(r.batch)}</td><td><strong>${esc(r.barcode)}</strong></td>
        <td>${esc(r.department)}</td><td>${esc(r.issued_by)}</td><td>${esc(r.receiver || "-")}</td></tr>`).join("")
        : `<tr><td colspan="6">No issues recorded yet.</td></tr>`;
}
function pickForIssue(code) { document.getElementById("issue-barcode").value = code; document.getElementById("issue-dept").focus(); window.scrollTo({ top: 0, behavior: "smooth" }); }

function submitIssue(e) {                      // FIX #13: validation + persistence + status update
    e.preventDefault();
    const user = requireUser(); if (!user) return;
    const code = document.getElementById("issue-barcode").value.trim().toUpperCase();
    const dept = document.getElementById("issue-dept").value;
    const receiver = document.getElementById("issue-receiver").value.trim();
    if (!dept) return showFeedback("store-feedback", "error", "Select the receiving department / OT.");
    const inst = findInstrument(code);
    if (!inst) return showFeedback("store-feedback", "error", `Instrument "${code}" is not registered.`);
    if (inst.current_stage !== "Sterile Store") return showFeedback("store-feedback", "error", `${inst.barcode} is at "${inst.current_stage}", not in the Sterile Store.`);
    if (inst.status === "Retired") return showFeedback("store-feedback", "error", `${inst.barcode} is retired.`);
    const lastLoad = dbGet(KEYS.loads).find(l => l.barcode === inst.barcode && l.status === "Completed");
    const issues = dbGet(KEYS.issues);
    issues.unshift({ id: uid("is"), ts: new Date().toISOString(), batch: lastLoad ? lastLoad.batch : "-", barcode: inst.barcode, department: dept, issued_by: user.name, receiver });
    dbSet(KEYS.issues, issues);
    updateInstrument(inst.barcode, { current_stage: "Issued", issued_to: dept });
    logAudit("ISSUE_STERILE", "issues", inst.barcode, `To ${dept}${receiver ? " (" + receiver + ")" : ""}`);
    showFeedback("store-feedback", "ok", `${inst.barcode} issued to ${dept}.`);
    document.getElementById("issue-barcode").value = ""; document.getElementById("issue-receiver").value = "";
    loadStoreAndIssueData();
}

async function toggleStoreCamera() {
    if (!document.getElementById("store-camera-container").classList.contains("hidden")) return stopStoreCamera();
    await startCameraScan("store-qr-reader", "store-camera-container", code => {   // FIX #12: scanner.js is linked, handler wired
        document.getElementById("issue-barcode").value = code.toUpperCase(); stopStoreCamera();
    });
}
function stopStoreCamera() { return stopCameraScan(); }

document.addEventListener("DOMContentLoaded", () => {
    populateIssueDepartments();
    document.getElementById("issue-form").addEventListener("submit", submitIssue);
    document.getElementById("issue-barcode").addEventListener("keydown", e => { if (e.key === "Enter") { e.preventDefault(); document.getElementById("issue-dept").focus(); } });
    loadStoreAndIssueData();
    setupLiveSearch("store-live-search", "store-search-dropdown", () => {
        const st = storeStock().map(i => ({ title: `${i.barcode} — ${i.name}`, subtitle: `${i.type} | In sterile store`, raw: i }));
        const is = dbGet(KEYS.issues).map(r => ({ title: `${r.batch} — ${r.barcode}`, subtitle: `Issued to ${r.department}`, raw: r }));
        return st.concat(is);
    }, m => { document.getElementById("issue-barcode").value = m.raw.barcode; });
});
