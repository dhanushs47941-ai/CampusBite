import { chromium } from "playwright-core";
import { MongoMemoryServer } from "mongodb-memory-server-core";
import mongoose from "mongoose";
import { randomBytes } from "node:crypto";
import { resolve } from "node:path";
import { existsSync } from "node:fs";
import assert from "node:assert/strict";
import { createApp } from "./app.js";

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
let browser, server;
try {
  const password = randomBytes(20).toString("hex");
  Object.assign(process.env, {
    MONGODB_URI: db.getUri(),
    ADMIN_EMAIL: "admin@example.org",
    ADMIN_PASSWORD: password,
  });
  await import("./seed.js");
  await mongoose.connect(db.getUri());
  let now = Date.parse("2026-12-30T12:00Z");
  server = createApp(randomBytes(32).toString("hex"), () => now).listen(
    0,
    "127.0.0.1",
  );
  browser = await chromium.launch({ channel: "msedge", headless: true });
  const url = "http://127.0.0.1:" + server.address().port + "/#";
  const s = await browser.newPage({ viewport: { width: 390, height: 844 } });
  const a = await browser.newPage();
  for (const p of [s, a]) {
    p.setDefaultTimeout(16000);
    p.on("pageerror", (e) => console.error(e.message));
  }
  const btn = (p, name) => p.getByRole("button", { name, exact: true });
  const fill = (p, name, val) => p.locator('[name="' + name + '"]').fill(val);
  await s.goto(url + "home");
  await s.getByText(/hasn.t been published yet/).waitFor();
  await a.goto(url + "admin-login");
  await fill(a, "email", "admin@example.org");
  await fill(a, "password", password);
  await btn(a, "Log in").click();

  assert.equal(await s.locator(".food-card").count(), 0);
  assert.equal(await s.locator(".dish").count(), 10);
  assert(await s.locator(".order").first().isDisabled());
  await btn(s, "Veg").click();
  assert.equal(await s.locator(".dish").count(), 6);
  await btn(s, "Non-Veg").click();
  assert.equal(await s.locator(".dish").count(), 4);
  await btn(s, "All dishes").click();
  await s
    .getByRole("region", { name: "Vegetarian showcase", exact: true })
    .getByRole("button", { name: "Next dish" })
    .click();
  await s.getByRole("heading", { name: "Curd Rice" }).waitFor();
  await btn(a, "Manage menu").click();
  await btn(a, "Add dish").click();
  const mealField = a.locator('select[name="meal"]');
  assert(
    await mealField.evaluate((el) => el.required && el.validity.valueMissing),
  );
  assert.deepEqual(
    await mealField.locator("option:enabled").allTextContents(),
    ["Morning Tiffin", "Afternoon", "Night"],
  );
  await btn(a, "Cancel").click();
  for (const [name, price] of [
    ["Sambar Rice", "79"],
    ["Chicken Biryani", "129"],
  ]) {
    await a
      .locator("div.row")
      .filter({ hasText: name })
      .getByRole("button", { name: "Edit" })
      .click();
    assert.equal(await a.locator('[name="meal"]').inputValue(), "Afternoon");
    if (name === "Sambar Rice")
      await a.locator('[name="meal"]').selectOption("Morning Tiffin");
    await fill(a, "price", price);
    await a.locator('[name="available"]').check();
    await btn(a, "Save dish").click();
    await a.getByText(new RegExp(name + ".*" + price)).waitFor();
  }
  await btn(a, "Daily menu").click();
  const chicken = a.getByLabel("Chicken Biryani", { exact: true });
  const latte = a.getByLabel("Sambar Rice", { exact: true });
  const date = a.locator("input[type=date]");
  await chicken.check();
  await btn(a, "Save draft").click();
  await a.getByText("Draft saved for 2026-12-30").waitFor();
  await s.reload();
  await s.getByText(/hasn.t been published yet/).waitFor();

  await latte.check();
  await btn(a, "Publish menu").click();
  await a.getByText("Menu published for 2026-12-30").waitFor();
  await date.fill("2026-12-31");
  await a.getByText(/Thursday .*Vegetarian only/).waitFor();
  assert(await chicken.isDisabled());
  await latte.check();
  await btn(a, "Publish menu").click();
  await a.getByText("Menu published for 2026-12-31").waitFor();
  await date.fill("2027-01-02");
  await a.getByText(/Saturday .*All diets/).waitFor();
  await latte.check();
  await chicken.check();
  await btn(a, "Publish menu").click();
  await a.getByText("Menu published for 2027-01-02").waitFor();
  await s.getByText("Open for orders", { exact: false }).waitFor();
  console.log("Publication, live refresh and future Thursday controls passed");
  for (const width of [390, 768, 1440]) {
    await s.setViewportSize({ width, height: 844 });
    assert(
      await s.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
      "overflow " + width,
    );
  }
  await s.setViewportSize({ width: 390, height: 844 });
  await s.getByRole("link", { name: "Menu", exact: true }).click();
  await btn(s, "Non-Veg").click();
  assert.equal(
    await s.locator(".food-card h3").textContent(),
    "Chicken Biryani",
  );
  await btn(s, "Veg").click();
  assert.equal(await s.locator(".food-card h3").textContent(), "Sambar Rice");
  await btn(s, "All dishes").click();
  assert.equal(await s.locator(".meal-group").count(), 2);
  assert.deepEqual(await s.locator(".service > h2").allTextContents(), [
    "Morning Tiffin",
    "Afternoon",
  ]);
  assert.equal(
    await s
      .locator('[aria-label="Morning Tiffin"] [aria-label="Vegetarian"] h3')
      .textContent(),
    "Sambar Rice",
  );
  assert.equal(
    await s
      .locator('[aria-label="Afternoon"] [aria-label="Non-vegetarian"] h3')
      .textContent(),
    "Chicken Biryani",
  );
  await btn(a, "Manage menu").click();
  for (const meal of ["Morning Tiffin", "Night"]) {
    await a
      .locator("div.row")
      .filter({ hasText: "Chicken Biryani" })
      .getByRole("button", { name: "Edit" })
      .click();
    await mealField.selectOption(meal);
    await btn(a, "Save dish").click();
    await a.getByText(new RegExp("Chicken Biryani.*" + meal)).waitFor();
    const section = s.locator('.service[aria-label="' + meal + '"]');
    await section
      .locator('[aria-label="Non-vegetarian"] h3')
      .getByText("Chicken Biryani")
      .waitFor();
    assert.equal(
      await s.getByRole("heading", { name: "Chicken Biryani" }).count(),
      1,
    );
    assert.equal(
      await s
        .locator('[aria-label="Morning Tiffin"] [aria-label="Vegetarian"] h3')
        .textContent(),
      "Sambar Rice",
    );
    assert.equal(await s.locator(".service").count(), meal === "Night" ? 2 : 1);
  }
  console.log(
    "Required meal, separate diet sections and moving a published dish to Night passed",
  );
  await btn(s, "Breakfast").click();
  await s.getByText("No matching dishes today.").waitFor();
  await btn(s, "Lunch").click();
  const search = s.getByRole("searchbox");
  await search.fill("sambar");
  assert.equal(await s.locator("article").count(), 1);
  await btn(s, "Add Sambar Rice").click();
  await btn(s, "Increase Sambar Rice").click();
  await search.fill("");
  await btn(s, "Add Chicken Biryani").click();
  await s.locator('a[href="#cart"]').click();
  await s.getByText(/Total.*287/).waitFor();
  console.log("Responsive widths, menu search and cart passed");
  now = Date.parse("2027-01-02T00:00Z");
  await s.reload();
  await s.getByText(/Checkout closed/).waitFor();
  assert(await btn(s, "Log in to order").isDisabled());
  await btn(s, "Decrease Sambar Rice").click();
  await s.getByRole("link", { name: "Menu", exact: true }).click();
  await btn(s, "Increase Sambar Rice").click();
  await btn(s, "Decrease Sambar Rice").click();
  now = Date.parse("2026-12-31T00:00Z");
  await s.getByText(/Thursday,/).waitFor();
  assert.equal(await s.getByText("Chicken Biryani").count(), 0);
  assert.equal(await s.locator(".meal-group").count(), 1);
  await s.locator('a[href="#cart"]').click();
  await s.getByText(/Remove before checkout: Chicken Biryani/).waitFor();
  assert(await btn(s, "Log in to order").isDisabled());
  await btn(s, "Remove Chicken Biryani").click();
  await btn(s, "Log in to order").click();
  await s.getByText("Create account").click();
  await fill(s, "name", "Student");
  await fill(s, "email", "student@example.org");
  await fill(s, "password", password);
  await btn(s, "Create account").click();
  await btn(s, "Place order").click();
  await s.locator("article strong").getByText("Pending").waitFor();
  console.log("Weekend, Thursday, registration, checkout passed");
  await btn(a, "Orders").click();
  await btn(a, "Mark Accepted").click();
  await s.locator("article strong").getByText("Accepted").waitFor();
  for (const status of ["Preparing", "Ready", "Completed"])
    await btn(a, "Mark " + status).click();
  await a.locator("article strong").getByText("Completed").waitFor();
  await s.reload();
  await s.locator("article strong").getByText("Completed").waitFor();
  await btn(a, "Manage menu").click();
  await btn(a, "Edit").first().click();
  await fill(a, "price", "155");
  await btn(a, "Save dish").click();
  await a.getByText(/Sambar Rice.*155/).waitFor();
  console.log(
    "Automatic update, completed order history and admin edit passed",
  );
} finally {
  await browser?.close();
  server?.close();
  await mongoose.disconnect();
  await db.stop();
}
