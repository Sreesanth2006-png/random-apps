import Database from "better-sqlite3";

const db = new Database("rooms.db");

// Create rooms table if it doesn’t exist
db.prepare(`
  CREATE TABLE IF NOT EXISTS rooms (
    id TEXT PRIMARY KEY,
    question TEXT,
    options TEXT
  )
`).run();

// Create history table to store past picks
db.prepare(`
  CREATE TABLE IF NOT EXISTS history (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    roomId TEXT,
    question TEXT,
    pickedOption TEXT,
    createdAt DATETIME DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (roomId) REFERENCES rooms(id)
  )
`).run();

export default db;
