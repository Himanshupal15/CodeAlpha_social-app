// Simple file-backed JSON database.
// Provides table-like collections with id-based CRUD, persisted to disk.
// Keeps the project dependency-light (no native module builds required)
// while still modeling a relational schema: users, posts, comments,
// likes, follows.

const fs = require('fs');
const path = require('path');

const DATA_DIR = path.join(__dirname, 'data');
const DATA_FILE = path.join(DATA_DIR, 'db.json');

const DEFAULT_SCHEMA = {
  users: [],       // { id, username, email, passwordHash, bio, avatarUrl, createdAt }
  posts: [],        // { id, userId, content, imageUrl, createdAt }
  comments: [],      // { id, postId, userId, content, createdAt }
  likes: [],          // { id, postId, userId, createdAt }
  follows: [],          // { id, followerId, followingId, createdAt }
  _seq: { users: 0, posts: 0, comments: 0, likes: 0, follows: 0 }
};

function ensureStore() {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
  if (!fs.existsSync(DATA_FILE)) {
    fs.writeFileSync(DATA_FILE, JSON.stringify(DEFAULT_SCHEMA, null, 2));
  }
}

ensureStore();

let cache = null;
let writeQueued = false;

function load() {
  if (cache) return cache;
  const raw = fs.readFileSync(DATA_FILE, 'utf-8');
  cache = JSON.parse(raw);
  for (const key of Object.keys(DEFAULT_SCHEMA)) {
    if (!(key in cache)) cache[key] = DEFAULT_SCHEMA[key];
  }
  return cache;
}

function persist() {
  if (writeQueued) return;
  writeQueued = true;
  setImmediate(() => {
    fs.writeFileSync(DATA_FILE, JSON.stringify(cache, null, 2));
    writeQueued = false;
  });
}

function nextId(table) {
  const db = load();
  db._seq[table] = (db._seq[table] || 0) + 1;
  return db._seq[table];
}

const collection = (table) => ({
  all() {
    return [...load()[table]];
  },
  find(predicate) {
    return load()[table].find(predicate) || null;
  },
  filter(predicate) {
    return load()[table].filter(predicate);
  },
  findById(id) {
    return load()[table].find((row) => row.id === Number(id)) || null;
  },
  insert(data) {
    const db = load();
    const row = { id: nextId(table), createdAt: new Date().toISOString(), ...data };
    db[table].push(row);
    persist();
    return row;
  },
  update(id, updates) {
    const db = load();
    const idx = db[table].findIndex((row) => row.id === Number(id));
    if (idx === -1) return null;
    db[table][idx] = { ...db[table][idx], ...updates };
    persist();
    return db[table][idx];
  },
  remove(id) {
    const db = load();
    const idx = db[table].findIndex((row) => row.id === Number(id));
    if (idx === -1) return false;
    db[table].splice(idx, 1);
    persist();
    return true;
  },
  removeWhere(predicate) {
    const db = load();
    const before = db[table].length;
    db[table] = db[table].filter((row) => !predicate(row));
    persist();
    return before - db[table].length;
  }
});

module.exports = {
  users: collection('users'),
  posts: collection('posts'),
  comments: collection('comments'),
  likes: collection('likes'),
  follows: collection('follows')
};
