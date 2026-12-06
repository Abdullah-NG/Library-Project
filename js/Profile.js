const USERS_KEY = "libraryUsers";
const SESSION_KEY = "libraryCurrentUser";
const VERSION_KEY = "libraryProfileVersion";
const DATA_VERSION = "2";

const LOAN_DAYS = 14;
const DAILY_FINE = 0.5;

const $ = (id) => document.getElementById(id);

function el(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

function toISODate(date) {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

function getDateOffset(days) {
  const date = new Date();
  date.setDate(date.getDate() + days);
  return toISODate(date);
}

function addDays(isoDate, days) {
  const date = new Date(isoDate + "T00:00:00");
  date.setDate(date.getDate() + days);
  return toISODate(date);
}

function daysBetween(fromISO, toISO) {
  const from = new Date(fromISO + "T00:00:00");
  const to = new Date(toISO + "T00:00:00");
  return Math.round((to - from) / (1000 * 60 * 60 * 24));
}

function getDaysLate(dueDate) {
  return Math.max(0, daysBetween(dueDate, getDateOffset(0)));
}

function getDaysLeft(dueDate) {
  return Math.max(0, daysBetween(getDateOffset(0), dueDate));
}

function calculateFine(borrowedBooks) {
  return borrowedBooks.reduce(
    (total, book) => total + getDaysLate(book.dueDate) * DAILY_FINE,
    0,
  );
}

function formatMoney(amount) {
  return "$" + amount.toFixed(2);
}

// =====================================
// 2. DEMO DATA & STORAGE
// =====================================

function createDemoUsers() {
  return [
    {
      id: "member-demo",
      name: "Clara Bennett",
      email: "clara@member.lib",
      password: "1234",
      role: "member",
      status: "active",
      joinedAt: "2026-08-31",
      borrowedBooks: [
        {
          id: "book-1",
          title: "The Silent Archivist",
          author: "Eleanor Finch",
          borrowedAt: getDateOffset(-21),
          dueDate: getDateOffset(-7),
        },
        {
          id: "book-2",
          title: "Botanical Atlas",
          author: "Arthur Green",
          borrowedAt: getDateOffset(-4),
          dueDate: getDateOffset(10),
        },
      ],
      history: [
        {
          title: "The Great Gatsby",
          author: "F. Scott Fitzgerald",
          borrowedAt: getDateOffset(-40),
          dueDate: getDateOffset(-26),
          returnedAt: getDateOffset(-28),
          lateFine: 0,
        },
      ],
    },
    {
      id: "librarian-demo",
      name: "Eleanor Vance",
      email: "eleanor@librarian.lib",
      password: "1234",
      role: "librarian",
      status: "active",
      joinedAt: "2026-01-15",
      borrowedBooks: [],
      history: [],
    },
    {
      id: "member-omar",
      name: "Omar Hassan",
      email: "omar@member.lib",
      password: "1234",
      role: "member",
      status: "active",
      joinedAt: "2026-09-12",
      borrowedBooks: [
        {
          id: "book-3",
          title: "The Cartographer's Daughter",
          author: "Maya Lindqvist",
          borrowedAt: getDateOffset(-30),
          dueDate: getDateOffset(-16),
        },
      ],
      history: [],
    },
    {
      id: "member-noah",
      name: "Noah Carter",
      email: "noah@member.lib",
      password: "1234",
      role: "member",
      status: "pending",
      joinedAt: getDateOffset(-1),
      borrowedBooks: [],
      history: [],
    },
  ];
}

function normalizeUser(user) {
  user.status = user.status || "active";
  user.joinedAt = user.joinedAt || getDateOffset(0);

  user.borrowedBooks = (user.borrowedBooks || []).map((book) => {
    const dueDate = book.dueDate || getDateOffset(0);
    return {
      ...book,
      dueDate,
      borrowedAt: book.borrowedAt || addDays(dueDate, -LOAN_DAYS),
    };
  });

  user.history = (user.history || []).map((item) => ({
    ...item,
    borrowedAt: item.borrowedAt || "—",
    dueDate: item.dueDate || "—",
    returnedAt: item.returnedAt || "—",
    lateFine: Number(item.lateFine) || 0,
  }));

  return user;
}

function getUsers() {
  return JSON.parse(localStorage.getItem(USERS_KEY)) || [];
}

function saveUsers(users) {
  localStorage.setItem(USERS_KEY, JSON.stringify(users));
}

function initializeData() {
  let users = getUsers();
  const demoUsers = createDemoUsers();
  const demoEmails = demoUsers.map((user) => user.email);
  const needsRefresh = localStorage.getItem(VERSION_KEY) !== DATA_VERSION;

  if (needsRefresh) {
    users = users.filter(
      (user) => !demoEmails.includes(user.email.toLowerCase()),
    );
    users.push(...demoUsers);
  } else {
    demoUsers.forEach((demoUser) => {
      const exists = users.some(
        (user) => user.email.toLowerCase() === demoUser.email,
      );
      if (!exists) users.push(demoUser);
    });
  }

  saveUsers(users.map(normalizeUser));
  localStorage.setItem(VERSION_KEY, DATA_VERSION);
}

function getCurrentUser() {
  const userId = sessionStorage.getItem(SESSION_KEY);
  if (!userId) return null;
  return getUsers().find((user) => user.id === userId) || null;
}

function saveCurrentUser(userId) {
  sessionStorage.setItem(SESSION_KEY, userId);
}

function showLogin() {
  $("loginForm").classList.remove("hidden");
  $("registerForm").classList.add("hidden");

  $("loginTab").classList.add("active");
  $("registerTab").classList.remove("active");

  clearMessage();
}

function showRegister() {
  $("registerForm").classList.remove("hidden");
  $("loginForm").classList.add("hidden");

  $("registerTab").classList.add("active");
  $("loginTab").classList.remove("active");

  clearMessage();
}

function showMessage(message, type) {
  const messageElement = $("authMessage");
  messageElement.textContent = message;
  messageElement.className = "message " + type;
}

function clearMessage() {
  $("authMessage").textContent = "";
  $("authMessage").className = "message";
}

function fillDemoAccount(email) {
  showLogin();
  $("loginEmail").value = email;
  $("loginPassword").value = "1234";
  $("loginPassword").focus();
}

// =====================================
// 4. LOGIN
// =====================================

function handleLogin(event) {
  event.preventDefault();

  const email = $("loginEmail").value.trim().toLowerCase();
  const password = $("loginPassword").value;

  const user = getUsers().find(
    (item) => item.email.toLowerCase() === email && item.password === password,
  );

  if (!user) {
    showMessage("Invalid email or password.", "error");
    return;
  }

  saveCurrentUser(user.id);
  $("loginForm").reset();
  openProfile();
}

function handleRegister(event) {
  event.preventDefault();

  const name = $("registerName").value.trim();
  const email = $("registerEmail").value.trim().toLowerCase();
  const password = $("registerPassword").value;
  const role = $("registerRole").value;

  if (name.length < 2) {
    showMessage("Please enter a valid full name.", "error");
    return;
  }

  if (password.length < 4) {
    showMessage("Password must contain at least 4 characters.", "error");
    return;
  }

  const users = getUsers();

  if (users.some((user) => user.email.toLowerCase() === email)) {
    showMessage("This email is already registered.", "error");
    return;
  }

  const newUser = {
    id: "user-" + Date.now(),
    name,
    email,
    password,
    role,
    status: role === "member" ? "pending" : "active",
    joinedAt: getDateOffset(0),
    borrowedBooks: [],
    history: [],
  };

  users.push(newUser);
  saveUsers(users);

  saveCurrentUser(newUser.id);
  $("registerForm").reset();
  openProfile();
}

function updateHeader(user) {
  const button = $("headerAuthBtn");

  if (user) {
    button.textContent = "Sign Out";
    button.className = "btn btn-dark header-btn";
  } else {
    button.textContent = "Sign In";
    button.className = "btn btn-primary header-btn";
  }

  $("dashboardLink").classList.toggle(
    "hidden",
    !user || user.role !== "librarian",
  );
}

function openProfile() {
  const user = getCurrentUser();

  if (!user) {
    showAuth();
    return;
  }

  $("authSection").classList.add("hidden");
  $("profileSection").classList.remove("hidden");

  updateHeader(user);
  renderProfile(user);
}

function showAuth() {
  $("profileSection").classList.add("hidden");
  $("authSection").classList.remove("hidden");

  updateHeader(null);
  showLogin();
}

function renderProfile(user) {
  if (user.role === "librarian") {
    $("memberView").classList.add("hidden");
    $("librarianView").classList.remove("hidden");
    renderLibrarianView(user);
  } else {
    $("librarianView").classList.add("hidden");
    $("memberView").classList.remove("hidden");
    renderMemberView(user);
  }
}

function renderMemberView(user) {
  const borrowedBooks = user.borrowedBooks || [];
  const history = user.history || [];

  const overdueBooks = borrowedBooks.filter(
    (book) => getDaysLate(book.dueDate) > 0,
  );
  const fine = calculateFine(borrowedBooks);

  $("memberMeta").textContent =
    `Member Profile · ${user.email} · Joined ${user.joinedAt}`;
  $("memberName").textContent = user.name;

  $("borrowedCount").textContent = borrowedBooks.length;

  $("overdueLabel").textContent = `Overdue Items (as of ${getDateOffset(0)})`;
  $("overdueCount").textContent = overdueBooks.length;
  $("overdueCount").classList.toggle("danger", overdueBooks.length > 0);

  $("fineLabel").textContent =
    `Outstanding Fines (${formatMoney(DAILY_FINE)}/day)`;
  $("fineAmount").textContent = formatMoney(fine);
  $("fineAmount").classList.toggle("danger", fine > 0);

  renderWarnings(overdueBooks);
  renderBorrowedTable(borrowedBooks);
  renderHistoryTable(history);
}

function renderWarnings(overdueBooks) {
  const card = $("warningsCard");

  card.innerHTML = "";
  card.className = "warnings-card" + (overdueBooks.length ? "" : " ok");

  card.append(el("h2", "", "Warnings & Account Standing"));

  if (overdueBooks.length === 0) {
    card.append(
      el(
        "div",
        "alert ok",
        "Your account is in good standing. You have no overdue books.",
      ),
    );
    return;
  }

  card.append(
    el(
      "div",
      "alert",
      `Automatic Overdue Alert: You have ${overdueBooks.length} overdue book(s) accruing ${formatMoney(DAILY_FINE)}/day.`,
    ),
  );

  overdueBooks.forEach((book) => {
    card.append(
      el(
        "div",
        "alert",
        `Overdue Notice: "${book.title}" has passed its return date. Please return it to the front desk.`,
      ),
    );
  });
}

function buildTable(headers) {
  const table = el("table", "data-table");
  const thead = el("thead");
  const row = el("tr");

  headers.forEach(([label, className]) => {
    row.append(el("th", className || "", label));
  });

  thead.append(row);
  table.append(thead);

  const tbody = el("tbody");
  table.append(tbody);

  return { table, tbody };
}

function renderBorrowedTable(books) {
  const container = $("borrowedTable");

  container.innerHTML = "";
  $("borrowedCountLabel").textContent = `${books.length} active`;

  if (books.length === 0) {
    container.append(
      el("p", "empty-state", "You have no borrowed books currently."),
    );
    return;
  }

  const { table, tbody } = buildTable([
    ["Book"],
    ["Borrowed"],
    ["Due Date"],
    ["Status"],
    ["Fine", "num"],
    ["Action", "num"],
  ]);

  books.forEach((book) => {
    const daysLate = getDaysLate(book.dueDate);
    const daysLeft = getDaysLeft(book.dueDate);
    const isOverdue = daysLate > 0;

    const row = el("tr");

    row.append(el("td", "book-title", book.title));
    row.append(el("td", "mono muted", book.borrowedAt));
    row.append(el("td", "mono", book.dueDate));

    let statusText = `On time (${daysLeft} days left)`;
    if (isOverdue) statusText = `Overdue by ${daysLate} day(s)`;
    else if (daysLeft === 0) statusText = "Due today";

    row.append(
      el("td", "status " + (isOverdue ? "overdue" : "ok"), statusText),
    );

    row.append(
      el(
        "td",
        "num mono fine" + (isOverdue ? " danger" : ""),
        formatMoney(daysLate * DAILY_FINE),
      ),
    );

    const actionCell = el("td", "num");
    const returnButton = el("button", "btn btn-outline btn-sm", "Return Book");
    returnButton.type = "button";
    returnButton.addEventListener("click", () => returnBook(book.id));
    actionCell.append(returnButton);
    row.append(actionCell);

    tbody.append(row);
  });

  container.append(table);
}

function renderHistoryTable(history) {
  const container = $("historyTable");

  container.innerHTML = "";
  $("historyCountLabel").textContent = `${history.length} returned`;

  if (history.length === 0) {
    container.append(
      el("p", "empty-state", "Your borrowing history will appear here."),
    );
    return;
  }

  const { table, tbody } = buildTable([
    ["Book"],
    ["Borrowed"],
    ["Due Date"],
    ["Returned"],
    ["Late Fine", "num"],
  ]);

  history.forEach((item) => {
    const row = el("tr");

    row.append(el("td", "book-title", item.title));
    row.append(el("td", "mono muted", item.borrowedAt));
    row.append(el("td", "mono muted", item.dueDate));
    row.append(el("td", "mono", item.returnedAt));
    row.append(
      el(
        "td",
        "num mono fine" + (item.lateFine > 0 ? " danger" : ""),
        formatMoney(item.lateFine),
      ),
    );

    tbody.append(row);
  });

  container.append(table);
}

function returnBook(bookId) {
  const users = getUsers();
  const currentUser = getCurrentUser();

  if (!currentUser) return;

  const userIndex = users.findIndex((user) => user.id === currentUser.id);
  if (userIndex === -1) return;

  const user = users[userIndex];
  const bookIndex = user.borrowedBooks.findIndex((book) => book.id === bookId);
  if (bookIndex === -1) return;

  const book = user.borrowedBooks[bookIndex];
  user.borrowedBooks.splice(bookIndex, 1);

  user.history.unshift({
    title: book.title,
    author: book.author,
    borrowedAt: book.borrowedAt,
    dueDate: book.dueDate,
    returnedAt: getDateOffset(0),
    lateFine: getDaysLate(book.dueDate) * DAILY_FINE,
  });

  users[userIndex] = user;
  saveUsers(users);

  renderProfile(user);
}

function renderLibrarianView(user) {
  const members = getUsers().filter((item) => item.role === "member");

  let overdueLoans = 0;
  members.forEach((member) => {
    (member.borrowedBooks || []).forEach((book) => {
      if (getDaysLate(book.dueDate) > 0) overdueLoans++;
    });
  });

  const pendingMembers = members.filter(
    (member) => member.status === "pending",
  ).length;

  $("librarianMeta").textContent = `Librarian Profile · ${user.email}`;
  $("librarianName").textContent = user.name;
  $("librarianSummary").textContent = buildLibrarianSummary(
    overdueLoans,
    pendingMembers,
  );
}

function buildLibrarianSummary(overdueLoans, pendingMembers) {
  const parts = [];

  if (overdueLoans > 0) {
    parts.push(`${overdueLoans} overdue loan${overdueLoans === 1 ? "" : "s"}`);
  }

  if (pendingMembers > 0) {
    parts.push(
      `${pendingMembers} pending member registration${pendingMembers === 1 ? "" : "s"}`,
    );
  }

  if (parts.length === 0) {
    return "Everything is in order. No overdue loans or pending registrations.";
  }

  const isSingle =
    parts.length === 1 && (overdueLoans === 1 || pendingMembers === 1);

  return `${parts.join(" and ")} ${isSingle ? "requires" : "require"} attention.`;
}

function logout() {
  sessionStorage.removeItem(SESSION_KEY);
  showAuth();
}

$("loginTab").addEventListener("click", showLogin);
$("registerTab").addEventListener("click", showRegister);

$("loginForm").addEventListener("submit", handleLogin);
$("registerForm").addEventListener("submit", handleRegister);

$("logoutBtn").addEventListener("click", logout);

$("headerAuthBtn").addEventListener("click", () => {
  if (getCurrentUser()) {
    logout();
  } else {
    showLogin();
    $("loginEmail").focus();
  }
});

document.querySelectorAll(".demo-account").forEach((button) => {
  button.addEventListener("click", () => fillDemoAccount(button.dataset.email));
});

function processBookAction() {
  const params = new URLSearchParams(window.location.search);

  const action = params.get("action");
  const isbn = params.get("isbn");

  if (action !== "borrow" || !isbn) return;

  const user = getCurrentUser();

  if (!user) return;

  if (user.role !== "member") {
    alert("Only members can borrow books.");
    window.history.replaceState({}, "", "Profile.html");
    return;
  }

  if (user.status !== "active") {
    alert("Your membership is not active yet.");
    window.history.replaceState({}, "", "Profile.html");
    return;
  }

  const book = BOOKS.find((item) => item.isbn === isbn);

  if (!book) {
    alert("Book not found.");
    window.history.replaceState({}, "", "Profile.html");
    return;
  }

  const users = getUsers();

  const userIndex = users.findIndex((item) => item.id === user.id);

  if (userIndex === -1) return;

  const borrowedCount = users.reduce((total, item) => {
    return (
      total +
      (item.borrowedBooks || []).filter((borrowed) => borrowed.isbn === isbn)
        .length
    );
  }, 0);

  const availableCount = book.copies.filter(
    (copy) => copy.status === "Available",
  ).length;

  if (borrowedCount >= availableCount) {
    alert("No copies are available right now.");
    window.history.replaceState({}, "", "Profile.html");
    return;
  }

  const alreadyBorrowed = users[userIndex].borrowedBooks.some(
    (borrowed) => borrowed.isbn === isbn,
  );

  if (alreadyBorrowed) {
    alert("You already borrowed this book.");
    window.history.replaceState({}, "", "Profile.html");
    return;
  }

  const today = getDateOffset(0);

  const borrowedBook = {
    id: "loan-" + Date.now(),
    isbn: book.isbn,
    title: book.title,
    author: book.author,
    borrowedAt: today,
    dueDate: addDays(today, LOAN_DAYS),
  };

  users[userIndex].borrowedBooks.push(borrowedBook);

  saveUsers(users);

  window.history.replaceState({}, "", "Profile.html");

  openProfile();

  alert("Book borrowed successfully!");
}

initializeData();

if (getCurrentUser()) {
  openProfile();
} else {
  showAuth();
}

processBookAction();
