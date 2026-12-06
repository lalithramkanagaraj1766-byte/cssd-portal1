// ==========================================================================
// js/scanner.js — shared camera barcode scanner (html5-qrcode)
// FIX #5/#8/#12: accepts ANY container id, un-hides the box BEFORE start,
// uses non-exact facingMode with fallbacks so desktop webcams work.
// Camera needs HTTPS or localhost.
// ==========================================================================
let _scanner = null, _scanBox = null, _lastCode = "", _lastTime = 0;

async function startCameraScan(readerId, boxId, onDecoded) {
    await stopCameraScan();
    if (typeof Html5Qrcode === "undefined") { alert("Camera library failed to load (check internet connection). You can still type or use a USB scanner."); return false; }
    if (!window.isSecureContext) { alert("Camera access requires HTTPS or localhost."); return false; }
    _scanBox = boxId ? document.getElementById(boxId) : null;
    if (_scanBox) _scanBox.classList.remove("hidden");           // must be visible before start
    const cfg = { fps: 10, qrbox: { width: 250, height: 150 } };
    const handler = text => {
        const now = Date.now(), code = String(text).trim();
        if (code === _lastCode && now - _lastTime < 2000) return;  // debounce repeats
        _lastCode = code; _lastTime = now; onDecoded(code);
    };
    const s = new Html5Qrcode(readerId);
    const attempts = [{ facingMode: "environment" }, { facingMode: "user" }];
    let ok = false, lastErr;
    for (const c of attempts) { try { await s.start(c, cfg, handler, () => {}); ok = true; break; } catch (e) { lastErr = e; } }
    if (!ok) {
        try { const cams = await Html5Qrcode.getCameras(); if (cams.length) { await s.start(cams[0].id, cfg, handler, () => {}); ok = true; } } catch (e) { lastErr = e; }
    }
    if (!ok) { if (_scanBox) _scanBox.classList.add("hidden"); alert("Could not start camera: " + (lastErr && lastErr.message ? lastErr.message : lastErr || "no camera found")); return false; }
    _scanner = s; return true;
}
async function stopCameraScan() {
    if (_scanner) { try { await _scanner.stop(); _scanner.clear(); } catch (e) {} _scanner = null; }
    if (_scanBox) { _scanBox.classList.add("hidden"); _scanBox = null; }
}
window.addEventListener("beforeunload", () => { if (_scanner) _scanner.stop().catch(() => {}); });
