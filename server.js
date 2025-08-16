const express = require('express');
const http = require('http');
const { Server } = require('socket.io');
const cors = require('cors');
const { v4: uuidv4 } = require('uuid');
const Database = require('better-sqlite3');
const crypto = require('crypto');

// Setup DB
const db = new Database("rooms.db");
db.prepare(`
  CREATE TABLE IF NOT EXISTS rooms (
    id TEXT PRIMARY KEY,
    question TEXT,
    options TEXT
  )
`).run();

db.prepare(`
  CREATE TABLE IF NOT EXISTS users (
    id TEXT PRIMARY KEY,
    name TEXT,
    email TEXT UNIQUE,
    password TEXT
  )
`).run();

db.prepare(`
  CREATE TABLE IF NOT EXISTS history (
    id TEXT PRIMARY KEY,
    roomId TEXT,
    question TEXT,
    pickedOption TEXT,
    createdAt TEXT
  )
`).run();

const app = express();
const server = http.createServer(app);
const io = new Server(server, { cors: { origin: '*' } });

app.use(cors());
app.use(express.json());

const PORT = 5000;

// User signup
app.post("/api/signup", (req, res) => {
  const { name, email, password } = req.body;
  const existingUser = db.prepare("SELECT * FROM users WHERE email = ?").get(email);
  if (existingUser) return res.status(400).json({ message: "User already exists" });

  const id = crypto.randomUUID();
  db.prepare("INSERT INTO users (id, name, email, password) VALUES (?, ?, ?, ?)")
    .run(id, name, email, password);

  res.json({ message: "Signup successful" });
});

// User login
app.post("/api/login", (req, res) => {
  const { email, password } = req.body;
  const user = db.prepare("SELECT * FROM users WHERE email = ? AND password = ?").get(email, password);

  if (!user) return res.status(401).json({ message: "Invalid credentials" });

  res.json({ 
    message: "Login successful", 
    user: { id: user.id, name: user.name, email: user.email }
  });
});

// Create a new decision room
app.post("/api/rooms", (req, res) => {
  const { question } = req.body;
  const id = Math.random().toString(36).substring(7);
  db.prepare("INSERT INTO rooms (id, question, options) VALUES (?, ?, ?)")
    .run(id, question, JSON.stringify([]));
  res.json({ id, question });
});

// Get room details
app.get("/api/rooms/:id", (req, res) => {
  const row = db.prepare("SELECT * FROM rooms WHERE id = ?").get(req.params.id);
  if (!row) return res.status(404).json({ error: "Room not found" });
  res.json({ question: row.question, options: JSON.parse(row.options) });
});

// Get full history
app.get("/api/history", (req, res) => {
  const rows = db.prepare("SELECT * FROM history ORDER BY createdAt DESC").all();
  res.json(rows);
});

// Handle socket connections
io.on('connection', socket => {
  console.log('socket connected', socket.id);

  socket.on('join-room', (roomId) => {
    socket.join(roomId);
  });

  socket.on("addOption", ({ roomId, option }) => {
    const row = db.prepare("SELECT * FROM rooms WHERE id = ?").get(roomId);
    if (row) {
      const options = JSON.parse(row.options);
      options.push(option);
      db.prepare("UPDATE rooms SET options = ? WHERE id = ?").run(JSON.stringify(options), roomId);
      io.to(roomId).emit("optionsUpdated", options);
    }
  });

  // Updated pick-random event to save to history
  socket.on('pick-random', (roomId) => {
    const row = db.prepare("SELECT * FROM rooms WHERE id = ?").get(roomId);
    if (!row) return;

    const options = JSON.parse(row.options);
    if (options.length === 0) return;

    const idx = Math.floor(Math.random() * options.length);
    const pick = options[idx];

    // Emit picked option
    io.to(roomId).emit('picked', { pick, idx });

    // Save to history
    const historyId = crypto.randomUUID();
    const createdAt = new Date().toISOString();
    db.prepare(
      "INSERT INTO history (id, roomId, question, pickedOption, createdAt) VALUES (?, ?, ?, ?, ?)"
    ).run(historyId, roomId, row.question, pick, createdAt);
  });
});

server.listen(PORT, () => console.log(`Server running on port ${PORT}`));
