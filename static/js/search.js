// js/search.js — reusable live-search dropdown
// getItems() -> [{title, subtitle, raw}], onSelect(item)
function setupLiveSearch(inputId, dropdownId, getItems, onSelect) {
    const input = document.getElementById(inputId), dd = document.getElementById(dropdownId);
    if (!input || !dd) return;
    const render = () => {
        const q = input.value.trim().toLowerCase();
        if (!q) { dd.classList.add("hidden"); dd.innerHTML = ""; return; }
        const matches = getItems().filter(it => (it.title + " " + (it.subtitle || "")).toLowerCase().includes(q)).slice(0, 8);
        dd._matches = matches;
        dd.innerHTML = matches.length
            ? matches.map((m, i) => `<div class="search-item" data-i="${i}"><strong>${esc(m.title)}</strong><small>${esc(m.subtitle || "")}</small></div>`).join("")
            : `<div class="search-empty">No matches</div>`;
        dd.classList.remove("hidden");
    };
    input.addEventListener("input", render);
    input.addEventListener("focus", render);
    dd.addEventListener("mousedown", e => {
        const el = e.target.closest(".search-item"); if (!el) return;
        const m = dd._matches[+el.dataset.i]; input.value = m.title; dd.classList.add("hidden");
        if (onSelect) onSelect(m);
    });
    document.addEventListener("click", e => { if (e.target !== input && !dd.contains(e.target)) dd.classList.add("hidden"); });
}
