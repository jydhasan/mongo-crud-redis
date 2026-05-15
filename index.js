import dns from "dns";
dns.setServers(["8.8.8.8", "8.8.4.4"]);

import express from "express";
import mongoose from "mongoose";
import { redis } from "./redisClient.js";

const app = express();
const port = 3000;

app.use(express.static("public"));
app.use(express.json());

// MongoDB
const MONGO_URI = "mongodb+srv://zahidhasankhelna_db_user:7NEg0ZOnS5ZPVp3P@cluster0.cipmm8h.mongodb.net/?appName=Cluster0";

mongoose.connect(MONGO_URI, {
  dbName: "crud_app",
})
.then(() => console.log("✅ MongoDB Connected"))
.catch((err) => console.error(err));

// Schema
const userSchema = new mongoose.Schema({
  name: String,
  email: { type: String, unique: true },
}, { timestamps: true });

const User = mongoose.model("User", userSchema);

const CACHE_KEY = "users_all";

/* ================= GET ALL USERS (WITH REDIS CACHE) ================= */
app.get("/api/users", async (req, res) => {
  try {
    // 1. check cache
    const cached = await redis.get(CACHE_KEY);

    if (cached) {
      return res.json({
        source: "redis-cache 🚀",
        data: JSON.parse(cached),
      });
    }

    // 2. DB fetch
    const users = await User.find().sort({ createdAt: -1 });

    // 3. save to cache (60 sec)
    await redis.set(CACHE_KEY, JSON.stringify(users), { EX: 60 });

    res.json({
      source: "mongodb 🗄",
      data: users,
    });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

/* ================= CREATE USER ================= */
app.post("/api/users", async (req, res) => {
  try {
    const newUser = new User(req.body);
    await newUser.save();

    // cache clear
    await redis.del(CACHE_KEY);

    res.status(201).json(newUser);
  } catch (err) {
    res.status(400).json({ message: err.message });
  }
});

/* ================= UPDATE USER ================= */
app.put("/api/users/:id", async (req, res) => {
  try {
    const user = await User.findByIdAndUpdate(
      req.params.id,
      req.body,
      { new: true }
    );

    await redis.del(CACHE_KEY);

    res.json(user);
  } catch (err) {
    res.status(400).json({ message: err.message });
  }
});

/* ================= DELETE USER ================= */
app.delete("/api/users/:id", async (req, res) => {
  try {
    await User.findByIdAndDelete(req.params.id);

    await redis.del(CACHE_KEY);

    res.json({ message: "Deleted" });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

app.listen(port, () => {
  console.log(`🚀 Server running http://localhost:${port}`);
});