const $ = (id) => document.getElementById(id);
let currentMode = "login";

function message(text, type = "err") {
  const box = $("authMessage");
  box.textContent = text;
  box.className = `message show ${type}`;
}
function clearMessage() {
  $("authMessage").className = "message";
  $("authMessage").textContent = "";
}
function showMode(mode) {
  currentMode = mode;
  clearMessage();
  $("loginForm").classList.toggle("hidden", mode !== "login");
  $("registerForm").classList.toggle("hidden", mode !== "register");
  $("forgotForm").classList.toggle("hidden", mode !== "forgot");
  $("loginTab").classList.toggle("active", mode === "login");
  $("registerTab").classList.toggle("active", mode === "register");
  $("loginTab").classList.toggle("hidden", mode === "forgot");
  $("registerTab").classList.toggle("hidden", mode === "forgot");
}
// async function api(url, options = {}) {
//   const response = await fetch(url, {
//     credentials: "same-origin",
//     headers: { "Content-Type": "application/json", ...(options.headers || {}) },
//     ...options
//   });
//   const data = await response.json().catch(() => ({}));
//   if (!response.ok) throw new Error(data.message || "Something went wrong.");
//   return data;
// }

const API_BASE = "http://localhost:5000";

async function api(url, options = {}) {
  const response = await fetch(`${API_BASE}${url}`, {
    ...options,
    credentials: "include",
    headers: {
      "Content-Type": "application/json",
      ...(options.headers || {})
    }
  });

  const data = await response.json().catch(() => ({}));

  if (!response.ok) {
    throw new Error(data.message || `Error: ${response.status}`);
  }

  return data;
}

// function busy(form, yes) {
//   const button = form.querySelector('button[type="submit"]');
//   if (!button) return;
//   if (yes) {
//     button.dataset.original = button.textContent;
//     button.disabled = true;
//     button.textContent = "Please wait...";
//   } else {
//     button.disabled = false;
//     button.textContent = button.dataset.original || "Submit";
//   }
// }
function busy(form, yes) {
  if (!form) {
    console.error("Form not found");
    return;
  }

  const button = form.querySelector('button[type="submit"]');
  if (!button) return;

  if (yes) {
    button.dataset.original = button.textContent;
    button.disabled = true;
    button.textContent = "Please wait...";
  } else {
    button.disabled = false;
    button.textContent = button.dataset.original || "Submit";
  }
}
async function loadSession() {
  try {
    const data = await api("/api/auth/me");
    $("authView").classList.add("hidden");
    $("dashboard").classList.remove("hidden");
    $("profileName").value = data.user.name;
    $("profileEmail").value = data.user.email;
  } catch {
    $("authView").classList.remove("hidden");
    $("dashboard").classList.add("hidden");
  }
}
$("loginTab").onclick = () => showMode("login");
$("registerTab").onclick = () => showMode("register");
$("toRegister").onclick = (e) => { e.preventDefault(); showMode("register"); };
$("toLogin").onclick = (e) => { e.preventDefault(); showMode("login"); };
$("forgotLink").onclick = (e) => { e.preventDefault(); $("forgotEmail").value = $("loginEmail").value; showMode("forgot"); };
$("backToLogin").onclick = (e) => { e.preventDefault(); showMode("login"); };

document.querySelectorAll("[data-toggle]").forEach(button => {
  button.addEventListener("click", () => {
    const input = $(button.dataset.toggle);
    input.type = input.type === "password" ? "text" : "password";
    button.textContent = input.type === "password" ? "Show" : "Hide";
  });
});

// $("loginForm").addEventListener("submit", async (e) => {
//   e.preventDefault(); clearMessage(); busy(e.currentTarget, true);
//   try {
//     await api("/api/auth/login", { method: "POST", body: JSON.stringify({
//       email: $("loginEmail").value.trim(), password: $("loginPassword").value
//     })});
//     await loadSession();
//   } catch (err) { message(err.message); }
//   finally { busy(e.currentTarget, false); }
// });
// $("registerForm").addEventListener("submit", async (e) => {
//   e.preventDefault(); clearMessage(); busy(e.currentTarget, true);
//   try {
//     await api("/api/auth/register", { method: "POST", body: JSON.stringify({
//       name: $("registerName").value.trim(), email: $("registerEmail").value.trim(),
//       password: $("registerPassword").value
//     })});
//     await loadSession();
//   } catch (err) { message(err.message); }
//   finally { busy(e.currentTarget, false); }
// });

$("loginForm").addEventListener("submit", async (e) => {
  e.preventDefault();

  const form = e.currentTarget;
  clearMessage();
  busy(form, true);

  try {
    await api("/api/auth/login", {
      method: "POST",
      body: JSON.stringify({
        email: $("loginEmail").value.trim(),
        password: $("loginPassword").value
      })
    });

    await loadSession();

  } catch (err) {
    message(err.message);
  } finally {
    busy(form, false);
  }
});

$("registerForm").addEventListener("submit", async (e) => {
  e.preventDefault();

  const form = e.currentTarget;
  clearMessage();
  busy(form, true);

  try {
    await api("/api/auth/register", {
      method: "POST",
      body: JSON.stringify({
        name: $("registerName").value.trim(),
        email: $("registerEmail").value.trim(),
        password: $("registerPassword").value
      })
    });

    await loadSession();

  } catch (err) {
    message(err.message);
  } finally {
    busy(form, false);
  }
});

// $("forgotForm").addEventListener("submit", async (e) => {
//   e.preventDefault(); clearMessage(); busy(e.currentTarget, true);
//   try {
//     const data = await api("/api/auth/forgot-password", { method: "POST", body: JSON.stringify({
//       email: $("forgotEmail").value.trim()
//     })});
//     message(data.message, "ok");
//   } catch (err) { message(err.message); }
//   finally { busy(e.currentTarget, false); }
// });
$("logoutButton").onclick = async () => {
  try { await api("/api/auth/logout", { method: "POST", body: "{}" }); }
  finally { await loadSession(); showMode("login"); }
};

$("forgotForm").addEventListener("submit", async (e) => {
  e.preventDefault();

  const form = e.currentTarget;
  clearMessage();
  busy(form, true);

  try {
    const data = await api("/api/auth/forgot-password", {
      method: "POST",
      body: JSON.stringify({
        email: $("forgotEmail").value.trim()
      })
    });

    message(data.message, "ok");

  } catch (err) {
    message(err.message);
  } finally {
    busy(form, false);
  }
});

loadSession();
