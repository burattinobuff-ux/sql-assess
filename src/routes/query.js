const express = require('express');
const router = express.Router();
const { db } = require('../db/database');

// Seed data for the sandbox database
const SEED_DATA = `
-- Users table
CREATE TABLE IF NOT EXISTS users (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL,
  email TEXT NOT NULL,
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP
);

-- Products table
CREATE TABLE IF NOT EXISTS products (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL,
  price REAL NOT NULL,
  category TEXT
);

-- Orders table
CREATE TABLE IF NOT EXISTS orders (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER NOT NULL,
  amount REAL NOT NULL,
  status TEXT DEFAULT 'pending',
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (user_id) REFERENCES users(id)
);

-- Insert seed data
INSERT INTO users (name, email) VALUES 
  ('Alice Johnson', 'alice@gmail.com'),
  ('Bob Smith', 'bob@yahoo.com'),
  ('Carol Williams', 'carol@gmail.com'),
  ('David Brown', 'david@hotmail.com'),
  ('Eve Davis', 'eve@gmail.com');

INSERT INTO products (name, price, category) VALUES
  ('Laptop', 999.99, 'Electronics'),
  ('Mouse', 29.99, 'Electronics'),
  ('Keyboard', 79.99, 'Electronics'),
  ('Monitor', 299.99, 'Electronics'),
  ('Headphones', 149.99, 'Electronics'),
  ('T-Shirt', 19.99, 'Clothing'),
  ('Jeans', 49.99, 'Clothing'),
  ('Sneakers', 89.99, 'Clothing'),
  ('Coffee Maker', 79.99, 'Kitchen'),
  ('Blender', 49.99, 'Kitchen');

INSERT INTO orders (user_id, amount, status) VALUES
  (1, 999.99, 'completed'),
  (1, 79.99, 'completed'),
  (2, 299.99, 'completed'),
  (2, 149.99, 'pending'),
  (3, 49.99, 'completed'),
  (3, 89.99, 'completed'),
  (4, 199.99, 'cancelled'),
  (5, 999.99, 'completed'),
  (5, 29.99, 'completed'),
  (1, 149.99, 'completed');
`;

// Create a fresh sandbox DB for each query
function createSandbox() {
  const Database = require('better-sqlite3');
  const sandbox = new Database(':memory:');
  sandbox.exec(SEED_DATA);
  return sandbox;
}

// Allowed operations (read-only safe)
const ALLOWED_OPS = ['SELECT', 'PRAGMA', 'EXPLAIN'];

// Forbidden patterns
const FORBIDDEN = [
  /drop\s+table/i,
  /drop\s+database/i,
  /delete\s+from\s+users/i,
  /delete\s+from\s+orders/i,
  /delete\s+from\s+products/i,
  /insert\s+into/i,
  /update\s+users/i,
  /update\s+orders/i,
  /update\s+products/i,
  /alter\s+table/i,
  /create\s+table/i,
  /\bexec\b/i,
  /\beval\b/i,
  /;\s*drop/i,
  /;\s*delete/i,
  /;\s*insert/i,
  /;\s*update/i
];

function isQuerySafe(sql) {
  // Check for forbidden patterns
  for (const pattern of FORBIDDEN) {
    if (pattern.test(sql)) {
      return false;
    }
  }
  
  // Check it starts with allowed operation
  const trimmed = sql.trim().toUpperCase();
  return ALLOWED_OPS.some(op => trimmed.startsWith(op));
}

// Execute query in sandbox
router.post('/execute', (req, res) => {
  const { sql } = req.body;
  
  if (!sql || !sql.trim()) {
    return res.status(400).json({ error: 'SQL query required' });
  }

  if (!isQuerySafe(sql)) {
    return res.status(403).json({ 
      error: 'Query not allowed. Only SELECT, PRAGMA, and EXPLAIN queries are permitted.'
    });
  }

  try {
    const sandbox = createSandbox();
    
    // Execute query
    const stmt = sandbox.prepare(sql);
    const results = stmt.all();
    
    // Get column info
    const columns = stmt.columns ? stmt.columns().map(c => c.name) : [];
    
    sandbox.close();
    
    res.json({
      success: true,
      columns: columns.length > 0 ? columns : Object.keys(results[0] || {}),
      rows: results,
      rowCount: results.length
    });
  } catch (err) {
    res.json({
      success: false,
      error: err.message,
      rows: [],
      rowCount: 0
    });
  }
});

// Get schema info
router.get('/schema', (req, res) => {
  try {
    const sandbox = createSandbox();
    
    const tables = sandbox.prepare(`
      SELECT name FROM sqlite_master 
      WHERE type='table' AND name NOT LIKE 'sqlite_%'
    `).all();
    
    const schema = {};
    for (const t of tables) {
      const info = sandbox.prepare(`PRAGMA table_info(${t.name})`).all();
      schema[t.name] = info.map(col => ({
        name: col.name,
        type: col.type,
        notnull: col.notnull === 1,
        pk: col.pk === 1
      }));
    }
    
    sandbox.close();
    res.json(schema);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

module.exports = router;