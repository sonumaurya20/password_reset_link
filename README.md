# Northstar — Secure Authentication Website

A responsive authentication starter project using **HTML, CSS, JavaScript, Node.js, Express, and Supabase PostgreSQL**. The existing frontend is preserved; the backend now uses PostgreSQL instead of MongoDB/Mongoose.

## Features

- Account registration
- Login and logout
- Persistent login using an HTTP-only cookie
- Authenticated account dashboard
- Forgot-password email flow
- Single-use, hashed reset token with 15-minute expiry
- Password hashing with bcrypt
- Parameterized PostgreSQL queries
- Rate limiting on authentication endpoints
- Security headers with Helmet
- Responsive desktop/mobile interface

## Requirements

- Node.js 18 or newer
- A Supabase project
- SMTP email account for password-reset emails

## Setup on Windows

1. Extract the ZIP and open the `secure-auth-website` folder in VS Code.
2. In the terminal, install dependencies:

   ```cmd
   npm install
   ```

3. In the Supabase dashboard, create a project at https://supabase.com/.
4. Open the project and choose **Connect** (or **Project Settings → Database**), then copy the PostgreSQL connection string for the **Session pooler**. Use the URI format shown by your own Supabase dashboard; do not guess the region or host.
5. Create `.env` from `.env.example`:

   ```powershell
   Copy-Item .env.example .env
   ```

6. Open `.env` and replace:
   - `DATABASE_URL`: paste the Supabase Session pooler URI. Replace its password placeholder with your database password.
   - `JWT_SECRET`: use a private random string of at least 32 characters.
   - `APP_URL=http://localhost:5000`
   - SMTP values: configure these to enable password-reset emails.

   If the database password contains reserved URL characters such as `@`, `#`, `/`, `:` or `%`, URL-encode those characters before placing it in the URI. Keep `.env` private and never send the complete connection string or password in chat.

7. Start the server:

   ```cmd
   npm start
   ```

8. The server tests the Supabase connection and creates the `users` table automatically on first start. Then open **http://localhost:5000**.

Expected terminal messages:

```text
Supabase PostgreSQL connected.
Users table is ready.
Website running at http://localhost:5000
```

## Password reset email setup

For Gmail, enable 2-Step Verification and create a Google App Password. Put that generated app password in `SMTP_PASS`; do not use your normal Gmail password. Fill in `SMTP_HOST`, `SMTP_PORT`, `SMTP_SECURE`, `SMTP_USER`, and `EMAIL_FROM` in `.env`.

Registration and login work without SMTP, but password-reset emails cannot be delivered until SMTP is configured.

## API routes

| Method | Route | Purpose |
|---|---|---|
| POST | `/api/auth/register` | Create account |
| POST | `/api/auth/login` | Sign in |
| POST | `/api/auth/logout` | Sign out |
| GET | `/api/auth/me` | Check current session |
| POST | `/api/auth/forgot-password` | Send reset email |
| POST | `/api/auth/reset-password` | Set new password |
| GET | `/health` | Server health check |

## Important security notes

- The project connects to Supabase PostgreSQL from the Express backend using `pg`. Do not put the database connection string, database password, or Supabase service-role key in frontend JavaScript.
- Use HTTPS and set `NODE_ENV=production` when deploying so authentication cookies use the Secure flag.
- Keep `.env` out of Git. The included `.gitignore` excludes it.
- This is a learning/starter implementation, not a security audit or production certification. Before production, review CSRF protection, email verification, MFA, logging, account recovery, and deployment settings.
- The demo uses same-origin frontend/API routes and `SameSite=Strict` HTTP-only cookies. Do not move the frontend to another origin without revisiting cookie and CSRF settings.

## Troubleshooting

- **`DATABASE_URL` missing:** make sure `.env` exists in the project root and the variable is named exactly `DATABASE_URL`.
- **Connection refused / DNS error:** copy the full Session pooler URI from your own Supabase dashboard; do not leave example placeholders such as `YOUR_PROJECT_REF` or `YOUR_PASSWORD`.
- **Password authentication failed:** verify the Supabase database password. This is the database password set for the project, not necessarily your Supabase account login password. URL-encode reserved characters in it.
- **Reset email not received:** verify SMTP host, port, secure setting, App Password, spam folder, and sender permissions.
- **Port in use:** change `PORT` in `.env`.


### Content Security Policy note

JavaScript and CSS are served as external files from `public/js/` and `public/css/`. No inline scripts are required, so Helmet's Content Security Policy can remain enabled. After replacing the project files, restart the server and hard-refresh the browser (Ctrl+Shift+R).
