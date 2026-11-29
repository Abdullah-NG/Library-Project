const app = document.getElementById("app");
const authButton = document.getElementById("authButton");
const dashboardLink = document.getElementById("dashboardLink");

const initialData = {
  users: [
    {
      email: "clara@member.lib",
      password: "1234",
      name: "Clara Bennett",
      role: "member",
      joined: "2026-08-31",
    },
    {
      email: "eleanor@librarian.lib",
      password: "1234",
      name: "Eleanor Vance",
      role: "librarian",
      joined: "2025-03-12",
    },
  ],
  books: [
    {
      id: 1,
      title: "The Silent Archivist",
      author: "Julian Hawthorne",
      borrowed: "2026-11-08",
      due: "2026-11-22",
      returned: false,
    },
    {
      id: 2,
      title: "Nordic Timber & Concrete",
      author: "Henrik Solberg",
      borrowed: "2026-11-25",
      due: "2026-12-09",
      returned: false,
    },
    {
      id: 3,
      title: "Botanical Atlas of Northern Flora",
      author: "Mira Ellison",
      borrowed: "2026-10-20",
      due: "2026-11-03",
      returned: true,
      returnedDate: "2026-11-01",
    },
  ],
  pendingMembers: 1,
};

function loadData() {
  const saved = localStorage.getItem("athenaeumData");
  if (!saved) {
    localStorage.setItem("athenaeumData", JSON.stringify(initialData));
    return structuredClone(initialData);
  }
  return JSON.parse(saved);
}
let data = loadData();
let currentUser = JSON.parse(sessionStorage.getItem("athenaeumUser") || "null");
let authMode = "login";

function saveData() {
  localStorage.setItem("athenaeumData", JSON.stringify(data));
}
function setUser(user) {
  currentUser = user;
  if (user) sessionStorage.setItem("athenaeumUser", JSON.stringify(user));
  else sessionStorage.removeItem("athenaeumUser");
  render();
}
function dateDiff(date) {
  const a = new Date("2026-11-29T12:00:00");
  const b = new Date(date + "T12:00:00");
  return Math.floor((a - b) / 86400000);
}
function moneyFor(book) {
  return book.returned ? 0 : Math.max(0, dateDiff(book.due)) * 0.5;
}
function money(value) {
  return "$" + value.toFixed(2);
}
function activeBooks() {
  return data.books.filter((b) => !b.returned);
}
function memberBooks() {
  return activeBooks();
}

function render() {
  authButton.textContent = currentUser ? "Sign Out" : "Sign In";
  dashboardLink.classList.toggle(
    "hidden",
    !(currentUser && currentUser.role === "librarian"),
  );
  document.querySelectorAll("[data-page]").forEach((a) => {
    a.classList.toggle(
      "active",
      a.dataset.page ===
        (currentUser
          ? currentUser.role === "librarian"
            ? "profile"
            : "profile"
          : "profile"),
    );
  });
  if (!currentUser) renderAuth();
  else if (currentUser.role === "librarian") renderLibrarianProfile();
  else renderMemberProfile();
}
function renderAuth() {
  app.innerHTML = `
    <section class="auth-wrap">
      <div class="eyebrow">READER & STAFF ACCESS</div>
      <h1>Sign in to your library profile</h1>
      <p class="lead">Sign in to view borrowed books, due dates, and fines, or register as a member or librarian.</p>
      <div class="tabs">
        <button class="${authMode === "login" ? "selected" : ""}" data-mode="login">Login</button>
        <button class="${authMode === "register" ? "selected" : ""}" data-mode="register">Register</button>
      </div>
      <form class="panel" id="authForm">
        ${authMode === "register" ? `<div class="field"><label>Full Name</label><input name="name" placeholder="Your full name" required /></div>` : ""}
        <div class="field"><label>Email Address</label><input name="email" type="email" placeholder="name@example.com" required /></div>
        <div class="field"><label>Password</label><input name="password" type="password" placeholder="Enter your password" required /></div>
        ${authMode === "register" ? `<div class="field"><label>Account Type</label><select name="role"><option value="member">Member</option><option value="librarian">Librarian</option></select></div>` : ""}
        <button class="btn btn-primary full" type="submit">${authMode === "login" ? "Sign In" : "Create Account"}</button>
        <p id="formMessage" class="form-message"></p>
      </form>
      ${
        authMode === "login"
          ? `
        <div class="demo">
          <h3>Quick Demo Accounts (Password: 1234)</h3>
          <div class="demo-grid">
            <button class="demo-card" data-demo="member"><strong>Member · Clara Bennett</strong><span>Has borrowed & overdue books</span></button>
            <button class="demo-card" data-demo="librarian"><strong>Librarian · Eleanor Vance</strong><span>Full inventory & member dashboard</span></button>
          </div>
        </div>`
          : ""
      }
    </section>`;
  app.querySelectorAll("[data-mode]").forEach((b) =>
    b.addEventListener("click", () => {
      authMode = b.dataset.mode;
      renderAuth();
    }),
  );
  app.querySelectorAll("[data-demo]").forEach((b) =>
    b.addEventListener("click", () => {
      const user = data.users.find((u) => u.role === b.dataset.demo);
      setUser(user);
    }),
  );
  document.getElementById("authForm").addEventListener("submit", (e) => {
    e.preventDefault();
    const fd = new FormData(e.target);
    const email = fd.get("email").trim().toLowerCase();
    const password = fd.get("password");
    if (authMode === "login") {
      const user = data.users.find(
        (u) => u.email.toLowerCase() === email && u.password === password,
      );
      if (!user)
        return (document.getElementById("formMessage").textContent =
          "Email or password is incorrect.");
      setUser(user);
    } else {
      if (data.users.some((u) => u.email.toLowerCase() === email))
        return (document.getElementById("formMessage").textContent =
          "This email is already registered.");
      const user = {
        email,
        password,
        name: fd.get("name").trim(),
        role: fd.get("role"),
        joined: "2026-11-29",
      };
      data.users.push(user);
      saveData();
      setUser(user);
    }
  });
}
function renderMemberProfile() {
  const books = memberBooks();
  const overdue = books.filter((b) => dateDiff(b.due) > 0);
  const totalFine = overdue.reduce((sum, b) => sum + moneyFor(b), 0);
  const history = data.books.filter((b) => b.returned);
  app.innerHTML = `
    <section class="profile-page">
      <div class="profile-head">
        <div><div class="meta">Member Profile · ${currentUser.email} · Joined ${currentUser.joined}</div><h1>${escapeHtml(currentUser.name)}</h1></div>
        <button class="btn btn-primary" id="requestBooks">Request More Books</button>
      </div>
      <div class="stats">
        <div class="stat"><small>Active Borrowed Books</small><strong>${books.length}</strong></div>
        <div class="stat"><small>Overdue Items (as of 2026-11-29)</small><strong class="danger">${overdue.length}</strong></div>
        <div class="stat"><small>Outstanding Fines ($0.50/day)</small><strong class="danger">${money(totalFine)}</strong></div>
      </div>
      ${overdue.length ? `<section class="warning-box"><h2>Warnings & Account Standing</h2><div class="alert">Automatic Overdue Alert: You have ${overdue.length} overdue book(s) accruing $0.50/day.</div>${overdue.map((b) => `<div class="alert">Overdue Notice: "${escapeHtml(b.title)}" has passed its return date. Please return it to the front desk.</div>`).join("")}</section>` : ""}
      <section class="table-card">
        <div class="table-title"><h2>Currently Borrowed Books</h2><span>${books.length} active</span></div>
        ${
          books.length
            ? `<table><thead><tr><th>Book</th><th>Borrowed</th><th>Due Date</th><th>Status</th><th>Fine</th><th>Action</th></tr></thead><tbody>
          ${books
            .map((b) => {
              const late = dateDiff(b.due);
              return `<tr><td><span class="book-title">${escapeHtml(b.title)}</span><span class="book-author">${escapeHtml(b.author)}</span></td><td class="mono">${b.borrowed}</td><td class="mono">${b.due}</td><td class="${late > 0 ? "status-late" : "status-ok"}">${late > 0 ? `Overdue by ${late} day(s)` : `On time (${Math.abs(late)} days left)`}</td><td class="${late > 0 ? "money" : "mono"}">${money(moneyFor(b))}</td><td><button class="btn btn-outline btn-small" data-return="${b.id}">Return Book</button></td></tr>`;
            })
            .join("")}
        </tbody></table>`
            : `<div class="empty-state">You have no books borrowed right now.</div>`
        }
      </section>
      <section class="table-card">
        <div class="table-title"><h2>Borrowing History</h2><span>${history.length} returned</span></div>
        ${history.length ? `<table><thead><tr><th>Book</th><th>Borrowed</th><th>Due Date</th><th>Returned</th><th>Late Fine</th></tr></thead><tbody>${history.map((b) => `<tr><td><span class="book-title">${escapeHtml(b.title)}</span></td><td class="mono">${b.borrowed}</td><td class="mono">${b.due}</td><td class="mono">${b.returnedDate}</td><td class="mono">$0.00</td></tr>`).join("")}</tbody></table>` : `<div class="empty-state">No returned books yet.</div>`}
      </section>
    </section>`;
  app.querySelectorAll("[data-return]").forEach((btn) =>
    btn.addEventListener("click", () => {
      const book = data.books.find((b) => b.id === Number(btn.dataset.return));
      if (book && confirm(`Return "${book.title}"?`)) {
        book.returned = true;
        book.returnedDate = "2026-11-29";
        saveData();
        renderMemberProfile();
      }
    }),
  );
  document
    .getElementById("requestBooks")
    .addEventListener("click", () =>
      alert("Your book request has been sent to the librarian."),
    );
}
function renderLibrarianProfile() {
  app.innerHTML = `
    <section class="profile-page">
      <div class="librarian-card">
        <div><div class="meta">Librarian Profile · ${currentUser.email}</div><h1>${escapeHtml(currentUser.name)}</h1><p>2 overdue loans and ${data.pendingMembers} pending member registrations require attention.</p></div>
        <div class="librarian-actions"><button class="btn btn-primary" id="openDashboard">Open Librarian Dashboard</button><button class="btn btn-outline" id="signOutAlt">Sign Out</button></div>
      </div>
    </section>`;
  document
    .getElementById("openDashboard")
    .addEventListener("click", renderDashboard);
  document
    .getElementById("signOutAlt")
    .addEventListener("click", () => setUser(null));
}
function renderDashboard() {
  const overdue = activeBooks().filter((b) => dateDiff(b.due) > 0);
  app.innerHTML = `
    <section class="profile-page">
      <div class="profile-head"><div><div class="meta">LIBRARIAN WORKSPACE</div><h1>Library Dashboard</h1></div><button class="btn btn-outline" id="backProfile">Back to Profile</button></div>
      <div class="dashboard-grid">
        <div class="stat"><small>Total Active Loans</small><strong>${activeBooks().length}</strong></div>
        <div class="stat"><small>Overdue Loans</small><strong class="danger">${overdue.length}</strong></div>
        <div class="stat"><small>Pending Registrations</small><strong>${data.pendingMembers}</strong></div>
      </div>
      <section class="table-card"><div class="table-title"><h2>Overdue Loans</h2><span>${overdue.length} need attention</span></div>
        ${overdue.length ? `<table><thead><tr><th>Book</th><th>Borrowed</th><th>Due Date</th><th>Days Late</th><th>Fine</th></tr></thead><tbody>${overdue.map((b) => `<tr><td><span class="book-title">${escapeHtml(b.title)}</span><span class="book-author">${escapeHtml(b.author)}</span></td><td class="mono">${b.borrowed}</td><td class="mono">${b.due}</td><td class="status-late">${dateDiff(b.due)}</td><td class="money">${money(moneyFor(b))}</td></tr>`).join("")}</tbody></table>` : `<div class="empty-state">No overdue loans.</div>`}
      </section>
      <section class="table-card"><div class="table-title"><h2>Member Registrations</h2><span>${data.pendingMembers} pending</span></div><div class="empty-state">${data.pendingMembers ? "New member registration requests are waiting for review." : "No pending registrations."}<br/><br/><button class="btn btn-primary btn-small" id="approveMember" ${data.pendingMembers ? "" : "disabled"}>Approve Registration</button></div></section>
    </section>`;
  document
    .getElementById("backProfile")
    .addEventListener("click", renderLibrarianProfile);
  document.getElementById("approveMember").addEventListener("click", () => {
    data.pendingMembers = Math.max(0, data.pendingMembers - 1);
    saveData();
    renderDashboard();
  });
}
function escapeHtml(value) {
  return String(value).replace(
    /[&<>"']/g,
    (c) =>
      ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[
        c
      ],
  );
}

authButton.addEventListener("click", () =>
  currentUser ? setUser(null) : ((authMode = "login"), renderAuth()),
);
document.querySelectorAll("[data-page]").forEach((link) =>
  link.addEventListener("click", (e) => {
    e.preventDefault();
    const page = link.dataset.page;
    if (page === "profile") currentUser ? render() : renderAuth();
    else if (page === "dashboard" && currentUser?.role === "librarian")
      renderDashboard();
    else if (page === "home" || page === "books") {
      app.innerHTML = `<section class="auth-wrap"><div class="eyebrow">ATHENAEUM LIBRARY</div><h1>${page === "home" ? "Welcome to Athenaeum" : "Library Books"}</h1><p class="lead">${page === "home" ? "A calm place to discover your next great read." : "Browse our collection and sign in to request books."}</p><button class="btn btn-primary" id="goProfile">Go to Profile</button></section>`;
      document
        .getElementById("goProfile")
        .addEventListener("click", () =>
          currentUser ? render() : renderAuth(),
        );
    }
  }),
);
document.getElementById("resetData").addEventListener("click", () => {
  if (confirm("Reset all demo data to its original state?")) {
    data = structuredClone(initialData);
    saveData();
    setUser(null);
  }
});
render();
