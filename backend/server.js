import "dotenv/config";
import mongoose from "mongoose";
import { createApp } from "./app.js";
import { User } from "./models.js";
const port = Number(process.env.PORT || 4000);
const app = createApp(process.env.JWT_SECRET);
await mongoose.connect(process.env.MONGODB_URI);
await User.init();
app.listen(port, "127.0.0.1", () =>
  console.log("CampusBite http://127.0.0.1:" + port),
);
