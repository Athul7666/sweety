# Sweety

Sweety is a full-stack blood glucose tracker built with React, Node.js, Express, and PostgreSQL. It features secure authentication, daily glucose logging, interactive charts, and daily and monthly reports.
Each account has a private reading log with four daily slots.

![Daily dashboard](screenshots/dashboard.png)

[Reading form](screenshots/form.png) · [Previous month](screenshots/monthly.png) · [Mobile](screenshots/mobile.png)

## Local setup

Use Node.js 24, npm and a running PostgreSQL server with a role allowed to create databases and tables. From the project root run

```sh
npm ci
createdb sweety
cp .env.example .env
openssl rand -hex 32
```

Paste the generated string into JWT_SECRET in .env. Adjust DATABASE_URL for your PostgreSQL role and password if needed. Keep .env private.

```sh
npm run seed
npm run build
npm start
```

Open http://localhost:3000. Express serves the compiled React client and the API together. Rebuild and refresh after client edits. Restart the server after backend edits. Both startup and seeding apply schema.sql automatically.

Seeding is optional and intended only for local demos. Sign in with **maya@example.com** and **DemoOnly42!** or create an account. The seed creates 63 days of synthetic data and skips an existing demo email.

## Tests

Run `npm test` with the same environment and a development database. Supertest uses the Express app directly. Tests create temporary accounts and delete them afterward. They exercise authentication, validation, account isolation, concurrent submissions, the daily cap and leap-month reports.

## Notes

- The calendar uses UTC for today. Dates are inclusive. For October 15, month to date covers October 1–15 and previous month covers September 1–30.
- GET /readings accepts date (YYYY-MM-DD) and range (daily, mtd or monthly). The summary weights every reading equally. Monthly charts plot daily averages and connect available days. Missing readings never count as zero.
- Slot IDs 0–3 represent fasting, after breakfast, after lunch and after dinner. A unique database constraint prevents concurrent duplicates. On a full day the four-reading limit takes precedence.
- Passwords use bcrypt. Standalone sessions use a signed 12-hour HTTP-only cookie. Embedded previews keep a signed token in memory and require a fresh login after a page reload. Production mode requires HTTPS.
- With more time I would add patient-specific time zones, login rate limiting, session revocation and automated mobile browser tests. This demo needs a security and privacy review before use with real patient data.

## Session and input behavior

- In standalone mode, registration, login and GET /me return a sessionId alongside the display name. Send it in X-Sweety-Tab with the matching HTTP-only cookie for POST /readings, PUT or DELETE /readings/:id, and POST /logout. The dashboard also sends it on report requests. This prevents a form from silently switching accounts when another tab changes the cookie.
- Signing out hides the dashboard immediately. If the server is unreachable, the standalone app remembers the pending logout across reloads. Reconnect and select **Retry sign out** before leaving a shared device. Embedded sessions end by clearing their in-memory token.
- The form accepts decimal digits only, with surrounding whitespace allowed. Averages round half up to one decimal using integer arithmetic.
- Run npm test for the seven automated tests, including session replacement in both directions, decimal input and rounding ties.
