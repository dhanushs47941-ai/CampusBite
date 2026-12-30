import "dotenv/config";
import mongoose from "mongoose";
import bcrypt from "bcryptjs";
import { z } from "zod";
import { User, Dish } from "./models.js";
const dishes = [
  [
    "Sambar Rice",
    "Rice",
    "Soft rice and lentils simmered with vegetables, tamarind and fragrant sambar spices.",
  ],
  [
    "Curd Rice",
    "Rice",
    "Cool, creamy rice with yoghurt, tempered mustard seeds and curry leaves.",
  ],
  [
    "Vegetable Biryani",
    "Biryani",
    "Long-grain rice layered with garden vegetables, aromatic spices and fresh mint.",
  ],
  [
    "Chicken Biryani",
    "Biryani",
    "Spiced chicken nestled in fragrant biryani rice with mint and browned onions.",
  ],
  [
    "Naan",
    "Bread",
    "Soft, pillowy flatbread with a golden, lightly blistered crust.",
  ],
  [
    "Chicken Rice",
    "Rice",
    "Tender chicken and seasoned rice finished with fresh herbs.",
  ],
  [
    "Vegetable Fried Rice",
    "Fried Rice",
    "Wok-tossed rice with crunchy vegetables and spring onions.",
  ],
  [
    "Chicken Fried Rice",
    "Fried Rice",
    "Savoury stir-fried rice with chicken, vegetables and spring onion.",
  ],
  [
    "Vegetable Noodles",
    "Noodles",
    "Wok-tossed noodles with shredded cabbage, carrots and peppers.",
  ],
  [
    "Chicken Noodles",
    "Noodles",
    "Stir-fried noodles with tender strips of chicken and crisp vegetables.",
  ],
];
const email = z
  .string()
  .trim()
  .email()
  .toLowerCase()
  .parse(process.env.ADMIN_EMAIL);
const password = z
  .string()
  .min(12)
  .max(64)
  .refine((s) => Buffer.byteLength(s) <= 72)
  .parse(process.env.ADMIN_PASSWORD);
await mongoose.connect(process.env.MONGODB_URI);
try {
  await User.init();
  const existing = await User.findOne({ email });
  if (existing && existing.role !== "admin")
    throw Error("Admin email already belongs to a student.");
  if (!existing)
    await User.create({
      name: "Canteen Admin",
      email,
      password: await bcrypt.hash(password, 12),
      role: "admin",
    });
  const migrations = mongoose.connection.collection("catalog_migrations");
  const migration = { _id: "sairam-v1" };
  if (!(await migrations.findOne(migration))) {
    await Dish.updateMany(
      {
        image: {
          $in: [
            "hero",
            "pizza",
            "fries",
            "coffee",
            "sandwich",
            "pasta",
            "burger",
            "cake",
          ].map((file) => "/images/" + file + ".jpg"),
        },
      },
      { $set: { archived: true } },
    );
    for (const [name, category, description] of dishes) {
      const slug = name.toLowerCase().replaceAll(" ", "-");
      await Dish.updateOne(
        { name, archived: { $ne: true } },
        {
          $setOnInsert: {
            name,
            category,
            description,
            meal: "Afternoon",
            vegetarian: !name.startsWith("Chicken"),
            price: null,
            available: false,
            image: "/images/" + slug + ".png",
          },
        },
        { upsert: true },
      );
    }
    await migrations.updateOne(
      migration,
      { $set: { installedAt: new Date() } },
      { upsert: true },
    );
  }
  await Dish.updateMany(
    {
      category: { $in: ["Rice", "Biryani", "Bread", "Fried Rice", "Noodles"] },
    },
    { $set: { category: "Lunch" } },
  );
  await Dish.updateMany(
    { meal: null, category: "Breakfast" },
    { $set: { meal: "Morning Tiffin" } },
  );
  await Dish.updateMany({ meal: null }, { $set: { meal: "Afternoon" } });
  console.log("Admin and menu ready.");
} finally {
  await mongoose.disconnect();
}
