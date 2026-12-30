import express from "express";
import cookies from "cookie-parser";
import jwt from "jsonwebtoken";
import bcrypt from "bcryptjs";
import { rateLimit } from "express-rate-limit";
import { z } from "zod";
import {
  User,
  Dish,
  DailyMenu,
  Order,
  steps,
  categories,
  meals,
} from "./models.js";

const id = z.string().regex(/^[0-9a-f]{24}$/, "Invalid ID");
const email = z.string().trim().email().max(254).toLowerCase();
const password = z
  .string()
  .min(8)
  .max(64)
  .refine((x) => Buffer.byteLength(x) <= 72, "Password exceeds 72 bytes");
const name = z.string().trim().min(1).max(60);
const dish = z
  .object({
    name,
    description: z.string().trim().min(1).max(250),
    price: z.number().int().min(1).max(10000).nullable(),
    category: z.enum(categories),
    meal: z.enum(meals),
    available: z.boolean(),
    vegetarian: z.boolean(),
    image: z
      .string()
      .max(1024)
      .refine(
        (s) =>
          /^\/images\/[\w.-]+\.(jpg|jpeg|png|webp)$/i.test(s) ||
          (/^https:\/\//.test(s) && URL.canParse(s)),
        "Use an HTTPS URL or local image path",
      ),
  })
  .strict()
  .refine(
    (d) => !d.available || d.price !== null,
    "Enter a price before enabling availability.",
  );
const purchase = z
  .object({
    items: z
      .array(
        z
          .object({
            id,
            quantity: z.number().int().min(1).max(20),
            price: z.number().int().positive(),
          })
          .strict(),
      )
      .min(1)
      .max(100),
  })
  .strict();
function reject(status, message) {
  throw Object.assign(Error(message), { status });
}
function role(required) {
  return (req, res, next) => {
    if (!req.user) reject(401, "Please log in again.");
    if (req.user.role !== required) reject(403, "Access denied.");
    next();
  };
}
const admin = role("admin");
const dateKey = new Intl.DateTimeFormat("sv-SE", {
  timeZone: "Asia/Kolkata",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});
const calendar = new Intl.DateTimeFormat("en-US", {
  timeZone: "Asia/Kolkata",
  weekday: "long",
});
export function schedule(now) {
  const day = calendar.format(now);
  return {
    date: dateKey.format(now),
    day,
    open: !["Saturday", "Sunday"].includes(day),
    vegetarianOnly: day === "Thursday",
  };
}
async function published(today, editing = false) {
  const record = await DailyMenu.findById(today.date);
  const dishes = record
    ? await Dish.find({
        archived: { $ne: true },
        _id: { $in: record.dishes },
        ...(today.vegetarianOnly ? { vegetarian: true } : {}),
      }).sort({ _id: 1 })
    : [];
  return {
    ...today,
    ...(editing && record?.draft ? { draft: record.draft } : {}),
    ids: dishes.map((x) => x.id),
    published: dishes.length > 0,
    dishes,
  };
}
function target(req) {
  const date = z.string().date().parse(req.params.date);
  return schedule(Date.parse(date + "T00:00:00+05:30"));
}
export function createApp(secret, clock = Date.now) {
  if (!secret || secret.length < 32)
    throw Error("Set JWT_SECRET to a random value of at least 32 characters.");
  const app = express(),
    api = express.Router();
  app.disable("x-powered-by");
  if (process.env.TRUST_PROXY_HOPS === "1") app.set("trust proxy", 1);
  app.use("/api", api);
  api.use(
    express.json({ limit: "32kb" }),
    cookies(),
    async (req, res, next) => {
      res.set("Cache-Control", "no-store");
      if (
        !["GET", "DELETE"].includes(req.method) &&
        !req.is("application/json")
      )
        reject(415, "Expected JSON.");
      let uid;
      try {
        uid = jwt.verify(req.cookies.session, secret, {
          algorithms: ["HS256"],
        }).sub;
      } catch {}
      if (uid) req.user = await User.findById(uid);
      next();
    },
  );
  const options = {
    httpOnly: true,
    sameSite: "strict",
    secure: process.env.NODE_ENV === "production",
    path: "/",
  };
  function sign(res, user) {
    res.cookie(
      "session",
      jwt.sign({ sub: String(user._id) }, secret, { expiresIn: "8h" }),
      { ...options, maxAge: 28800000 },
    );
    res.json({
      _id: user._id,
      name: user.name,
      email: user.email,
      role: user.role,
    });
  }
  api.use(
    ["/register", "/login"],
    rateLimit({
      windowMs: 900000,
      limit: 30,
      message: { error: "Too many attempts. Try again in 15 minutes." },
    }),
  );
  api.post("/register", async (req, res) => {
    const data = z.object({ name, email, password }).strict().parse(req.body);
    const user = await User.create({
      ...data,
      password: await bcrypt.hash(data.password, 12),
    });
    sign(res, user);
  });
  api.post("/login", async (req, res) => {
    const data = z
      .object({ email, password, admin: z.boolean().default(false) })
      .strict()
      .parse(req.body);
    const user = await User.findOne({
      email: data.email,
      role: data.admin ? "admin" : "student",
    }).select("+password");
    if (!user || !(await bcrypt.compare(data.password, user.password)))
      reject(401, "Invalid email, password or login type.");
    sign(res, user);
  });
  api.post("/logout", (req, res) =>
    res.clearCookie("session", options).json({ ok: true }),
  );
  api.get("/schedule", async (req, res) =>
    res.json(await published(schedule(clock()))),
  );
  api.get("/daily/:date", admin, async (req, res) =>
    res.json(await published(target(req), true)),
  );
  api.put("/daily/:date", admin, async (req, res) => {
    const day = target(req);
    if (day.date < schedule(clock()).date)
      reject(400, "Select today or a future date.");
    const { ids, draft } = z
      .object({ ids: z.array(id).max(500), draft: z.boolean().default(false) })
      .strict()
      .parse(req.body);
    const dishes = await Dish.find({
      archived: { $ne: true },
      _id: { $in: ids },
    });
    if (dishes.length !== ids.length)
      reject(409, "Duplicate or missing dishes. Refresh the catalog.");
    if (day.vegetarianOnly && dishes.some((d) => !d.vegetarian))
      reject(409, "Vegetarian only on Thursdays");
    if (!draft && dishes.some((d) => !d.price))
      reject(
        409,
        "Set prices before publishing: " +
          dishes
            .filter((d) => !d.price)
            .map((d) => d.name)
            .join(", "),
      );
    if (ids.length || draft)
      await DailyMenu.findByIdAndUpdate(
        day.date,
        draft
          ? { $set: { draft: ids } }
          : { $set: { dishes: ids }, $unset: { draft: 1 } },
        { upsert: true },
      );
    else await DailyMenu.findByIdAndDelete(day.date);
    res.json(await published(day, true));
  });
  api.get("/me", (req, res) => res.json(req.user || null));
  api.get("/menu", async (req, res) =>
    res.json((await published(schedule(clock()))).dishes),
  );
  api.get("/catalog", admin, async (req, res) =>
    res.json(await Dish.find({ archived: { $ne: true } }).sort({ _id: 1 })),
  );
  api.post("/menu", admin, async (req, res) =>
    res.status(201).json(await Dish.create(dish.parse(req.body))),
  );
  api.put("/menu/:id", admin, async (req, res) => {
    const item = await Dish.findByIdAndUpdate(
      id.parse(req.params.id),
      dish.parse(req.body),
      { new: true },
    );
    if (!item) reject(404, "Dish not found.");
    if (!item.vegetarian) {
      const plans = await DailyMenu.find({
        $or: [{ dishes: item._id }, { draft: item._id }],
      }).select("_id");
      const thursdays = plans.filter(
        (p) => schedule(Date.parse(p.id + "T00:00:00Z")).vegetarianOnly,
      );
      await DailyMenu.updateMany(
        { _id: { $in: thursdays.map((p) => p.id) } },
        { $pull: { dishes: item._id, draft: item._id } },
      );
    }
    res.json(item);
  });
  api.delete("/menu/:id", admin, async (req, res) => {
    if (!(await Dish.findByIdAndDelete(id.parse(req.params.id))))
      reject(404, "Dish not found.");
    await DailyMenu.updateMany(
      { $or: [{ dishes: req.params.id }, { draft: req.params.id }] },
      { $pull: { dishes: req.params.id, draft: req.params.id } },
    );
    res.json({ ok: true });
  });
  api.post("/orders", role("student"), async (req, res) => {
    const today = schedule(clock());
    if (!today.open)
      reject(
        403,
        "Weekend checkout is closed. Orders reopen on Monday (Asia/Kolkata).",
      );
    const { items } = purchase.parse(req.body);
    const ids = items.map((x) => x.id);
    if (new Set(ids).size !== ids.length) reject(400, "Duplicate dish.");
    const current = await Dish.find({
      archived: { $ne: true },
      _id: { $in: ids },
      available: true,
      price: { $gt: 0 },
    });
    const restricted = current.filter((d) => d.vegetarian !== true);
    if (today.vegetarianOnly && restricted.length)
      reject(
        409,
        "Vegetarian only on Thursdays. Remove " +
          restricted.map((d) => d.name).join(", "),
      );
    const plan = await DailyMenu.findById(today.date);
    if (!plan?.dishes.length)
      reject(409, "Today\u2019s menu hasn\u2019t been published yet");
    const scheduled = new Set(plan.dishes.map(String));
    const invalid = ids.filter(
      (i) => !scheduled.has(i) || !current.some((d) => d.id === i),
    );
    if (invalid.length) {
      const names = await Dish.find({
        archived: { $ne: true },
        _id: { $in: invalid },
      });
      reject(
        409,
        "Remove before checkout: " +
          invalid
            .map((i) => names.find((d) => d.id === i)?.name || "Deleted dish")
            .join(", "),
      );
    }
    const lines = items.map((x) => {
      const d = current.find((m) => m.id === x.id);
      if (!d || d.price !== x.price)
        reject(409, "Menu changed. Refresh and check your cart.");
      return { ...x, price: d.price, name: d.name };
    });
    const total = lines.reduce((n, x) => n + x.price * x.quantity, 0);
    res
      .status(201)
      .json(await Order.create({ student: req.user.id, items: lines, total }));
  });
  function visible(req) {
    if (!req.user) reject(401, "Please log in.");
    return req.user.role === "admin" ? {} : { student: req.user.id };
  }
  api.get("/orders", async (req, res) =>
    res.json(
      await Order.find(visible(req))
        .populate("student", "name")
        .sort({ createdAt: -1 }),
    ),
  );
  api.get("/orders/:id", async (req, res) => {
    const order = await Order.findOne({
      ...visible(req),
      _id: id.parse(req.params.id),
    });
    if (!order) reject(404, "Order not found.");
    res.json(order);
  });
  api.patch("/orders/:id", admin, async (req, res) => {
    const { status } = z
      .object({ status: z.enum(steps.slice(1)) })
      .strict()
      .parse(req.body);
    const order = await Order.findOneAndUpdate(
      {
        _id: id.parse(req.params.id),
        status: steps[steps.indexOf(status) - 1],
      },
      { status },
      { new: true },
    ).populate("student", "name");
    if (!order) reject(409, "Order missing or status changed. Refresh orders.");
    res.json(order);
  });
  api.use(() => reject(404, "Unknown API route."));
  app.use(express.static("frontend/dist"));
  app.use((err, req, res, next) => {
    if (err instanceof z.ZodError)
      return res.status(400).json({
        error: err.issues
          .map((i) => i.path.join(".") + " " + i.message)
          .join(", "),
      });
    if (err.code === 11000)
      return res.status(409).json({ error: "Email already registered." });
    const status = err.status || 500;
    res.status(status).json({
      error:
        status >= 500
          ? "Server error. Try again."
          : err.type
            ? "Invalid request body."
            : err.message,
    });
  });
  return app;
}
