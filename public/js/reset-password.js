
const API_BASE = "http://localhost:5000";

const params = new URLSearchParams(location.search);
const token = params.get("token");

const form = document.getElementById("resetForm");
const msg = document.getElementById("msg");
const button = document.getElementById("submit");

function show(text, ok = false) {
  msg.textContent = text;
  msg.className = "msg show " + (ok ? "ok" : "err");
}

if (!token) {
  show("Reset link is missing or invalid. Request a new link.");
  button.disabled = true;
}

form.addEventListener("submit", async (e) => {
  e.preventDefault();

  if (!token) return;

  const password = document.getElementById("password").value;
  const confirmPassword = document.getElementById("confirm").value;

  if (password.length < 8) {
    return show("Password must be at least 8 characters.");
  }

  if (password.length > 72) {
    return show("Password must not exceed 72 characters.");
  }

  if (password !== confirmPassword) {
    return show("The passwords do not match.");
  }

  button.disabled = true;
  button.textContent = "Updating...";

  try {
    const response = await fetch(
      `${API_BASE}/api/auth/reset-password`,
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json"
        },
        body: JSON.stringify({
          token: token,
          password: password
        })
      }
    );

    const data = await response.json();

    if (!response.ok) {
      throw new Error(data.message || "Could not update password.");
    }

    show(data.message, true);
    form.reset();
    button.textContent = "Password updated";

  } catch (error) {
    show(error.message);
    button.disabled = false;
    button.textContent = "Update password";
  }
});
