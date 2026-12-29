import { test, after, before } from "node:test";
import assert from "node:assert/strict";
import request from "supertest";
import { app } from "./app.js";
import { db, migrate } from "./db.js";
const a = request.agent(app),
  b = request.agent(app);
const emails = [
  crypto.randomUUID() + "@example.org",
  crypto.randomUUID() + "@example.org",
];
const date = "2024-02-29",
  reading = { date, slot: 0, value: 40 };
before(async () => {
  await migrate();
  for (const [i, agent] of [a, b].entries()) {
    const account = { name: "Test", email: emails[i], password: "test12345" };
    const signup = await agent.post("/register").send(account).expect(200);
    agent.set("X-Sweety-Tab", signup.body.sessionId);
    await agent.post("/logout").expect(204);
    await agent.get("/me").expect(401);
    const login = await agent.post("/login").send(account).expect(200);
    agent.set("X-Sweety-Tab", login.body.sessionId);
  }
});
after(async () => {
  await db.query("DELETE FROM users WHERE email=ANY($1)", [emails]);
  await db.end();
});
test("reject missing, fractional, out of bounds and invalid dates or slots", async () => {
  for (const patch of [
    { value: null },
    { value: 39 },
    { value: 601 },
    { value: 41.5 },
    { slot: 4 },
    { date: "2023-02-29" },
    { date: "9999-01-01" },
  ])
    await a
      .post("/readings")
      .send({ ...reading, ...patch })
      .expect(400);
});
test("owners cannot see or mutate each other’s readings", async () => {
  const {
    body: { id },
  } = await a.post("/readings").send(reading).expect(201);
  const url = "/readings/" + id;
  await b.put(url).send(reading).expect(404);
  await b.delete(url).expect(404);
  assert.equal((await b.get("/readings").query({ date })).body.count, 0);
  await a
    .put(url)
    .send({ ...reading, value: 600 })
    .expect(200);
  await a.delete(url).expect(204);
});
test("concurrent duplicates, four-slot cap and leap month stats", async () => {
  const pair = await Promise.all(
    [1, 2].map(() => a.post("/readings").send(reading)),
  );
  assert.deepEqual(pair.map((r) => r.status).sort(), [201, 409]);
  for (const slot of [1, 2, 3])
    await a
      .post("/readings")
      .send({ ...reading, slot, value: 100 + slot })
      .expect(201);
  await a
    .post("/readings")
    .send(reading)
    .expect(409, /only 4/);
  const { body } = await a
    .get("/readings")
    .query({ date: "2024-03-15", range: "monthly" })
    .expect(200);
  assert.deepEqual(body.bounds, ["2024-02-01", date]);
  assert.deepEqual(
    [body.count, body.lowest, body.highest, body.average],
    [4, 40, 103, "86.5"],
  );
  assert.equal(
    (await a.get("/readings").query({ date: "2024-02-28", range: "mtd" })).body
      .count,
    0,
  );
});

test("embedded previews can load readings without third-party cookies", async () => {
  const embedded = { "X-Sweety-Embedded": "1" };
  const login = await request(app)
    .post("/login")
    .set(embedded)
    .send({ email: emails[0], password: "test12345" })
    .expect(200);
  assert.equal(login.headers["set-cookie"], undefined);
  await request(app)
    .get("/readings")
    .query({ date })
    .set(embedded)
    .set("X-Sweety-Session", login.body.token)
    .expect(200);
  await a.get("/me").set(embedded).expect(401);
});

test("a stale tab cannot read, write or log out the replacement account", async () => {
  const browser = request.agent(app);
  const login = async (email) =>
    (
      await browser
        .post("/login")
        .send({ email, password: "test12345" })
        .expect(200)
    ).body.sessionId;
  let old = await login(emails[0]);
  for (const email of [emails[1], emails[0]]) {
    const current = await login(email);
    const payload = { ...reading, date: "2024-09-01" };
    await browser.post("/readings").send(payload).expect(401);
    const {
      body: { id },
    } = await browser
      .post("/readings")
      .set("X-Sweety-Tab", current)
      .send(payload)
      .expect(201);
    const path = "/readings/" + id;
    for (const operation of [
      browser.get("/readings").query({ date: payload.date }),
      browser.post("/readings").send({ ...payload, slot: 1 }),
      browser.put(path).send({ ...payload, value: 500 }),
      browser.delete(path),
      browser.post("/logout"),
    ])
      await operation.set("X-Sweety-Tab", old).expect(401);
    const result = await browser
      .get("/readings")
      .query({ date: payload.date })
      .set("X-Sweety-Tab", current)
      .expect(200);
    assert.deepEqual(result.body.rows, [{ ...payload, id }]);
    old = current;
  }
});
