import "dotenv/config";
import mongoose from "mongoose";
import { createApp } from "./app.js";
import { User } from "./models.js";
const port = Number(process.env.PORT || 4000);
const app = createApp(process.env.JWT_SECRET);
await mongoose.connect(process.env.MONGODB_URI);
await User.init();
const host = process.env.HOST || "127.0.0.1";
app.get("/healthz", (_req, res) => {
  const ready = mongoose.connection.readyState === 1;
  res.status(ready ? 200 : 503).json({ ready });
});
app.listen(port, host, () => console.log("SAIRAM BITES listening on port " + port));
