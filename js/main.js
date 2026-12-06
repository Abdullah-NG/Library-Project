// ===== Catalog: search + category filter =====
const booksBox = document.getElementById("books");
const searchInput = document.getElementById("q");
const countEl = document.getElementById("count");
let activeCategory = "all";

function escapeHtml(s) {
  return s.replace(
    /[&<>"']/g,
    (c) =>
      ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[
        c
      ],
  );
}

function renderBooks() {
  const term = searchInput.value.trim().toLowerCase();
  const results = BOOKS.filter((b) => {
    const inCategory =
      activeCategory === "all" || b.category === activeCategory;
    const haystack =
      `${b.title} ${b.author} ${b.isbn} ${b.category}`.toLowerCase();
    return inCategory && haystack.includes(term);
  });

  countEl.textContent = `${results.length} ${results.length === 1 ? "title" : "titles"}`;
  const shown =
    !term && activeCategory === "all" ? results.slice(0, 6) : results; // featured on the home page; full list is on books.html

  if (!results.length) {
    booksBox.innerHTML =
      '<div class="empty">No books match your search. Try a different title, author, or ISBN.</div>';
    return;
  }

  booksBox.innerHTML = shown
    .map((b) => {
      const available = b.copies.filter((c) => c.status === "Available").length;
      const ok = available > 0;
      return `
      <article class="book" data-isbn="${escapeHtml(b.isbn)}" tabindex="0" role="button" aria-haspopup="dialog" aria-label="View details: ${escapeHtml(b.title)}">
        <div class="cover" style="background:${b.cover}">${escapeHtml(b.category)}</div>
        <div>
          <h3>${escapeHtml(b.title)}</h3>
          <small>${escapeHtml(b.author)}</small>
          <small>ISBN ${escapeHtml(b.isbn)} · Shelf ${escapeHtml(b.copies[0].shelf)}</small>
          <span class="status ${ok ? "ok" : "out"}">${ok ? `${available} of ${b.copies.length} available` : "All copies borrowed"}</span>
        </div>
      </article>`;
    })
    .join("");
}

searchInput.addEventListener("input", renderBooks);
document.querySelectorAll(".chip").forEach((chip) => {
  chip.addEventListener("click", () => {
    document
      .querySelectorAll(".chip")
      .forEach((c) => c.setAttribute("aria-pressed", "false"));
    chip.setAttribute("aria-pressed", "true");
    activeCategory = chip.dataset.cat;
    renderBooks();
  });
});
renderBooks();

// ===== Diagram tabs =====
const tabsBox = document.getElementById("tabs");
const diagramImg = document.getElementById("diagram-img");
const diagramCap = document.getElementById("diagram-cap");
const diagramLink = document.getElementById("diagram-link");

function showDiagram(id) {
  const d = DIAGRAMS.find((x) => x.id === id);
  tabsBox
    .querySelectorAll(".tab")
    .forEach((t) =>
      t.setAttribute("aria-selected", String(t.dataset.id === id)),
    );
  diagramImg.onerror = () => {
    // file not found (assets folder missing): use the inline copy instead
    diagramImg.onerror = null;
    if (typeof DIAGRAM_INLINE !== "undefined" && DIAGRAM_INLINE[id])
      diagramImg.src = DIAGRAM_INLINE[id];
  };
  diagramImg.src = d.src;
  diagramImg.alt = d.caption;
  diagramCap.textContent = d.caption;
  diagramLink.href = d.src;
}

tabsBox.innerHTML = DIAGRAMS.map(
  (d) =>
    `<button class="tab" role="tab" data-id="${d.id}" aria-selected="false">${d.label}</button>`,
).join("");
tabsBox.addEventListener("click", (e) => {
  const t = e.target.closest(".tab");
  if (t) showDiagram(t.dataset.id);
});
showDiagram(DIAGRAMS[0].id);

// ===== Hover: book card follows the cursor (3D tilt) =====
const canHover = window.matchMedia(
  "(hover: hover) and (pointer: fine)",
).matches;
const reduceMotion = window.matchMedia(
  "(prefers-reduced-motion: reduce)",
).matches;
const MAX_TILT = 10; // degrees

if (canHover && !reduceMotion) {
  booksBox.addEventListener("pointermove", (e) => {
    const card = e.target.closest(".book");
    if (!card) return;
    const r = card.getBoundingClientRect();
    const x = (e.clientX - r.left) / r.width; // 0..1
    const y = (e.clientY - r.top) / r.height; // 0..1
    card.style.setProperty("--ry", `${(x - 0.5) * 2 * MAX_TILT}deg`);
    card.style.setProperty("--rx", `${(0.5 - y) * 2 * MAX_TILT}deg`);
    card.style.setProperty("--mx", `${x * 100}%`);
    card.style.setProperty("--my", `${y * 100}%`);
  });
  booksBox.addEventListener("pointerout", (e) => {
    const card = e.target.closest(".book");
    if (!card || card.contains(e.relatedTarget)) return;
    ["--rx", "--ry", "--mx", "--my"].forEach((p) =>
      card.style.removeProperty(p),
    );
  });
}

// ===== Click: book details pop-up =====
const modal = document.getElementById("book-modal");
const modalBody = document.getElementById("modal-body");
let lastTrigger = null;
let currentIsbn = "";

function openBook(isbn, trigger) {
  const b = BOOKS.find((x) => x.isbn === isbn);
  if (!b) return;
  lastTrigger = trigger;
  currentIsbn = isbn;
  const available = b.copies.filter((c) => c.status === "Available").length;
  modalBody.innerHTML = `
    <div class="modal-top">
      <div class="cover big" style="background:${b.cover}">${escapeHtml(b.category)}</div>
      <div>
        <h3 id="modal-title">${escapeHtml(b.title)}</h3>
        <p class="modal-author">${escapeHtml(b.author)}</p>
        <dl class="meta">
          <div><dt>ISBN</dt><dd>${escapeHtml(b.isbn)}</dd></div>
          <div><dt>Category</dt><dd>${escapeHtml(b.category)}</dd></div>
        </dl>
        <span class="status ${available ? "ok" : "out"}">${available ? `${available} of ${b.copies.length} available` : "All copies borrowed"}</span>
      </div>
    </div>
    <h4>Copies</h4>
    <ul class="copies">
      ${b.copies
        .map(
          (c, i) => `
        <li>
          <span>Copy ${i + 1} · Shelf ${escapeHtml(c.shelf)}</span>
          <span class="status ${c.status === "Available" ? "ok" : "out"}">${c.status}</span>
        </li>`,
        )
        .join("")}
    </ul>
    <div class="modal-actions">
      <button class="btn primary" id="borrow-btn" ${available ? "" : "disabled"}>Request to borrow</button>
      <button class="btn ghost" data-close>Close</button>
    </div>
    <p class="modal-msg" id="modal-msg" role="status"></p>`;
  modal.showModal();
}

booksBox.addEventListener("click", (e) => {
  const card = e.target.closest(".book");
  if (card) openBook(card.dataset.isbn, card);
});
booksBox.addEventListener("keydown", (e) => {
  if (e.key !== "Enter" && e.key !== " ") return;
  const card = e.target.closest(".book");
  if (!card) return;
  e.preventDefault();
  openBook(card.dataset.isbn, card);
});

modal.addEventListener("click", (e) => {
  // click on the backdrop (the <dialog> itself) or a close button
  if (e.target === modal || e.target.closest("[data-close]")) modal.close();
  if (e.target.id === "borrow-btn") {
    window.location.href = `Profile.html?action=borrow&isbn=${encodeURIComponent(currentIsbn)}`;
  }
});
modal.addEventListener("close", () => {
  if (lastTrigger) lastTrigger.focus();
});
