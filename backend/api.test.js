import test from "node:test";
import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import { existsSync } from "node:fs";
import { resolve } from "node:path";
import mongoose from "mongoose";
import { MongoMemoryServer } from "mongodb-memory-server-core";
import request from "supertest";
import bcrypt from "bcryptjs";
import { createApp } from "./app.js";
import { User, steps } from "./models.js";

test("Student checkout, isolation, admin management and order lifecycle", async (t) => {
  const local = resolve(
    ".tools/mongodb-win32-x86_64-windows-7.0.14/bin/mongod.exe",
  );
  const db = await MongoMemoryServer.create({
    binary: {
      version: "7.0.14",
      systemBinary:
        process.env.MONGOMS_SYSTEM_BINARY ||
        (existsSync(local) ? local : undefined),
    },
  });
  t.after(async () => {
    await mongoose.disconnect();
    await db.stop();
  });
  await mongoose.connect(db.getUri());
  await User.init();
  let now = Date.parse("2026-12-30T18:29:59Z");
  const app = createApp(randomBytes(32).toString("hex"), () => now);
  const [student, other, admin] = [1, 2, 3].map(() => request.agent(app));
  const password = randomBytes(16).toString("hex");
  const info = { name: "Test", email: "student@example.org", password };
  await student
    .post("/api/register")
    .send({ ...info, role: "admin" })
    .expect(400);
  await student.post("/api/register").send(info).expect(200);
  await other
    .post("/api/register")
    .send({ ...info, email: "other@example.org" })
    .expect(200);
  await student.post("/api/logout").send({}).expect(200);
  await student.get("/api/orders").expect(401);
  await student
    .post("/api/login")
    .send({ email: info.email, password })
    .expect(200);
  const email = "admin@example.org";
  await User.create({
    email,
    password: await bcrypt.hash(password, 4),
    role: "admin",
  });
  await admin
    .post("/api/login")
    .send({ email, password, admin: true })
    .expect(200);
  const dish = {
    name: "Tea",
    description: "Masala tea",
    image: "/images/coffee.jpg",
    price: 30,
    category: "Beverages",
    meal: "Morning Tiffin",
    available: true,
    vegetarian: true,
  };
  await admin
    .post("/api/menu")
    .send({ ...dish, meal: undefined })
    .expect(400);
  await admin
    .post("/api/menu")
    .send({ ...dish, meal: "Lunch" })
    .expect(400);
  await student.post("/api/menu").send(dish).expect(403);
  const {
    body: { _id: id },
  } = await admin.post("/api/menu").send(dish).expect(201);
  const buy = (price) =>
    student.post("/api/orders").send({ items: [{ id, quantity: 2, price }] });
  const publish = (date, ids) => admin.put("/api/daily/" + date).send({ ids });
  await student
    .put("/api/daily/2026-12-30")
    .send({ ids: [id] })
    .expect(403);
  await publish("2026-02-31", [id]).expect(400);
  await publish("2026-12-29", [id]).expect(400);
  await buy(30).expect(409);
  await publish("2026-12-30", [id]).expect(200);
  await student.get("/api/catalog").expect(403);
  await request(app).get("/api/catalog").expect(401);
  await student.get("/api/daily/2026-12-30").expect(403);
  await admin
    .put("/api/daily/2026-12-30")
    .send({ ids: [], draft: true })
    .expect(200);
  const live = (await student.get("/api/schedule")).body;
  assert.deepEqual(live.ids, [id]);
  assert.equal(live.draft, undefined);
  assert.deepEqual((await admin.get("/api/daily/2026-12-30")).body.draft, []);
  await admin
    .put("/api/menu/" + id)
    .send({ ...dish, meal: undefined })
    .expect(400);
  for (const meal of ["Night", "Afternoon", "Morning Tiffin"]) {
    await admin
      .put("/api/menu/" + id)
      .send({ ...dish, meal })
      .expect(200);
    const list = (await student.get("/api/menu")).body;
    assert.deepEqual(
      list.map((x) => x.meal),
      [meal],
    );
  }
  await buy(1).expect(409);
  const { body: o } = await buy(30).expect(201);
  assert.equal(o.total, 60);
  const route = "/api/orders/" + o._id;
  await other.get(route).expect(404);
  assert.equal((await other.get("/api/orders")).body.length, 0);
  await student.patch(route).send({ status: "Ready" }).expect(403);
  await admin.patch(route).send({ status: "Ready" }).expect(409);
  for (const status of steps.slice(1)) {
    await admin.patch(route).send({ status }).expect(200);
    assert.equal((await student.get(route)).body.status, status);
  }
  await admin
    .put("/api/menu/" + id)
    .send({ ...dish, available: false })
    .expect(200);
  await buy(30).expect(409);
  await admin
    .put("/api/menu/" + id)
    .send(dish)
    .expect(200);
  const { body: chicken } = await admin
    .post("/api/menu")
    .send({ ...dish, name: "Chicken", vegetarian: false })
    .expect(201);
  await publish("2026-12-31", [chicken._id]).expect(409);
  await publish("2026-12-31", [id]).expect(200);
  await publish("2026-12-30", []).expect(200);
  await buy(30).expect(409);
  await publish("2026-12-30", [chicken._id]).expect(200);
  await buy(30).expect(409);
  const mixed = () =>
    student.post("/api/orders").send({
      items: [id, chicken._id].map((id) => ({ id, quantity: 1, price: 30 })),
    });
  for (const [i, day] of [
    "Wednesday",
    "Thursday",
    "Friday",
    "Saturday",
    "Sunday",
    "Monday",
    "Tuesday",
  ].entries()) {
    await t.test(day, async () => {
      now = Date.parse("2026-12-30T18:30:00Z") - 1 + i * 86400000;
      const { body: policy } = await student.get("/api/schedule").expect(200);
      assert.equal(policy.day, day);
      const weekend = i === 3 || i === 4;
      await publish(policy.date, i === 1 ? [id] : [id, chicken._id]).expect(
        200,
      );
      const listed = (await student.get("/api/menu")).body;
      assert.equal(listed.length, i === 1 ? 1 : 2);
      if (i === 1) assert(listed.every((x) => x.vegetarian));
      await mixed().expect(weekend ? 403 : i === 1 ? 409 : 201);
      await buy(30).expect(weekend ? 403 : 201);
      await student.get(route).expect(200);
      await student.get("/api/menu").expect(200);
    });
  }
  now = Date.parse("2026-12-30T18:30:00Z");
  await mixed().expect(409);
  await student
    .put("/api/menu/" + id)
    .send(dish)
    .expect(403);
  await student.delete("/api/menu/" + id).expect(403);
  await admin.delete("/api/menu/" + id).expect(200);
  assert.equal((await student.get(route)).body.items[0].name, "Tea");
});
