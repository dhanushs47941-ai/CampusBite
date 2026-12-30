import mongoose from "mongoose";
const { Schema, model } = mongoose;
export const steps = ["Pending", "Accepted", "Preparing", "Ready", "Completed"];
export const meals = ["Morning Tiffin", "Afternoon", "Night"];
export const categories = ["Breakfast", "Lunch", "Snacks", "Beverages"];
export const User = model(
  "User",
  new Schema({
    name: String,
    email: { type: String, unique: true, required: true },
    password: { type: String, select: false, required: true },
    role: { type: String, enum: ["student", "admin"], default: "student" },
  }),
);
export const Dish = model(
  "Dish",
  new Schema(
    {
      name: String,
      description: String,
      category: { type: String, enum: categories },
      meal: { type: String, enum: meals, required: true },
      image: String,
      price: Number,
      available: Boolean,
      archived: Boolean,
      vegetarian: { type: Boolean, required: true },
    },
    { timestamps: true },
  ),
);
export const Order = model(
  "Order",
  new Schema(
    {
      student: {
        type: Schema.Types.ObjectId,
        ref: "User",
        required: true,
        index: true,
      },
      items: [
        {
          _id: false,
          id: String,
          name: String,
          price: Number,
          quantity: Number,
        },
      ],
      total: Number,
      status: { type: String, enum: steps, default: "Pending" },
    },
    { timestamps: true },
  ),
);

export const DailyMenu = model(
  "DailyMenu",
  new Schema(
    {
      _id: String,
      draft: { type: [Schema.Types.ObjectId], default: undefined },
      dishes: [{ type: Schema.Types.ObjectId, ref: "Dish" }],
    },
    { timestamps: true },
  ),
);
