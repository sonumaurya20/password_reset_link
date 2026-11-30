require("dotenv").config();

const path = require("path");
const crypto = require("crypto");
const express = require("express");
const bcrypt = require("bcryptjs");
const jwt = require("jsonwebtoken");
const cookieParser = require("cookie-parser");
const helmet = require("helmet");
const rateLimit = require("express-rate-limit");
const nodemailer = require("nodemailer");
const pool = require("./db");
const cors = require("cors");

const app = express();
const PORT = process.env.PORT || 5000;
const isProduction = process.env.NODE_ENV === "production";

if (!process.env.JWT_SECRET || process.env.JWT_SECRET.length < 32) {
  throw new Error("Set JWT_SECRET in .env to a random string of at least 32 characters.");
}
if (!process.env.DATABASE_URL) {
  throw new Error("Set DATABASE_URL in .env using your Supabase PostgreSQL connection string.");
}

app.use(cors({
  origin: "http://127.0.0.1:5500",
  credentials: true
}));

app.use(helmet());
app.use(express.json({ limit: "10kb" }));
app.use(express.urlencoded({ extended: false }));
app.use(cookieParser());
app.use(express.static(path.join(__dirname, "public")));

const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 20,
  standardHeaders: "draft-7",
  legacyHeaders: false,
  message: { message: "Too many attempts. Please try again in 15 minutes." }
});

// const cookieOptions = { httpOnly: true, secure: isProduction, sameSite: "strict", path: "/" };

const cookieOptions = {
  httpOnly: true,
  secure: false,
  sameSite: "lax",
  path: "/"
};

function setAuthCookie(res, user) {
  const token = jwt.sign(
    { sub: String(user.id) },
    process.env.JWT_SECRET,
    { expiresIn: "1d", issuer: "secure-auth-website" }
  );
  res.cookie("auth_token", token, { ...cookieOptions, maxAge: 24 * 60 * 60 * 1000 });
}

function clearAuthCookie(res) {
  res.clearCookie("auth_token", cookieOptions);
}

async function requireAuth(req, res, next) {
  try {
    const token = req.cookies.auth_token;
    if (!token) return res.status(401).json({ message: "Please log in to continue." });
    const payload = jwt.verify(token, process.env.JWT_SECRET, { issuer: "secure-auth-website" });
    const result = await pool.query(
      "SELECT id, name, email FROM users WHERE id = $1 LIMIT 1",
      [payload.sub]
    );
    if (!result.rows[0]) {
      clearAuthCookie(res);
      return res.status(401).json({ message: "Your session is no longer valid. Please log in again." });
    }
    req.user = result.rows[0];
    next();
  } catch (error) {
    clearAuthCookie(res);
    return res.status(401).json({ message: "Session expired. Please log in again." });
  }
}

function validEmail(email) {
  return typeof email === "string" && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) && email.length <= 254;
}

function makeMailer() {
  if (!process.env.SMTP_HOST || !process.env.SMTP_USER || !process.env.SMTP_PASS) return null;
  return nodemailer.createTransport({
    host: process.env.SMTP_HOST,
    port: Number(process.env.SMTP_PORT || 465),
    secure: String(process.env.SMTP_SECURE || "true") === "true",
    auth: { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS }
  });
}

// Register
app.post("/api/auth/register", authLimiter, async (req, res) => {
  try {
    const name = String(req.body.name || "").trim();
    const email = String(req.body.email || "").trim().toLowerCase();
    const password = req.body.password;
    if (name.length < 2 || name.length > 60) return res.status(400).json({ message: "Name must be between 2 and 60 characters." });
    if (!validEmail(email)) return res.status(400).json({ message: "Enter a valid email address." });
    if (typeof password !== "string" || password.length < 8 || password.length > 72) {
      return res.status(400).json({ message: "Password must be 8 to 72 characters long." });
    }

    const passwordHash = await bcrypt.hash(password, 12);
    const result = await pool.query(
      "INSERT INTO users (name, email, password_hash) VALUES ($1, $2, $3) RETURNING id, name, email",
      [name, email, passwordHash]
    );
    const user = result.rows[0];
    setAuthCookie(res, user);
    return res.status(201).json({ message: "Your account has been created successfully.", user });
  } catch (error) {
    if (error.code === "23505") return res.status(409).json({ message: "An account with this email already exists." });
    console.error("Registration error:", error.message);
    return res.status(500).json({ message: "Unable to create account right now." });
  }
});

// Login
app.post("/api/auth/login", authLimiter, async (req, res) => {
  try {
    const email = String(req.body.email || "").trim().toLowerCase();
    const password = req.body.password;
    if (!validEmail(email) || typeof password !== "string") return res.status(400).json({ message: "Enter a valid email and password." });

    const result = await pool.query(
      "SELECT id, name, email, password_hash FROM users WHERE email = $1 LIMIT 1",
      [email]
    );
    const user = result.rows[0];
    const passwordMatches = user && await bcrypt.compare(password, user.password_hash);
    if (!passwordMatches) return res.status(401).json({ message: "Incorrect email or password." });

    setAuthCookie(res, user);
    return res.json({ message: "You are now logged in.", user: { id: user.id, name: user.name, email: user.email } });
  } catch (error) {
    console.error("Login error:", error.message);
    return res.status(500).json({ message: "Unable to log in right now." });
  }
});

// Current user / session check
app.get("/api/auth/me", requireAuth, (req, res) => res.json({ user: req.user }));

// Logout
app.post("/api/auth/logout", (req, res) => {
  clearAuthCookie(res);
  res.json({ message: "You have been logged out." });
});

// Request password reset. Response is generic to avoid revealing registered accounts.
app.post("/api/auth/forgot-password", authLimiter, async (req, res) => {
  const genericMessage = "If an account exists for that email, a password reset link will be sent.";
  try {
    const email = String(req.body.email || "").trim().toLowerCase();
    if (!validEmail(email)) return res.status(400).json({ message: "Enter a valid email address." });
    const result = await pool.query("SELECT id, email FROM users WHERE email = $1 LIMIT 1", [email]);
    const user = result.rows[0];
    if (!user) return res.json({ message: genericMessage });

    const rawToken = crypto.randomBytes(32).toString("hex");
    const tokenHash = crypto.createHash("sha256").update(rawToken).digest("hex");
    const expiry = new Date(Date.now() + 15 * 60 * 1000);
    await pool.query(
      "UPDATE users SET reset_token_hash = $1, reset_token_expiry = $2 WHERE id = $3",
      [tokenHash, expiry, user.id]
    );

    const resetUrl = `${process.env.APP_URL || `http://localhost:${PORT}`}/reset-password.html?token=${rawToken}`;
    const mailer = makeMailer();
    // if (!mailer) {
    //   console.error("SMTP is not configured. Add SMTP settings to .env to send password reset emails.");
    //   return res.json({ message: genericMessage });
    // }

    if (!mailer) {
  console.error("SMTP is not configured.");
  return res.status(503).json({
    message: "Email service is not configured. Please check SMTP settings."
  });
}

    await mailer.sendMail({
      from: process.env.EMAIL_FROM || process.env.SMTP_USER,
      to: user.email,
      subject: "Reset your password",
      text: `We received a request to reset your password. This link expires in 15 minutes:\n\n${resetUrl}\n\nIf you did not request this, you can ignore this email.`,
      html: `<p>We received a request to reset your password.</p><p><a href="${resetUrl}">Reset your password</a></p><p>This link expires in 15 minutes. If you did not request this, ignore this email.</p>`
    });
    return res.json({ message: genericMessage });
  // } catch (error) {
  //   console.error("Forgot password error:", error.message);
  //   return res.json({ message: genericMessage });
  // }

  } catch (error) {
  console.error("Forgot password error:", error);

  return res.status(500).json({
    message: "Email could not be sent. Please check SMTP settings."
  });
}
});

// Set a new password using the emailed one-time token
app.post("/api/auth/reset-password", authLimiter, async (req, res) => {
  try {
    const token = req.body.token;
    const password = req.body.password;
    if (typeof token !== "string" || !/^[a-f0-9]{64}$/i.test(token)) return res.status(400).json({ message: "This reset link is invalid or expired." });
    if (typeof password !== "string" || password.length < 8 || password.length > 72) return res.status(400).json({ message: "Password must be 8 to 72 characters long." });

    const tokenHash = crypto.createHash("sha256").update(token).digest("hex");
    const result = await pool.query(
      "SELECT id FROM users WHERE reset_token_hash = $1 AND reset_token_expiry > NOW() LIMIT 1",
      [tokenHash]
    );
    const user = result.rows[0];
    if (!user) return res.status(400).json({ message: "This reset link is invalid or expired. Request a new one." });

    const passwordHash = await bcrypt.hash(password, 12);
    await pool.query(
      "UPDATE users SET password_hash = $1, reset_token_hash = NULL, reset_token_expiry = NULL WHERE id = $2",
      [passwordHash, user.id]
    );
    clearAuthCookie(res);
    return res.json({ message: "Password updated successfully. Please log in with your new password." });
  } catch (error) {
    console.error("Reset password error:", error.message);
    return res.status(500).json({ message: "Unable to reset password right now." });
  }
});

app.get("/health", (req, res) => res.json({ status: "ok" }));
app.get("*", (req, res) => res.sendFile(path.join(__dirname, "public", "index.html")));

async function start() {
  try {
    await pool.query("SELECT 1");
    console.log("Supabase PostgreSQL connected.");
    await pool.query(`
      CREATE TABLE IF NOT EXISTS users (
        id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
        name VARCHAR(60) NOT NULL,
        email VARCHAR(254) UNIQUE NOT NULL,
        password_hash TEXT NOT NULL,
        reset_token_hash TEXT,
        reset_token_expiry TIMESTAMPTZ,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      )
    `);
    console.log("Users table is ready.");
    app.listen(PORT, () => console.log(`Website running at http://localhost:${PORT}`));
  } catch (error) {
    console.error("Supabase connection/setup failed:", error.message);
    process.exit(1);
  }
}

start();
