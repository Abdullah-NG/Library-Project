const USERS_KEY = "libraryUsers";
const SESSION_KEY = "libraryCurrentUser";

function getLoggedInUser() {
  const userId = sessionStorage.getItem(SESSION_KEY);
  if (!userId) return null;

  const users = JSON.parse(localStorage.getItem(USERS_KEY) || "[]");
  return users.find((user) => user.id === userId) || null;
}

function updateAuthLink() {
  const authLink = document.getElementById("siteAuthLink");
  if (!authLink) return;

  const user = getLoggedInUser();

  authLink.textContent = user ? "Sign Out" : "Log in";
  authLink.href = user ? "#" : "Profile.html";
}

document.addEventListener("DOMContentLoaded", () => {
  updateAuthLink();

  const authLink = document.getElementById("siteAuthLink");
  if (!authLink) return;

  authLink.addEventListener("click", (event) => {
    if (getLoggedInUser()) {
      event.preventDefault();
      sessionStorage.removeItem(SESSION_KEY);
      updateAuthLink();
    }
  });
});
