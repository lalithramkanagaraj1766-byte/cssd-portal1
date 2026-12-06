// ==========================================================================
// js/staff-reports.js — Attendance (RFID/manual), work reports, CSV/Excel import & export
// ==========================================================================
const att = () => dbGet(KEYS.attendance);

function switchReportTab(id, btn) {
    document.querySelectorAll(".report-tab-panel").forEach(p => p.classList.add("hidden"));
    document.getElementById(id).classList.remove("hidden");
    document.querySelectorAll(".tab-bar .tab-btn").forEach(b => b.classList.remove("active"));
    if (btn) btn.classList.add("active");
    if (id === "tab-work-reports") generateWorkReport();
}

// ---------- attendance ----------
function hoursBetween(inISO, outISO) {            // FIX #16: Date math on ISO timestamps (no HH:MM string subtraction -> NaN)
    const a = new Date(inISO), b = new Date(outISO);
    if (isNaN(a) || isNaN(b)) return null;
    return Math.max(0, Math.round(((b - a) / 36e5) * 100) / 100);
}
function clockIn(user, method) {
    const list = att();
    if (list.some(r => r.user_id === user.id && !r.clock_out)) return showFeedback("attendance-feedback", "error", `${user.name} is already clocked in.`);
    list.unshift({ id: uid("at"), date: dateStr(), user_id: user.id, name: user.name, clock_in: new Date().toISOString(), clock_out: null, hours: null, method });
    dbSet(KEYS.attendance, list);
    logAudit("CLOCK_IN", "attendance", user.id, `${user.name} (${method})`, method === "RFID" ? "RFID: " + user.name : undefined);
    showFeedback("attendance-feedback", "ok", `${user.name} clocked in at ${fmtTime(list[0].clock_in)}.`);
    renderAttendance();
}
function clockOut(user, method) {
    const list = att(), r = list.find(x => x.user_id === user.id && !x.clock_out);
    if (!r) return showFeedback("attendance-feedback", "error", `${user.name} has no open clock-in.`);
    r.clock_out = new Date().toISOString(); r.hours = hoursBetween(r.clock_in, r.clock_out);
    dbSet(KEYS.attendance, list);
    logAudit("CLOCK_OUT", "attendance", user.id, `${user.name} — ${r.hours} h (${method})`, method === "RFID" ? "RFID: " + user.name : undefined);
    showFeedback("attendance-feedback", "ok", `${user.name} clocked out. Total ${r.hours} h.`);
    renderAttendance();
}
function clockInStaff() { const u = requireUser(); if (u) clockIn(u, "Manual"); }
function clockOutStaff() { const u = requireUser(); if (u) clockOut(u, "Manual"); }
function handleRfidScan(e) {
    e.preventDefault();
    const inp = document.getElementById("rfid-scan-input"), tag = inp.value.trim().toUpperCase(); inp.value = "";
    if (!tag) return;
    const u = dbGet(KEYS.users).find(x => x.rfid_tag && x.rfid_tag.toUpperCase() === tag && x.status !== "Inactive");
    if (!u) return showFeedback("attendance-feedback", "error", `RFID tag "${tag}" is not assigned to any active staff member.`);
    att().some(r => r.user_id === u.id && !r.clock_out) ? clockOut(u, "RFID") : clockIn(u, "RFID");
}
function renderAttendance() {
    const body = document.getElementById("attendance-table-body"); if (!body) return;
    const rows = att().slice(0, 60);
    body.innerHTML = rows.length ? rows.map(r => `<tr><td>${esc(r.date)}</td><td>${esc(r.name)}</td><td>${esc(fmtTime(r.clock_in))}</td>
        <td>${r.clock_out ? esc(fmtTime(r.clock_out)) : "-"}</td><td>${r.hours != null ? esc(r.hours.toFixed(2)) + " h" : "In progress"}</td><td>${esc(r.method)}</td></tr>`).join("")
        : `<tr><td colspan="6">No attendance records yet.</td></tr>`;
}

// ---------- work reports ----------
function inRange(iso, s, e) { const d = dateStr(new Date(iso)); return d >= s && d <= e; }
function generateWorkReport(ev) {
    if (ev && ev.preventDefault) ev.preventDefault();
    const s = document.getElementById("report-start-date").value, e = document.getElementById("report-end-date").value;
    const who = document.getElementById("report-staff-filter").value;
    const sumBody = document.getElementById("staff-summary-body"), detBody = document.getElementById("report-details-body");
    if (!s || !e) { sumBody.innerHTML = `<tr><td colspan="4">Select dates.</td></tr>`; return; }
    if (s > e) { sumBody.innerHTML = `<tr><td colspan="4">"From" date is after "To" date.</td></tr>`; detBody.innerHTML = `<tr><td colspan="6">-</td></tr>`; return; }
    const ok = n => who === "ALL" || n === who;

    const proc = dbGet(KEYS.processLogs).filter(l => inRange(l.ts, s, e) && ok(l.user));
    const loads = dbGet(KEYS.loads).filter(l => inRange(l.started_at, s, e) && ok(l.started_by));
    const issues = dbGet(KEYS.issues).filter(r => inRange(r.ts, s, e) && ok(r.issued_by));
    const hours = att().filter(r => r.hours != null && r.date >= s && r.date <= e && ok(r.name));

    const names = new Set(dbGet(KEYS.users).map(u => u.name).filter(ok));
    [...proc.map(l => l.user), ...loads.map(l => l.started_by), ...issues.map(r => r.issued_by)].forEach(n => ok(n) && names.add(n));
    sumBody.innerHTML = names.size ? [...names].map(n => {
        const sc = proc.filter(l => l.user === n).length + issues.filter(r => r.issued_by === n).length;
        const cy = loads.filter(l => l.started_by === n).length;
        const hr = hours.filter(r => r.name === n).reduce((a, r) => a + r.hours, 0);
        return `<tr><td>${esc(n)}</td><td>${sc}</td><td>${cy}</td><td>${hr.toFixed(2)} h</td></tr>`;
    }).join("") : `<tr><td colspan="4">No staff found.</td></tr>`;

    const rows = [
        ...proc.map(l => ({ ts: l.ts, batch: l.batch, code: l.barcode, stage: l.stage, det: [l.machine, l.notes].filter(Boolean).join(" — ") || "-", by: l.user })),
        ...loads.map(l => ({ ts: l.started_at, batch: l.batch, code: l.barcode, stage: "Sterilization", det: `${l.machine} | ${l.cycle} | ${l.status}`, by: l.started_by })),
        ...issues.map(r => ({ ts: r.ts, batch: r.batch, code: r.barcode, stage: "Issue / Delivery", det: r.department + (r.receiver ? " — " + r.receiver : ""), by: r.issued_by }))
    ].sort((a, b) => b.ts.localeCompare(a.ts));
    detBody.innerHTML = rows.length ? rows.map(r => `<tr><td>${esc(fmtDT(r.ts))}</td><td>${esc(r.batch)}</td><td>${esc(r.code)}</td><td>${esc(r.stage)}</td><td>${esc(r.det)}</td><td>${esc(r.by)}</td></tr>`).join("")
        : `<tr><td colspan="6">No activity in this range.</td></tr>`;
}

// ---------- export ----------
const IMPORT_COLS = ["barcode", "name", "type", "set_code", "department", "max_lifespan", "current_stage", "rfid_tag"];
function exportRows(type) {
    if (type === "instruments") return dbGet(KEYS.instruments).map(i => ({ barcode: i.barcode, name: i.name, type: i.type, set_code: i.set_code, department: i.department, rfid_tag: i.rfid_tag || "", current_uses: i.current_uses, max_lifespan: i.max_lifespan, current_stage: i.current_stage, status: i.status }));
    if (type === "staff_attendance") return att().map(r => ({ date: r.date, staff: r.name, clock_in: r.clock_in, clock_out: r.clock_out || "", total_hours: r.hours ?? "", method: r.method }));
    return [
        ...dbGet(KEYS.processLogs).map(l => ({ timestamp: l.ts, batch: l.batch, barcode: l.barcode, stage: l.stage, details: [l.machine, l.notes].filter(Boolean).join(" | "), performed_by: l.user })),
        ...dbGet(KEYS.loads).map(l => ({ timestamp: l.started_at, batch: l.batch, barcode: l.barcode, stage: "Sterilization", details: `${l.machine} | ${l.cycle} | ${l.status}`, performed_by: l.started_by })),
        ...dbGet(KEYS.issues).map(r => ({ timestamp: r.ts, batch: r.batch, barcode: r.barcode, stage: "Issue", details: r.department + (r.receiver ? " | " + r.receiver : ""), performed_by: r.issued_by }))
    ].sort((a, b) => b.timestamp.localeCompare(a.timestamp));
}
function csvCell(v) {
    let s = String(v ?? "");
    if (/^[=+\-@]/.test(s) && isNaN(Number(s))) s = "'" + s;          // block CSV formula injection
    return /[",\r\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
}
function toCSV(rows, cols) {
    cols = cols || (rows[0] ? Object.keys(rows[0]) : []);
    return [cols.join(","), ...rows.map(r => cols.map(c => csvCell(r[c])).join(","))].join("\r\n");
}
function download(blob, name) { const a = document.createElement("a"); a.href = URL.createObjectURL(blob); a.download = name; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 1000); }
function exportData(type, fmt) {
    const rows = exportRows(type), name = `cssd_${type}_${dateStr()}`;
    if (!rows.length) return alert("Nothing to export yet.");
    if (fmt === "xlsx") {
        if (typeof XLSX === "undefined") return alert("Excel library failed to load. Use the CSV button instead.");
        const wb = XLSX.utils.book_new(); XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(rows), "Data"); XLSX.writeFile(wb, name + ".xlsx");
    } else download(new Blob(["\ufeff" + toCSV(rows)], { type: "text/csv;charset=utf-8" }), name + ".csv");
    logAudit("EXPORT", "reports", type, fmt.toUpperCase());
}
function downloadImportTemplate() {
    const rows = [{ barcode: "INS-1001", name: "Mayo Scissors", type: "Scissors", set_code: "", department: "Main OT", max_lifespan: 250, current_stage: "Sterile Store", rfid_tag: "" }];
    if (typeof XLSX === "undefined") return download(new Blob([toCSV(rows, IMPORT_COLS)], { type: "text/csv" }), "instrument_import_template.csv");
    const wb = XLSX.utils.book_new(); XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(rows, { header: IMPORT_COLS }), "Instruments"); XLSX.writeFile(wb, "instrument_import_template.xlsx");
}

// ---------- import ----------
function parseCSV(text) {               // FIX #18: quoted fields, escaped quotes, commas & CR/LF/CRLF inside values
    text = text.replace(/^\ufeff/, "");
    const rows = []; let row = [], cur = "", q = false;
    for (let i = 0; i < text.length; i++) {
        const c = text[i];
        if (q) { if (c === '"') { if (text[i + 1] === '"') { cur += '"'; i++; } else q = false; } else cur += c; }
        else if (c === '"') q = true;
        else if (c === ",") { row.push(cur); cur = ""; }
        else if (c === "\n" || c === "\r") { if (c === "\r" && text[i + 1] === "\n") i++; row.push(cur); cur = ""; if (row.some(x => x.trim() !== "")) rows.push(row); row = []; }
        else cur += c;
    }
    row.push(cur); if (row.some(x => x.trim() !== "")) rows.push(row);
    if (!rows.length) return [];
    const head = rows[0].map(h => h.trim().toLowerCase().replace(/\s+/g, "_"));
    return rows.slice(1).map(r => Object.fromEntries(head.map((h, i) => [h, (r[i] ?? "").trim()])));
}
function importInstrumentsFile() {
    if (!requireUser()) return;
    const f = document.getElementById("import-file-input").files[0];
    if (!f) return showFeedback("import-feedback", "error", "Choose a CSV or Excel file first.");
    const reader = new FileReader();          // FIX #18: FileReader wired up
    reader.onerror = () => showFeedback("import-feedback", "error", "Could not read the file.");
    reader.onload = ev => {
        let rows;
        try {
            if (/\.csv$/i.test(f.name)) rows = parseCSV(String(ev.target.result));
            else {
                if (typeof XLSX === "undefined") return showFeedback("import-feedback", "error", "Excel library failed to load. Save the file as CSV and retry.");
                const wb = XLSX.read(ev.target.result, { type: "array" });
                rows = XLSX.utils.sheet_to_json(wb.Sheets[wb.SheetNames[0]], { defval: "" }).map(r => Object.fromEntries(Object.entries(r).map(([k, v]) => [k.trim().toLowerCase().replace(/\s+/g, "_"), String(v).trim()])));
            }
        } catch (err) { return showFeedback("import-feedback", "error", "File could not be parsed: " + err.message); }
        const list = dbGet(KEYS.instruments), seen = new Set(list.map(i => i.barcode)), errs = []; let added = 0;
        rows.forEach((r, n) => {
            const barcode = (r.barcode || "").toUpperCase(), life = parseInt(r.max_lifespan || "100", 10);
            if (!barcode || !r.name) return errs.push(`Row ${n + 2}: barcode and name required`);
            if (seen.has(barcode)) return errs.push(`Row ${n + 2}: ${barcode} already exists`);
            if (!(life > 0)) return errs.push(`Row ${n + 2}: invalid max_lifespan`);
            seen.add(barcode);
            list.unshift({ id: uid("inst"), barcode, name: r.name, type: r.type || "General", set_code: r.set_code || "-", department: r.department || "CSSD", rfid_tag: (r.rfid_tag || "").toUpperCase(), max_lifespan: life, current_uses: 0, status: "Active", current_stage: STAGES.includes(r.current_stage) ? r.current_stage : "Sterile Store", created_at: new Date().toISOString() });
            added++;
        });
        dbSet(KEYS.instruments, list);
        logAudit("IMPORT_INSTRUMENTS", "instruments", f.name, `${added} added, ${errs.length} skipped`);
        showFeedback("import-feedback", added ? "ok" : "error", `${added} instrument(s) imported, ${errs.length} skipped.` + (errs.length ? " " + errs.slice(0, 5).join("; ") : ""));
        document.getElementById("import-file-input").value = "";
    };
    /\.csv$/i.test(f.name) ? reader.readAsText(f) : reader.readAsArrayBuffer(f);
}

document.addEventListener("DOMContentLoaded", () => {
    renderAttendance();
    const today = dateStr(), week = dateStr(new Date(Date.now() - 6 * 864e5));
    document.getElementById("report-start-date").value = week; document.getElementById("report-end-date").value = today;
    document.getElementById("report-staff-filter").innerHTML = `<option value="ALL">All Staff Members</option>` + dbGet(KEYS.users).map(u => `<option value="${esc(u.name)}">${esc(u.name)}</option>`).join("");
    ["report-start-date", "report-end-date", "report-staff-filter"].forEach(id => document.getElementById(id).addEventListener("change", () => generateWorkReport()));  // FIX #17: re-render on filter change
    generateWorkReport();
    setupLiveSearch("staff-live-search", "staff-search-dropdown", () => {
        const us = dbGet(KEYS.users).map(u => ({ title: u.name, subtitle: u.email + " | " + u.role }));
        const ps = dbGet(KEYS.processLogs).slice(0, 100).map(l => ({ title: `${l.batch} — ${l.barcode}`, subtitle: `${l.stage} | ${l.user}` }));
        return us.concat(ps);
    });
});
