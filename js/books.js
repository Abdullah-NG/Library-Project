// ===== Books page =====
const ACCOUNT_PAGE = "./Profile.html"; // built by another teammate

const grid = document.getElementById("grid");
const qInput = document.getElementById("q");
const onlyAvail = document.getElementById("only-available");
const chipsBox = document.getElementById("chips");
const countEl = document.getElementById("count");
const modal = document.getElementById("book-modal");
const modalBody = document.getElementById("modal-body");
let category = "all";
let lastTrigger = null;
const money = (value) => {
  return "$" + Number(value).toFixed(2);
};
const esc = (s) =>
  String(s).replace(
    /[&<>"']/g,
    (c) =>
      ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[
        c
      ],
  );
const availableCopies = (b) =>
  b.copies.filter((c) => c.status === "Available").length;
// Every action sends the user straight to the account page.
const accountUrl = (action, isbn) =>
  `${ACCOUNT_PAGE}?action=${action}&isbn=${encodeURIComponent(isbn)}`;

function coverHtml(b, cls) {
  return b.image
    ? `<img src="${esc(b.image)}" alt="" loading="lazy" onerror="this.replaceWith(Object.assign(document.createElement('span'),{textContent:'${esc(b.category)}'}))">`
    : esc(b.category);
}

// ----- chips (built from the data) -----
const categories = ["all", ...new Set(BOOKS.map((b) => b.category))];
chipsBox.innerHTML = categories
  .map(
    (c, i) =>
      `<button class="chip" aria-pressed="${i === 0}" data-cat="${esc(c)}">${c === "all" ? "All" : esc(c)}</button>`,
  )
  .join("");
chipsBox.addEventListener("click", (e) => {
  const chip = e.target.closest(".chip");
  if (!chip) return;
  chipsBox
    .querySelectorAll(".chip")
    .forEach((c) => c.setAttribute("aria-pressed", "false"));
  chip.setAttribute("aria-pressed", "true");
  category = chip.dataset.cat;
  render();
});

// ----- grid -----
function render() {
  const term = qInput.value.trim().toLowerCase();
  const list = BOOKS.filter(
    (b) =>
      (category === "all" || b.category === category) &&
      (!onlyAvail.checked || availableCopies(b) > 0) &&
      `${b.title} ${b.author} ${b.isbn} ${b.category}`
        .toLowerCase()
        .includes(term),
  );

  countEl.textContent = `${list.length} ${list.length === 1 ? "book" : "books"}`;
  if (!list.length) {
    grid.innerHTML =
      '<div class="empty">No books match your filters. Try a different search or category.</div>';
    return;
  }
  grid.innerHTML = list
    .map((b) => {
      const n = availableCopies(b);
      return `
      <article class="bcard" data-isbn="${esc(b.isbn)}" tabindex="0" role="button" aria-haspopup="dialog" aria-label="View details: ${esc(b.title)}">
        <div class="bcover ${b.image ? "has-img" : ""}" style="background:${b.cover}">${coverHtml(b)}</div>
        <div class="bbody">
          <h2>${esc(b.title)}</h2>
          <small>${esc(b.author)}</small>
          <div class="bfoot">
            <span class="price">${money(b.price)}</span>
            <span class="status ${n ? "ok" : "out"}">${n ? "Available" : "Borrowed"}</span>
          </div>
        </div>
      </article>`;
    })
    .join("");
}
qInput.addEventListener("input", render);
onlyAvail.addEventListener("change", render);

// ----- hover: card follows the cursor -----
const canHover = window.matchMedia(
  "(hover: hover) and (pointer: fine)",
).matches;
const reduceMotion = window.matchMedia(
  "(prefers-reduced-motion: reduce)",
).matches;
const MAX_TILT = 10;
if (canHover && !reduceMotion) {
  grid.addEventListener("pointermove", (e) => {
    const card = e.target.closest(".bcard");
    if (!card) return;
    const r = card.getBoundingClientRect();
    const x = (e.clientX - r.left) / r.width;
    const y = (e.clientY - r.top) / r.height;
    card.style.setProperty("--ry", `${(x - 0.5) * 2 * MAX_TILT}deg`);
    card.style.setProperty("--rx", `${(0.5 - y) * 2 * MAX_TILT}deg`);
    card.style.setProperty("--mx", `${x * 100}%`);
    card.style.setProperty("--my", `${y * 100}%`);
  });
  grid.addEventListener("pointerout", (e) => {
    const card = e.target.closest(".bcard");
    if (!card || card.contains(e.relatedTarget)) return;
    ["--rx", "--ry", "--mx", "--my"].forEach((p) =>
      card.style.removeProperty(p),
    );
  });
}

// ----- pop-up -----
function openBook(isbn, trigger) {
  const b = BOOKS.find((x) => x.isbn === isbn);
  if (!b) return;
  lastTrigger = trigger || null;
  const n = availableCopies(b);
  const img = b.image
    ? `<img class="modal-img" src="${esc(b.image)}" alt="Cover of ${esc(b.title)}">`
    : `<div class="cover big" style="background:${b.cover}">${esc(b.category)}</div>`;

  modalBody.innerHTML = `
    <div class="modal-top">
      ${img}
      <div>
        <h3 id="modal-title">${esc(b.title)}</h3>
        <p class="modal-author">${esc(b.author)}</p>
        <dl class="meta">
          <div><dt>ISBN</dt><dd>${esc(b.isbn)}</dd></div>
          <div><dt>Category</dt><dd>${esc(b.category)}</dd></div>
        </dl>
        <span class="status ${n ? "ok" : "out"}">${n ? `${n} of ${b.copies.length} available` : "All copies borrowed"}</span>
        <p class="modal-price">${money(b.price)}</p>
      </div>
    </div>
    <p class="modal-desc">${esc(b.description)}</p>
    <h4>Copies</h4>
    <ul class="copies">
      ${b.copies
        .map(
          (c, i) => `
        <li><span>Copy ${i + 1} · Shelf ${esc(c.shelf)}</span>
        <span class="status ${c.status === "Available" ? "ok" : "out"}">${c.status}</span></li>`,
        )
        .join("")}
    </ul>
    <div class="modal-actions">
      <a class="btn primary ${n ? "" : "is-disabled"}" href="${accountUrl("borrow", b.isbn)}" ${n ? "" : 'aria-disabled="true" tabindex="-1"'}>Borrow</a>
      <a class="btn primary" href="${accountUrl("buy", b.isbn)}">Buy</a>
      <a class="btn ghost" href="${accountUrl("wishlist", b.isbn)}">Add to wishlist</a>
    </div>
    ${n ? "" : '<p class="modal-msg">All copies are borrowed right now. You can still buy it or add it to your wishlist.</p>'}`;
  modal.showModal();
}

grid.addEventListener("click", (e) => {
  const card = e.target.closest(".bcard");
  if (card) openBook(card.dataset.isbn, card);
});
grid.addEventListener("keydown", (e) => {
  if (e.key !== "Enter" && e.key !== " ") return;
  const card = e.target.closest(".bcard");
  if (!card) return;
  e.preventDefault();
  openBook(card.dataset.isbn, card);
});
modal.addEventListener("click", (e) => {
  if (e.target === modal || e.target.closest("[data-close]")) modal.close();
});
modal.addEventListener("close", () => {
  if (lastTrigger) lastTrigger.focus();
});

render();
// Deep link: books.html?isbn=... opens that book's pop-up
const wanted = new URLSearchParams(location.search).get("isbn");
if (wanted) openBook(wanted);
