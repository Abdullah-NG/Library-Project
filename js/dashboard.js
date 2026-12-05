/* ==========================================================================
   Athenaeum - Librarian Dashboard  (script.js)
   Plain JavaScript, one file. Works when you just double-click the HTML.

   HOW THIS FILE IS ORGANISED (search for the numbered banners):
     1 settings   2 DOM helpers   3 formatting   4 store   5 toast/confirm
     6 tabs/covers   7 demo data   8 library service   9-13 components   14 boot

   RULES OF THE CODE
   - HTML hooks:  data-component (root of a component), data-slot (text/list that JS fills),
                  data-action (a button).  CSS classes are only for styling (BEM).
   - The UI never edits data directly. It calls library.xxx(); that returns { ok, message }
     and toastResult() shows it. Components re-render by themselves via store.subscribe().
   - Build HTML only with the html`...` tag: it escapes every ${value} (no HTML injection).
   - Business rules (fines, who can borrow...) belong in section 8, never in a component.

   REUSING IT ON ANOTHER PAGE (Books, Profile, Home...)
   - Link the same script.js and style.css. Components start only if their root exists in the
     page, e.g. <div data-component="navbar" data-active="books"></div>.
   - Use window.Athenaeum.store / window.Athenaeum.library to read data or run actions,
     e.g. Athenaeum.helpers.toastResult(Athenaeum.library.checkoutBook(memberId, bookId)).
   - Reset the demo data from the console: Athenaeum.store.reset()
   ========================================================================== */

(function () {
  "use strict";

  /* ============================================================
   1. SETTINGS
   ============================================================ */

  // Single place for app-wide settings. Change values here, not inside components.

  const APP = Object.freeze({
    name: "Athenaeum",
    storageKey: "athenaeum:data", // localStorage key shared by ALL pages
    storageVersion: 3, // bump this when the shape of the data changes
    referenceDate: "2026-11-29", // "today" for the demo (the Test Clock moves from here)
    loanPeriodDays: 14, // a loan is due 14 days after it is borrowed
    finePerDay: 0.5, // USD per overdue day
  });

  // Add the real file names of your pages here. The navbar is built from NAV_LINKS.
  const ROUTES = Object.freeze({
    home: "index.html",
    books: "books.html",
    profile: "profile.html",
    dashboard: "dashboard.html",
    login: null, // e.g. 'login.html' - when set, "Sign Out" redirects there
  });

  const NAV_LINKS = Object.freeze([
    { id: "home", label: "Home", href: ROUTES.home },
    { id: "books", label: "Books", href: ROUTES.books },
    { id: "profile", label: "Profile", href: ROUTES.profile },
    { id: "dashboard", label: "Dashboard", href: ROUTES.dashboard },
  ]);

  const CATEGORIES = Object.freeze([
    "Fiction",
    "Science",
    "Architecture",
    "History",
    "Philosophy",
    "Literature",
  ]);

  // Preset covers offered in "Add New Book". They are normal image files from the assets folder.
  // To use your own images: put them in the "assets" folder next to dashboard.html
  // and list their file names here (the order = the order shown in the picker).
  const COVERS_DIR = "assets/";
  const COVER_FILES = [
    "cover-1.jpg",
    "cover-2.jpg",
    "cover-3.jpg",
    "cover-4.jpg",
    "cover-5.jpg",
    "cover-6.jpg",
    "cover-7.jpg",
    "cover-8.jpg",
  ];
  const PRESET_COVERS = Object.freeze(
    COVER_FILES.map((file) => COVERS_DIR + file),
  );

  // Images chosen from your computer are shrunk to this size before saving (localStorage is small).
  const MAX_UPLOAD_BYTES = 15 * 1024 * 1024; // refuse source files bigger than 15 MB
  const COVER_MAX_WIDTH = 400;
  const COVER_MAX_HEIGHT = 600;

  /* ============================================================
   2. DOM HELPERS (html template tag escapes every value)
   ============================================================ */

  // Tiny DOM helpers + a safe HTML template tag. No libraries needed.

  const $ = (selector, root = document) => root.querySelector(selector);
  const $$ = (selector, root = document) => [
    ...root.querySelectorAll(selector),
  ];

  function escapeHtml(value) {
    return String(value)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  class SafeHtml {
    constructor(value) {
      this.value = value;
    }
    toString() {
      return this.value;
    }
  }

  /** Mark a string as already-safe HTML (use only for markup YOU wrote). */
  const raw = (value) => new SafeHtml(value);

  function toHtml(value) {
    if (value instanceof SafeHtml) return value.value;
    if (Array.isArray(value)) return value.map(toHtml).join("");
    if (value === null || value === undefined || value === false) return "";
    return escapeHtml(value);
  }

  /**
   * Tagged template that escapes every ${value} automatically, so user data
   * (book titles, names...) can never inject HTML. Nested html`` results and
   * arrays of them are inserted as-is.
   *
   *   html`<li>${book.title}</li>`
   *   html`<ul>${books.map((b) => html`<li>${b.title}</li>`)}</ul>`
   */
  function html(strings, ...values) {
    let out = strings[0];
    values.forEach((value, i) => {
      out += toHtml(value) + strings[i + 1];
    });
    return new SafeHtml(out);
  }

  /** Replace the content of `element` with the result of html`...`. */
  function render(element, safeHtml) {
    element.innerHTML = safeHtml.toString();
  }

  /** Set the text of `[data-slot="name"]` inside `root`. */
  function setSlot(root, name, value) {
    const el = $(`[data-slot="${name}"]`, root);
    if (el) el.textContent = value;
  }

  /** Event delegation: one listener on `root` for every matching child, even ones added later. */
  function delegate(root, type, selector, handler) {
    root.addEventListener(type, (event) => {
      const target = event.target.closest(selector);
      if (target && root.contains(target)) handler(event, target);
    });
  }

  /* ============================================================
   3. FORMAT + DATE HELPERS
   ============================================================ */

  // Formatting + date helpers. Dates are plain 'YYYY-MM-DD' strings and are
  // calculated in UTC so results never change with the user's time zone.

  const usd = new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
  });

  const formatMoney = (amount) => usd.format(amount);

  const DAY_MS = 86_400_000;

  const toTime = (iso) => {
    const [y, m, d] = iso.split("-").map(Number);
    return Date.UTC(y, m - 1, d);
  };

  const toISO = (time) => new Date(time).toISOString().slice(0, 10);

  const addDays = (iso, days) => toISO(toTime(iso) + days * DAY_MS);

  /** Whole days from b to a (a - b). */
  const diffDays = (a, b) => Math.round((toTime(a) - toTime(b)) / DAY_MS);

  function uid(prefix = "id") {
    return `${prefix}-${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
  }

  /* ============================================================
   4. STORE (observable data saved in localStorage)
   ============================================================ */

  // A small observable store saved in localStorage.
  // Every page that calls createStore() with the same key shares the same data,
  // and open tabs/pages stay in sync automatically.

  function createStore({ key, version = 1, initialState }) {
    const listeners = new Set();
    let state = load();

    function load() {
      try {
        const saved = JSON.parse(localStorage.getItem(key));
        if (saved && saved.version === version) return saved.data;
      } catch {
        /* corrupted or blocked storage: fall back to the initial data */
      }
      return structuredClone(initialState);
    }

    function persist() {
      try {
        localStorage.setItem(key, JSON.stringify({ version, data: state }));
      } catch (error) {
        console.warn("[store] could not save to localStorage", error);
      }
    }

    const notify = () => listeners.forEach((listener) => listener(state));

    // Another tab/page changed the data -> reload and re-render.
    window.addEventListener("storage", (event) => {
      if (event.key === key) {
        state = load();
        notify();
      }
    });

    return {
      getState: () => state,

      /** Change data safely: mutate the `draft` inside the callback. Saves + notifies subscribers. */
      update(mutator) {
        const draft = structuredClone(state);
        mutator(draft);
        state = draft;
        persist();
        notify();
      },

      /** Call `listener(state)` on every change. Returns an unsubscribe function. */
      subscribe(listener) {
        listeners.add(listener);
        return () => listeners.delete(listener);
      },

      /** Throw away saved data and go back to the seed data. */
      reset() {
        state = structuredClone(initialState);
        persist();
        notify();
      },
    };
  }

  /* ============================================================
   5. TOAST + CONFIRM DIALOG
   ============================================================ */

  // Small "toast" notifications. Usage:
  //   showToast('Saved!');  showToast('Oops', { type: 'error' });  toastResult(service.addBook(...));

  function getRegion() {
    let region = document.getElementById("toast-region");
    if (!region) {
      region = document.createElement("div");
      region.id = "toast-region";
      region.className = "toast-region";
      region.setAttribute("role", "status");
      region.setAttribute("aria-live", "polite");
      document.body.append(region);
    }
    return region;
  }

  function showToast(message, { type = "success", duration = 3500 } = {}) {
    const toast = document.createElement("div");
    toast.className = `toast toast--${type}`;
    toast.textContent = message;
    getRegion().append(toast);
    setTimeout(() => toast.remove(), duration);
  }

  /** Shows a service result ({ ok, message }) as a success or error toast. */
  function toastResult(result) {
    showToast(result.message, { type: result.ok ? "success" : "error" });
    return result;
  }

  /**
   * Accessible confirm dialog built on the native <dialog> element.
   *   if (await confirmDialog({ title: 'Delete?', message: '...', danger: true })) { ... }
   */
  function confirmDialog({
    title,
    message,
    confirmLabel = "Confirm",
    cancelLabel = "Cancel",
    danger = false,
  }) {
    if (
      typeof HTMLDialogElement === "undefined" ||
      !HTMLDialogElement.prototype.showModal
    ) {
      return Promise.resolve(window.confirm(`${title}\n\n${message}`)); // very old browsers
    }

    return new Promise((resolve) => {
      const dialog = document.createElement("dialog");
      dialog.className = "dialog";
      dialog.innerHTML = html` <form method="dialog" class="dialog__body">
        <h2 class="dialog__title">${title}</h2>
        <p class="dialog__text">${message}</p>
        <div class="dialog__actions">
          <button class="btn btn--outline" value="cancel">
            ${cancelLabel}
          </button>
          <button
            class="btn ${danger ? "btn--danger" : "btn--primary"}"
            value="confirm"
            autofocus
          >
            ${confirmLabel}
          </button>
        </div>
      </form>`.toString();

      dialog.addEventListener("close", () => {
        resolve(dialog.returnValue === "confirm"); // Esc or Cancel -> false
        dialog.remove();
      });

      document.body.append(dialog);
      dialog.showModal();
    });
  }

  /* ============================================================
   6. TABS + BOOK COVERS
   ============================================================ */

  /**
   * Accessible tabs (click + arrow keys + #hash in the URL).
   *
   * Markup contract (see dashboard.html):
   *   <div class="tabs" role="tablist"><button role="tab" data-tab="a">..</button></div>
   *   <section role="tabpanel" data-panel="a">..</section>
   * Both the tablist and the panels must be inside `container`.
   */
  function initTabs(container, { syncHash = true, onChange } = {}) {
    const tabs = $$('[role="tab"][data-tab]', container);
    const panels = $$('[role="tabpanel"][data-panel]', container);
    const ids = tabs.map((tab) => tab.dataset.tab);

    function activate(id, { focus = false } = {}) {
      if (!ids.includes(id)) id = ids[0];

      tabs.forEach((tab) => {
        const isActive = tab.dataset.tab === id;
        tab.classList.toggle("is-active", isActive);
        tab.setAttribute("aria-selected", String(isActive));
        tab.tabIndex = isActive ? 0 : -1;
        if (isActive && focus) tab.focus();
      });
      panels.forEach((panel) => {
        panel.hidden = panel.dataset.panel !== id;
      });

      if (syncHash) history.replaceState(null, "", `#${id}`);
      onChange?.(id);
    }

    tabs.forEach((tab) =>
      tab.addEventListener("click", () => activate(tab.dataset.tab)),
    );

    tabs.forEach((tab, index) => {
      tab.addEventListener("keydown", (event) => {
        const last = tabs.length - 1;
        const next = {
          ArrowRight: index === last ? 0 : index + 1,
          ArrowLeft: index === 0 ? last : index - 1,
          Home: 0,
          End: last,
        }[event.key];
        if (next === undefined) return;
        event.preventDefault();
        activate(ids[next], { focus: true });
      });
    });

    activate(syncHash ? location.hash.slice(1) : ids[0]);
    return { activate };
  }

  const FALLBACK_COLORS = [
    "#a63d2a",
    "#3a3f4b",
    "#7a3b14",
    "#1e2433",
    "#2f5d50",
    "#5b3a74",
  ];

  const initialsOf = (title) =>
    title
      .replace(/[^\p{L}\p{N}]/gu, "")
      .slice(0, 2)
      .toUpperCase() || "?";

  function colorOf(title) {
    const sum = [...title].reduce(
      (total, char) => total + char.charCodeAt(0),
      0,
    );
    return FALLBACK_COLORS[sum % FALLBACK_COLORS.length];
  }

  /** Cover thumbnail: the image if the book has one, otherwise a colored badge with initials. */
  function coverHtml(book) {
    const initials = initialsOf(book.title);
    const color = colorOf(book.title);

    if (!book.cover) {
      return html`<span
        class="cover cover--fallback"
        style="background:${color}"
        aria-hidden="true"
        >${initials}</span
      >`;
    }
    return html`<img
      class="cover"
      src="${book.cover}"
      alt=""
      loading="lazy"
      data-fallback="${initials}"
      data-fallback-color="${color}"
    />`;
  }

  /** Call once per page: if a cover image fails to load, swap it for the initials badge. */
  function installCoverFallback(root = document) {
    root.addEventListener(
      "error",
      (event) => {
        const img = event.target;
        if (!(img instanceof HTMLImageElement) || !img.dataset.fallback) return;

        const badge = document.createElement("span");
        badge.className = "cover cover--fallback";
        badge.style.background = img.dataset.fallbackColor;
        badge.textContent = img.dataset.fallback;
        badge.setAttribute("aria-hidden", "true");
        img.replaceWith(badge);
      },
      true,
    ); // "error" events don't bubble, so listen in the capture phase
  }

  /* ============================================================
   7. DEMO DATA
   ============================================================ */

  // Initial demo data (used the first time, or after store.reset()).
  // Shape of the data used by every page:
  //   books:   { id, title, author, category, description, totalCopies, availableCopies, cover }
  //   members: { id, name, email, status: 'approved' | 'pending', requestedAt }
  //   loans:   { id, memberId, bookId, borrowedAt, dueAt, returnedAt | null }

  const seedState = {
    currentUser: {
      id: "u-librarian",
      name: "Eleanor Vance",
      role: "librarian",
    },

    settings: { clockOffsetDays: 0 }, // set by the "Test Real-Time Overdue Clock" buttons

    books: [
      {
        id: "b1",
        title: "The Silent Archivist",
        author: "Julian Hawthorne",
        category: "Fiction",
        description: "",
        totalCopies: 3,
        availableCopies: 3,
        cover: PRESET_COVERS[0],
      },
      {
        id: "b2",
        title: "Botanical Atlas of Northern Flora",
        author: "Dr. Astrid Lindqvist",
        category: "Science",
        description: "",
        totalCopies: 4,
        availableCopies: 4,
        cover: PRESET_COVERS[1],
      },
      {
        id: "b3",
        title: "Nordic Timber & Concrete",
        author: "Henrik Solberg",
        category: "Architecture",
        description: "",
        totalCopies: 2,
        availableCopies: 2,
        cover: PRESET_COVERS[2],
      },
      {
        id: "b4",
        title: "Celestial Mechanics",
        author: "Prof. Arthur Vance",
        category: "Science",
        description: "",
        totalCopies: 2,
        availableCopies: 1,
        cover: PRESET_COVERS[3],
      },
      {
        id: "b5",
        title: "Letters from the Mediterranean",
        author: "Elena Castellanos",
        category: "History",
        description: "",
        totalCopies: 3,
        availableCopies: 3,
        cover: PRESET_COVERS[4],
      },
      {
        id: "b6",
        title: "On Stillness and Inquiry",
        author: "Marcus Aurelius Thorne",
        category: "Philosophy",
        description: "",
        totalCopies: 2,
        availableCopies: 2,
        cover: PRESET_COVERS[5],
      },
      {
        id: "b7",
        title: "The Glass Bookbinder",
        author: "Clara Moreau",
        category: "Literature",
        description: "",
        totalCopies: 1,
        availableCopies: 0,
        cover: PRESET_COVERS[6],
      },
      {
        id: "b8",
        title: "Civic Gardens & Public Commons",
        author: "Samuel Brooks",
        category: "Architecture",
        description: "",
        totalCopies: 3,
        availableCopies: 3,
        cover: PRESET_COVERS[7],
      },
    ],

    members: [
      {
        id: "m1",
        name: "Clara Bennett",
        email: "clara@member.lib",
        status: "approved",
        requestedAt: "2026-10-02",
      },
      {
        id: "m2",
        name: "Marcus Reid",
        email: "marcus@member.lib",
        status: "approved",
        requestedAt: "2026-10-15",
      },
      {
        id: "m3",
        name: "David Lin",
        email: "david@pending.lib",
        status: "pending",
        requestedAt: "2026-11-28",
      },
    ],

    loans: [
      {
        id: "l1",
        memberId: "m2",
        bookId: "b4",
        borrowedAt: "2026-11-10",
        dueAt: "2026-11-24",
        returnedAt: null,
      },
      {
        id: "l2",
        memberId: "m2",
        bookId: "b7",
        borrowedAt: "2026-11-26",
        dueAt: "2026-12-10",
        returnedAt: null,
      },
    ],
  };

  /* ============================================================
   8. LIBRARY SERVICE (all business rules - no DOM code here)
   ============================================================ */

  // All business rules live here (no DOM code!), so every page can reuse them.
  //
  // 1) Selectors  - pure functions: (state) => data to display
  // 2) Actions    - created by createLibraryService(store); each one returns
  //                 { ok: true, message } or { ok: false, message }
  //                 so the UI only has to show the message (toastResult).

  const sum = (items, pick) =>
    items.reduce((total, item) => total + pick(item), 0);

  /* ------------------------------------------------------------------ */
  /* Selectors                                                          */
  /* ------------------------------------------------------------------ */

  /** The current date of the app = reference date + test-clock offset. */
  const getToday = (state) =>
    addDays(APP.referenceDate, state.settings.clockOffsetDays);

  /**
   * Status + fine of one loan.
   *   status: 'returned' | 'overdue' | 'active'
   *   fine:   daysLate * APP.finePerDay (for returned loans: counted until the return date)
   */
  function describeLoan(loan, state) {
    const today = getToday(state);
    const daysLate = Math.max(
      0,
      diffDays(loan.returnedAt ?? today, loan.dueAt),
    );
    const status = loan.returnedAt
      ? "returned"
      : daysLate > 0
        ? "overdue"
        : "active";
    return {
      status,
      daysLate,
      daysLeft: diffDays(loan.dueAt, today),
      fine: daysLate * APP.finePerDay,
    };
  }

  function getStats(state) {
    const openLoans = state.loans.filter((loan) => !loan.returnedAt);
    const overdue = openLoans
      .map((loan) => describeLoan(loan, state))
      .filter((info) => info.status === "overdue");

    return {
      today: getToday(state),
      titles: state.books.length,
      copiesTotal: sum(state.books, (book) => book.totalCopies),
      copiesAvailable: sum(state.books, (book) => book.availableCopies),
      activeLoans: openLoans.length,
      overdueCount: overdue.length,
      totalFines: sum(overdue, (info) => info.fine),
      pendingCount: state.members.filter(
        (member) => member.status === "pending",
      ).length,
    };
  }

  /** Rows for the loans table. filter: 'active' (not returned) | 'overdue' | 'returned' */
  function getLoanRows(state, filter = "active") {
    const matches = {
      active: (info) => info.status !== "returned",
      overdue: (info) => info.status === "overdue",
      returned: (info) => info.status === "returned",
    }[filter];

    return state.loans
      .map((loan) => ({
        loan,
        info: describeLoan(loan, state),
        member: state.members.find((member) => member.id === loan.memberId),
        book: state.books.find((book) => book.id === loan.bookId),
      }))
      .filter(({ info }) => matches(info))
      .sort((a, b) => a.loan.dueAt.localeCompare(b.loan.dueAt));
  }

  /** Rows for the members table: each member + their open loans and live fines. */
  function getMemberRows(state) {
    return state.members.map((member) => {
      const open = state.loans.filter(
        (loan) => loan.memberId === member.id && !loan.returnedAt,
      );
      return {
        member,
        activeLoans: open.length,
        fines: sum(open, (loan) => describeLoan(loan, state).fine),
      };
    });
  }

  /* ------------------------------------------------------------------ */
  /* Actions                                                            */
  /* ------------------------------------------------------------------ */

  const ok = (message) => ({ ok: true, message });
  const fail = (message) => ({ ok: false, message });
  const clean = (value) => String(value ?? "").trim();
  const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

  function parseBook(input) {
    const title = clean(input.title);
    const author = clean(input.author);
    const totalCopies = Number.parseInt(input.totalCopies, 10);

    if (!title) return { error: "Title is required." };
    if (!author) return { error: "Author is required." };
    if (!CATEGORIES.includes(input.category))
      return { error: "Choose a category." };
    if (
      !Number.isInteger(totalCopies) ||
      totalCopies < 1 ||
      totalCopies > 999
    ) {
      return { error: "Total copies must be a number between 1 and 999." };
    }
    return {
      value: {
        title,
        author,
        category: input.category,
        totalCopies,
        description: clean(input.description),
        cover: clean(input.cover),
      },
    };
  }

  function createLibraryService(store) {
    const state = () => store.getState();
    const openLoansOf = (key, id) =>
      state().loans.filter((loan) => loan[key] === id && !loan.returnedAt);

    return {
      /* ---------------- books ---------------- */
      addBook(input) {
        const { value, error } = parseBook(input);
        if (error) return fail(error);

        store.update((draft) => {
          draft.books.push({
            id: uid("b"),
            ...value,
            availableCopies: value.totalCopies,
          });
        });
        return ok(`“${value.title}” was added to the catalog.`);
      },

      updateBook(id, input) {
        const book = state().books.find((item) => item.id === id);
        if (!book) return fail("Book not found.");

        const { value, error } = parseBook(input);
        if (error) return fail(error);

        const onLoan = book.totalCopies - book.availableCopies;
        if (value.totalCopies < onLoan) {
          return fail(
            `${onLoan} copies are on loan, so total copies can't be lower than ${onLoan}.`,
          );
        }

        store.update((draft) => {
          const target = draft.books.find((item) => item.id === id);
          Object.assign(target, value, {
            availableCopies: value.totalCopies - onLoan,
          });
        });
        return ok(`“${value.title}” was updated.`);
      },

      removeBook(id) {
        const book = state().books.find((item) => item.id === id);
        if (!book) return fail("Book not found.");

        const onLoan = openLoansOf("bookId", id).length;
        if (onLoan > 0)
          return fail(
            `Can't remove “${book.title}”: ${onLoan} cop${onLoan === 1 ? "y is" : "ies are"} on loan.`,
          );

        store.update((draft) => {
          draft.books = draft.books.filter((item) => item.id !== id);
        });
        return ok(`“${book.title}” was removed from the catalog.`);
      },

      /* ---------------- loans ---------------- */
      /** Used by the member-facing pages (Books page): a member borrows a book. */
      checkoutBook(memberId, bookId) {
        const member = state().members.find((item) => item.id === memberId);
        const book = state().books.find((item) => item.id === bookId);

        if (!member || member.status !== "approved")
          return fail("Only approved members can borrow books.");
        if (!book) return fail("Book not found.");
        if (book.availableCopies < 1)
          return fail(`No copies of “${book.title}” are available right now.`);
        if (
          openLoansOf("memberId", memberId).some(
            (loan) => loan.bookId === bookId,
          )
        ) {
          return fail(`${member.name} already has “${book.title}”.`);
        }

        store.update((draft) => {
          const today = getToday(draft);
          draft.books.find((item) => item.id === bookId).availableCopies -= 1;
          draft.loans.push({
            id: uid("l"),
            memberId,
            bookId,
            borrowedAt: today,
            dueAt: addDays(today, APP.loanPeriodDays),
            returnedAt: null,
          });
        });
        return ok(`${member.name} borrowed “${book.title}”.`);
      },

      markReturned(loanId) {
        const loan = state().loans.find((item) => item.id === loanId);
        if (!loan || loan.returnedAt)
          return fail("This loan is already closed.");

        store.update((draft) => {
          const target = draft.loans.find((item) => item.id === loanId);
          target.returnedAt = getToday(draft);
          const book = draft.books.find((item) => item.id === target.bookId);
          if (book)
            book.availableCopies = Math.min(
              book.totalCopies,
              book.availableCopies + 1,
            );
        });
        return ok("Book marked as returned.");
      },

      /** Demo only: a real app would call a backend / send an e-mail here. */
      sendWarning(loanId) {
        const loan = state().loans.find((item) => item.id === loanId);
        const member =
          loan && state().members.find((item) => item.id === loan.memberId);
        if (!member) return fail("Member not found.");
        return ok(`Warning sent to ${member.email}.`);
      },

      setClockOffset(days) {
        const offset = Math.min(
          365,
          Math.max(0, Number.parseInt(days, 10) || 0),
        );
        store.update((draft) => {
          draft.settings.clockOffsetDays = offset;
        });
        return ok(
          offset === 0
            ? "Clock reset to the reference date."
            : `Clock moved ${offset} days ahead.`,
        );
      },

      /* ---------------- members ---------------- */
      addMember({ name, email, password }) {
        const fullName = clean(name);
        const mail = clean(email).toLowerCase();

        if (!fullName) return fail("Full name is required.");
        if (!EMAIL_PATTERN.test(mail))
          return fail("Enter a valid email address.");
        if (clean(password).length < 4)
          return fail("The temporary password needs at least 4 characters.");
        if (
          state().members.some((member) => member.email.toLowerCase() === mail)
        ) {
          return fail("A member with this email already exists.");
        }

        store.update((draft) => {
          draft.members.push({
            id: uid("m"),
            name: fullName,
            email: mail,
            status: "approved",
            requestedAt: getToday(draft),
            tempPassword: clean(password), // DEMO ONLY - never store passwords like this in a real app
          });
        });
        return ok(`${fullName} was added as an approved member.`);
      },

      approveMember(id) {
        const member = state().members.find((item) => item.id === id);
        if (!member || member.status !== "pending")
          return fail("This registration is no longer pending.");

        store.update((draft) => {
          draft.members.find((item) => item.id === id).status = "approved";
        });
        return ok(`${member.name} was approved.`);
      },

      rejectMember(id) {
        const member = state().members.find((item) => item.id === id);
        if (!member || member.status !== "pending")
          return fail("This registration is no longer pending.");

        store.update((draft) => {
          draft.members = draft.members.filter((item) => item.id !== id);
        });
        return ok(`${member.name}'s registration was rejected.`);
      },

      deleteMember(id) {
        const member = state().members.find((item) => item.id === id);
        if (!member) return fail("Member not found.");

        const open = openLoansOf("memberId", id).length;
        if (open > 0)
          return fail(
            `Can't delete ${member.name}: ${open} book${open === 1 ? " is" : "s are"} still on loan.`,
          );

        store.update((draft) => {
          draft.members = draft.members.filter((item) => item.id !== id);
        });
        return ok(`${member.name} was deleted.`);
      },
    };
  }

  /* ============================================================
   9. COMPONENT: navbar
   ============================================================ */

  /**
   * Shared navbar. Put <div data-component="navbar"></div> in the page and call:
   *   mountNavbar(document.querySelector('[data-component="navbar"]'), { active: 'dashboard' });
   * `active` = the `id` of the link in NAV_LINKS (config.js).
   */
  function mountNavbar(root, { active } = {}) {
    render(
      root,
      html` <header class="navbar">
        <div class="navbar__inner container">
          <a class="navbar__brand" href="${ROUTES.home}">${APP.name}</a>
          <nav class="navbar__links" aria-label="Main navigation">
            ${NAV_LINKS.map(
              (link) =>
                html` <a
                  class="navbar__link ${link.id === active
                    ? "navbar__link--active"
                    : ""}"
                  href="${link.href}"
                  ${link.id === active ? html`aria-current="page"` : ""}
                  >${link.label}</a
                >`,
            )}
          </nav>
          <button type="button" class="btn btn--dark" data-action="sign-out">
            Sign Out
          </button>
        </div>
      </header>`,
    );

    delegate(root, "click", '[data-action="sign-out"]', () => {
      if (ROUTES.login) {
        location.assign(ROUTES.login);
      } else {
        showToast(
          "Signed out (demo). Set ROUTES.login in js/core/config.js to redirect.",
          { type: "info" },
        );
      }
    });
  }

  /* ============================================================
   10. COMPONENT: stat cards
   ============================================================ */

  /** Fills the four stat cards (every number is a [data-slot] in the HTML). */
  function mountStats({ root, store }) {
    function renderStats(state) {
      const stats = getStats(state);
      setSlot(root, "stat-titles", stats.titles);
      setSlot(root, "stat-copies-available", stats.copiesAvailable);
      setSlot(root, "stat-copies-total", stats.copiesTotal);
      setSlot(root, "stat-active-loans", stats.activeLoans);
      setSlot(root, "stat-overdue", stats.overdueCount);
      setSlot(root, "stat-fines", formatMoney(stats.totalFines));
      setSlot(root, "stat-pending", stats.pendingCount);
    }

    renderStats(store.getState());
    return store.subscribe(renderStats);
  }

  /* ============================================================
   11. COMPONENT: book inventory tab
   ============================================================ */

  /** "Book Inventory" tab: add/edit form + catalog table. */
  function mountInventory({ root, store, library }) {
    const form = $('[data-slot="book-form"]', root);
    const body = $('[data-slot="catalog-body"]', root);
    const picker = $('[data-slot="cover-picker"]', root);
    const field = (name) => form.elements.namedItem(name);

    let coverValue = ""; // the cover that will be saved (preset path, URL or uploaded data)
    let editingId = null; // null = "add" mode

    /* ---------- static pieces built from config ---------- */
    render(
      field("category"),
      html`${CATEGORIES.map(
        (name) => html`<option value="${name}">${name}</option>`,
      )}`,
    );

    render(
      picker,
      html`${PRESET_COVERS.map(
        (src, index) =>
          html` <button
            type="button"
            class="cover-picker__item"
            data-cover="${src}"
            aria-pressed="false"
            aria-label="Preset cover ${index + 1}"
          >
            <img src="${src}" alt="" />
          </button>`,
      )}`,
    );

    // If a preset image file is missing from the assets folder, hide its button.
    picker.addEventListener(
      "error",
      (event) => {
        if (event.target instanceof HTMLImageElement)
          event.target.closest(".cover-picker__item")?.remove();
      },
      true,
    );

    /* ---------- cover selection (last choice wins) ---------- */
    function applyCover(value) {
      coverValue = value;
      $$("[data-cover]", picker).forEach((button) => {
        const selected = button.dataset.cover === value;
        button.classList.toggle("is-selected", selected);
        button.setAttribute("aria-pressed", String(selected));
      });
    }

    delegate(picker, "click", "[data-cover]", (event, button) => {
      field("coverUrl").value = "";
      field("coverFile").value = "";
      applyCover(button.dataset.cover);
    });

    field("coverUrl").addEventListener("input", (event) => {
      field("coverFile").value = "";
      applyCover(event.target.value.trim());
    });

    field("coverFile").addEventListener("change", (event) => {
      const [file] = event.target.files;
      if (!file) return;

      if (!file.type.startsWith("image/")) {
        showToast("Please choose an image file.", { type: "error" });
        event.target.value = "";
        return;
      }
      if (file.size > MAX_UPLOAD_BYTES) {
        showToast(
          `Image is too large (max ${Math.round(MAX_UPLOAD_BYTES / 1024 / 1024)} MB).`,
          { type: "error" },
        );
        event.target.value = "";
        return;
      }

      // Read the picked file, shrink it with a <canvas>, and keep the small JPEG as the cover.
      const reader = new FileReader();
      reader.onload = () => {
        const img = new Image();
        img.onload = () => {
          const ratio = Math.min(
            1,
            COVER_MAX_WIDTH / img.width,
            COVER_MAX_HEIGHT / img.height,
          );
          const canvas = document.createElement("canvas");
          canvas.width = Math.max(1, Math.round(img.width * ratio));
          canvas.height = Math.max(1, Math.round(img.height * ratio));
          const ctx = canvas.getContext("2d");
          ctx.fillStyle = "#fff"; // PNGs with transparency get a white background in JPEG
          ctx.fillRect(0, 0, canvas.width, canvas.height);
          ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
          field("coverUrl").value = "";
          applyCover(canvas.toDataURL("image/jpeg", 0.85));
        };
        img.onerror = () => {
          showToast("Could not read this image.", { type: "error" });
          event.target.value = "";
        };
        img.src = String(reader.result);
      };
      reader.readAsDataURL(file);
    });

    /* ---------- add / edit mode ---------- */
    function syncMode() {
      setSlot(
        root,
        "book-form-title",
        editingId ? "Edit Book" : "Add New Book",
      );
      setSlot(
        root,
        "book-form-submit",
        editingId ? "Save Changes" : "Add Book to Catalog",
      );
      $('[data-action="cancel-edit"]', root).hidden = !editingId;
    }

    function resetForm() {
      form.reset();
      editingId = null;
      applyCover("");
      syncMode();
    }

    form.addEventListener("submit", (event) => {
      event.preventDefault(); // native validation (required, min...) already ran
      const data = Object.fromEntries(new FormData(form));
      const result = editingId
        ? library.updateBook(editingId, { ...data, cover: coverValue })
        : library.addBook({ ...data, cover: coverValue });

      toastResult(result);
      if (result.ok) resetForm();
    });

    $('[data-action="cancel-edit"]', root).addEventListener("click", resetForm);

    /* ---------- table ---------- */
    delegate(body, "click", '[data-action="edit-book"]', (event, button) => {
      const book = store
        .getState()
        .books.find((item) => item.id === button.dataset.id);
      if (!book) return;

      editingId = book.id;
      field("title").value = book.title;
      field("author").value = book.author;
      field("category").value = book.category;
      field("totalCopies").value = book.totalCopies;
      field("description").value = book.description;
      field("coverFile").value = "";
      const isCustomUrl =
        book.cover &&
        !book.cover.startsWith("data:") &&
        !PRESET_COVERS.includes(book.cover);
      field("coverUrl").value = isCustomUrl ? book.cover : "";
      applyCover(book.cover);
      syncMode();

      form.scrollIntoView?.({ behavior: "smooth", block: "start" });
      field("title").focus();
    });

    delegate(
      body,
      "click",
      '[data-action="remove-book"]',
      async (event, button) => {
        const book = store
          .getState()
          .books.find((item) => item.id === button.dataset.id);
        if (!book) return;

        const confirmed = await confirmDialog({
          title: "Remove this book?",
          message: `“${book.title}” will be removed from the catalog.`,
          confirmLabel: "Remove",
          danger: true,
        });
        if (confirmed) toastResult(library.removeBook(book.id));
      },
    );

    const row = (book) =>
      html` <tr>
        <td>
          <div class="book-cell">
            ${coverHtml(book)}
            <div>
              <p class="cell-main">${book.title}</p>
              <p class="cell-sub">${book.author}</p>
            </div>
          </div>
        </td>
        <td>${book.category}</td>
        <td>
          <span
            class="availability ${book.availableCopies === 0
              ? "availability--out"
              : "availability--ok"}"
            >${book.availableCopies}</span
          >
          / ${book.totalCopies}
        </td>
        <td class="table__actions">
          <button
            type="button"
            class="btn btn--outline btn--sm"
            data-action="edit-book"
            data-id="${book.id}"
          >
            Edit
          </button>
          <button
            type="button"
            class="btn btn--outline-danger btn--sm"
            data-action="remove-book"
            data-id="${book.id}"
          >
            Remove
          </button>
        </td>
      </tr>`;

    function renderTable(state) {
      setSlot(root, "catalog-count", state.books.length);
      render(
        body,
        state.books.length
          ? html`${state.books.map(row)}`
          : html`<tr>
              <td colspan="4" class="empty">
                The catalog is empty. Add your first book.
              </td>
            </tr>`,
      );
    }

    syncMode();
    renderTable(store.getState());
    return store.subscribe(renderTable);
  }

  /* ============================================================
   12. COMPONENT: loans tab
   ============================================================ */

  const EMPTY_TEXT = {
    active: "No active loans.",
    overdue: "Nothing is overdue. Nice!",
    returned: "No returned books yet.",
  };

  function statusBadge({ info, loan }) {
    if (info.status === "returned")
      return html`<span class="status status--returned"
        >Returned ${loan.returnedAt}</span
      >`;
    if (info.status === "overdue")
      return html`<span class="status status--overdue"
        >Overdue (${info.daysLate}d)</span
      >`;
    if (info.daysLeft === 0)
      return html`<span class="status status--due-today">Due today</span>`;
    return html`<span class="status status--ontime"
      >On time (${info.daysLeft}d left)</span
    >`;
  }

  /** "Overdue & Loans" tab: filter chips, test clock and the loans table. */
  function mountLoans({ root, store, library }) {
    const body = $('[data-slot="loans-body"]', root);
    let filter = "active";

    const row = (item) => {
      const { loan, info, member, book } = item;
      return html` <tr>
        <td>
          <p class="cell-main">${member?.name ?? "Deleted member"}</p>
          <p class="cell-sub">${member?.email ?? ""}</p>
        </td>
        <td>
          <p class="cell-main">${book?.title ?? "Removed book"}</p>
          <p class="cell-sub cell-sub--mono">Borrowed ${loan.borrowedAt}</p>
        </td>
        <td class="mono">${loan.dueAt}</td>
        <td>${statusBadge(item)}</td>
        <td>
          <span class="fine ${info.fine > 0 ? "fine--due" : ""}"
            >${formatMoney(info.fine)}</span
          >
        </td>
        <td class="table__actions">
          ${info.status === "returned"
            ? ""
            : html` <button
                  type="button"
                  class="btn btn--outline-danger btn--sm"
                  data-action="send-warning"
                  data-id="${loan.id}"
                >
                  Send Warning
                </button>
                <button
                  type="button"
                  class="btn btn--outline btn--sm"
                  data-action="mark-returned"
                  data-id="${loan.id}"
                >
                  Mark Returned
                </button>`}
        </td>
      </tr>`;
    };

    function renderTable(state) {
      const rows = getLoanRows(state, filter);
      render(
        body,
        rows.length
          ? html`${rows.map(row)}`
          : html`<tr>
              <td colspan="6" class="empty">${EMPTY_TEXT[filter]}</td>
            </tr>`,
      );
    }

    delegate(root, "click", "[data-filter]", (event, chip) => {
      filter = chip.dataset.filter;
      $$("[data-filter]", root).forEach((item) => {
        const on = item === chip;
        item.classList.toggle("is-active", on);
        item.setAttribute("aria-pressed", String(on));
      });
      renderTable(store.getState());
    });

    delegate(root, "click", "[data-days]", (event, chip) =>
      toastResult(library.setClockOffset(chip.dataset.days)),
    );
    delegate(body, "click", '[data-action="send-warning"]', (event, button) =>
      toastResult(library.sendWarning(button.dataset.id)),
    );
    delegate(body, "click", '[data-action="mark-returned"]', (event, button) =>
      toastResult(library.markReturned(button.dataset.id)),
    );

    renderTable(store.getState());
    return store.subscribe(renderTable);
  }

  /* ============================================================
   13. COMPONENT: members tab
   ============================================================ */

  /** "Members" tab: pending registrations, add-member form and members table. */
  function mountMembers({ root, store, library }) {
    const pendingList = $('[data-slot="pending-list"]', root);
    const body = $('[data-slot="members-body"]', root);
    const form = $('[data-slot="member-form"]', root);

    const pendingItem = ({ member }) =>
      html` <li class="pending-list__item">
        <div>
          <p class="cell-main">${member.name}</p>
          <p class="cell-sub">
            ${member.email} · Requested ${member.requestedAt}
          </p>
        </div>
        <div class="pending-list__actions">
          <button
            type="button"
            class="btn btn--success btn--sm"
            data-action="accept-member"
            data-id="${member.id}"
          >
            Accept
          </button>
          <button
            type="button"
            class="btn btn--outline-danger btn--sm"
            data-action="reject-member"
            data-id="${member.id}"
          >
            Reject
          </button>
        </div>
      </li>`;

    const memberRow = ({ member, activeLoans, fines }) =>
      html` <tr>
        <td>
          <p class="cell-main">${member.name}</p>
          <p class="cell-sub">${member.email}</p>
        </td>
        <td>
          <span
            class="status ${member.status === "approved"
              ? "status--approved"
              : "status--pending"}"
            >${member.status === "approved" ? "Approved" : "Pending"}</span
          >
        </td>
        <td class="mono">${activeLoans}</td>
        <td>
          <span class="fine ${fines > 0 ? "fine--due" : ""}"
            >${formatMoney(fines)}</span
          >
        </td>
        <td class="table__actions">
          <button
            type="button"
            class="btn btn--outline-danger btn--sm"
            data-action="delete-member"
            data-id="${member.id}"
          >
            Delete
          </button>
        </td>
      </tr>`;

    function renderAll(state) {
      const rows = getMemberRows(state);
      const pending = rows.filter(({ member }) => member.status === "pending");

      setSlot(root, "pending-count", pending.length);
      setSlot(root, "members-count", rows.length);

      render(
        pendingList,
        pending.length
          ? html`${pending.map(pendingItem)}`
          : html`<li class="empty">
              No registrations are waiting for review.
            </li>`,
      );
      render(
        body,
        rows.length
          ? html`${rows.map(memberRow)}`
          : html`<tr>
              <td colspan="5" class="empty">There are no members yet.</td>
            </tr>`,
      );
    }

    delegate(root, "click", '[data-action="accept-member"]', (event, button) =>
      toastResult(library.approveMember(button.dataset.id)),
    );

    delegate(
      root,
      "click",
      '[data-action="reject-member"]',
      async (event, button) => {
        const member = store
          .getState()
          .members.find((item) => item.id === button.dataset.id);
        if (!member) return;
        const confirmed = await confirmDialog({
          title: "Reject this registration?",
          message: `${member.name}'s request will be removed.`,
          confirmLabel: "Reject",
          danger: true,
        });
        if (confirmed) toastResult(library.rejectMember(member.id));
      },
    );

    delegate(
      body,
      "click",
      '[data-action="delete-member"]',
      async (event, button) => {
        const member = store
          .getState()
          .members.find((item) => item.id === button.dataset.id);
        if (!member) return;
        const confirmed = await confirmDialog({
          title: "Delete this member?",
          message: `${member.name} will be removed from the library.`,
          confirmLabel: "Delete",
          danger: true,
        });
        if (confirmed) toastResult(library.deleteMember(member.id));
      },
    );

    form.addEventListener("submit", (event) => {
      event.preventDefault();
      const result = toastResult(
        library.addMember(Object.fromEntries(new FormData(form))),
      );
      if (result.ok) form.reset();
    });

    renderAll(store.getState());
    return store.subscribe(renderAll);
  }

  /* ============================================================
   14. BOOT - wires the components to the page (skips what the page doesn't have)
   ============================================================ */

  const store = createStore({
    key: APP.storageKey,
    version: APP.storageVersion,
    initialState: seedState,
  });
  const library = createLibraryService(store);

  function boot() {
    installCoverFallback();

    const navRoot = $('[data-component="navbar"]');
    if (navRoot) mountNavbar(navRoot, { active: navRoot.dataset.active });

    const statsRoot = $('[data-component="stats"]');
    if (statsRoot) mountStats({ root: statsRoot, store });

    const tabsRoot = $('[data-component="dashboard-tabs"]');
    if (tabsRoot) {
      mountInventory({
        root: $('[data-panel="inventory"]', tabsRoot),
        store,
        library,
      });
      mountLoans({ root: $('[data-panel="loans"]', tabsRoot), store, library });
      mountMembers({
        root: $('[data-panel="members"]', tabsRoot),
        store,
        library,
      });
      initTabs(tabsRoot);
    }

    // Page header + the counters inside the tab buttons
    const header = $('[data-component="page-header"]');
    function renderHeader(state) {
      const stats = getStats(state);
      if (header) {
        setSlot(header, "user-name", state.currentUser.name);
        setSlot(header, "reference-date", stats.today);
      }
      if (tabsRoot) {
        setSlot(tabsRoot, "tab-count-inventory", stats.titles);
        setSlot(tabsRoot, "tab-count-overdue", stats.overdueCount);
        setSlot(tabsRoot, "tab-count-pending", stats.pendingCount);
      }
    }
    if (header || tabsRoot) {
      renderHeader(store.getState());
      store.subscribe(renderHeader);
    }

    // Public API for other pages / the browser console
    window.Athenaeum = {
      store,
      library,
      helpers: {
        $,
        $$,
        html,
        render,
        delegate,
        setSlot,
        showToast,
        toastResult,
        confirmDialog,
        formatMoney,
        coverHtml,
      },
      config: { APP, ROUTES, NAV_LINKS, CATEGORIES, PRESET_COVERS },
    };
  }

  if (document.readyState === "loading")
    document.addEventListener("DOMContentLoaded", boot);
  else boot();
})();
