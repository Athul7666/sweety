import { average } from "./glucose.js";
import express from "express";
import bcrypt from "bcrypt";
import jwt from "jsonwebtoken";
import cookies from "cookie-parser";
import { db } from "./db.js";

const secret = process.env.JWT_SECRET;
if (!secret || secret.length < 32)
  throw Error("Set JWT_SECRET to at least 32 random characters");
export const app = express();
app.use(express.json(), cookies(), express.static("dist"));
const fail = (res, error, status = 400) => res.status(status).json({ error });
const cookie = {
  httpOnly: true,
  sameSite: "strict",
  secure: process.env.NODE_ENV === "production",
};
app.post(["/register", "/login"], async (req, res) => {
  const { name, email, password } = req.body || {};
  if (typeof email !== "string" || !/^\S+@\S+\.\S+$/.test(email.trim()))
    return fail(res, "Enter a valid email.");
  if (
    typeof password !== "string" ||
    password.length < 8 ||
    Buffer.byteLength(password) > 72
  )
    return fail(
      res,
      "Use at least 8 characters and at most 72 bytes for your password.",
    );
  const address = email.trim().toLowerCase();
  let user;
  if (req.path === "/register") {
    if (typeof name !== "string" || !name.trim())
      return fail(res, "Enter your name.");
    user = (
      await db.query(
        "INSERT INTO users(name,email,password_hash) VALUES($1,$2,$3) ON CONFLICT DO NOTHING RETURNING id,name",
        [name.trim(), address, await bcrypt.hash(password, 12)],
      )
    ).rows[0];
    if (!user) return fail(res, "Email already registered.", 409);
  } else {
    user = (await db.query("SELECT * FROM users WHERE email=$1", [address]))
      .rows[0];
    if (!user || !(await bcrypt.compare(password, user.password_hash)))
      return fail(res, "Incorrect email or password.", 401);
  }
  const sessionId = crypto.randomUUID();
  const token = jwt.sign({ id: user.id, sessionId }, secret, {
    expiresIn: "12h",
  });
  res.set("Cache-Control", "no-store");
  if (req.get("X-Sweety-Embedded") === "1") {
    return res.json({ name: user.name, token });
  }
  res.cookie("session", token, cookie).json({ name: user.name, sessionId });
});
app.use(async (req, res, next) => {
  res.set("Cache-Control", "no-store");
  try {
    const token =
      req.get("X-Sweety-Embedded") === "1"
        ? req.get("X-Sweety-Session")
        : req.cookies.session;
    const session = jwt.verify(token, secret);
    req.owner = session.id;
    req.sessionId = session.sessionId;
    // A shared cookie can change while another tab has a form open.
    const expected = req.get("X-Sweety-Tab");
    if (
      req.get("X-Sweety-Embedded") !== "1" &&
      (!session.sessionId ||
        ((req.method !== "GET" || expected) && expected !== session.sessionId))
    ) {
      return fail(res, "Your session changed. Please sign in again.", 401);
    }
  } catch {
    return fail(res, "Please sign in.", 401);
  }
  next();
});
app.post("/logout", (req, res) =>
  req.get("X-Sweety-Embedded") === "1"
    ? res.sendStatus(204)
    : res.clearCookie("session", cookie).sendStatus(204),
);
app.get("/me", async (req, res) => {
  const user = (
    await db.query("SELECT name FROM users WHERE id=$1", [req.owner])
  ).rows[0];
  return user
    ? res.json({ ...user, sessionId: req.sessionId })
    : fail(res, "Please sign in.", 401);
});
function dateError(date) {
  if (
    typeof date !== "string" ||
    !/^\d{4}-\d\d-\d\d$/.test(date) ||
    date < "0001-01-01" ||
    isNaN(Date.parse(date)) ||
    new Date(date).toISOString().slice(0, 10) !== date
  )
    return "Choose a valid date.";
  if (date > new Date().toISOString().slice(0, 10))
    return "Date cannot be in the future.";
}
app.get("/readings", async (req, res) => {
  const { date, range = "daily" } = req.query;
  if (dateError(date)) return fail(res, dateError(date));
  const first = date.slice(0, 8) + "01";
  const end = new Date(first);
  end.setUTCDate(0);
  const previous = end.toISOString().slice(0, 10);
  const bounds = new Map([
    ["daily", [date, date]],
    ["mtd", [first, date]],
    ["monthly", [previous.slice(0, 8) + "01", previous]],
  ]).get(range);
  if (!bounds) return fail(res, "Invalid report range.");
  const { rows } = await db.query(
    "SELECT id,day::text AS date,slot,value FROM readings WHERE owner=$1 AND day BETWEEN $2 AND $3 ORDER BY day,slot",
    [req.owner, ...bounds],
  );
  const values = rows.map((r) => r.value);
  res.json({
    rows,
    bounds,
    count: rows.length,
    highest: values.length ? Math.max(...values) : null,
    lowest: values.length ? Math.min(...values) : null,
    average: average(values),
  });
});
async function save(req, res) {
  const { date, value, slot } = req.body || {};
  if (value == null || value === "")
    return fail(res, "Please enter a glucose value.");
  if (!Number.isInteger(value) || value < 40 || value > 600)
    return fail(res, "Enter a whole number between 40 and 600 mg/dl.");
  if (dateError(date)) return fail(res, dateError(date));
  if (!Number.isInteger(slot) || slot < 0 || slot > 3)
    return fail(res, "Choose a valid time slot.");
  const args = [req.owner, date, slot, value];
  const edit = req.method === "PUT";
  if (edit) args.push(req.params.id);
  try {
    const result = await db.query(
      (edit
        ? "UPDATE readings SET day=$2,slot=$3,value=$4 WHERE owner=$1 AND id=$5"
        : "INSERT INTO readings(owner,day,slot,value) VALUES($1,$2,$3,$4)") +
        " RETURNING id",
      args,
    );
    return result.rowCount
      ? res.status(edit ? 200 : 201).json(result.rows[0])
      : fail(res, "Reading not found.", 404);
  } catch (e) {
    if (e.code !== "23505") throw e;
    const result = await db.query(
      "SELECT id FROM readings WHERE owner=$1 AND day=$2 AND id<>$3",
      [req.owner, date, req.params.id || 0],
    );
    return fail(
      res,
      result.rowCount === 4
        ? "You can add only 4 readings per day."
        : "This time slot already has a reading for that date.",
      409,
    );
  }
}
app.post("/readings", save);
app.put("/readings/:id", save);
app.delete("/readings/:id", async (req, res) => {
  const result = await db.query(
    "DELETE FROM readings WHERE owner=$1 AND id=$2",
    [req.owner, req.params.id],
  );
  return result.rowCount
    ? res.sendStatus(204)
    : fail(res, "Reading not found.", 404);
});
app.use((err, req, res, next) => {
  if (err.code === "22P02" || err.status === 400)
    return fail(res, "Invalid request.");
  console.error(err.code);
  fail(res, "Could not complete request.", 500);
});
