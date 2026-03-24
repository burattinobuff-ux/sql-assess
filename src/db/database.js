const Database = require('better-sqlite3');
const path = require('path');
const fs = require('fs');

const dbPath = path.join(__dirname, '../../data/assess.db');
const dataDir = path.dirname(dbPath);

// Ensure data directory exists
if (!fs.existsSync(dataDir)) {
  fs.mkdirSync(dataDir, { recursive: true });
}

const db = new Database(dbPath);

// Enable WAL mode for better performance
db.pragma('journal_mode = WAL');

function initDatabase() {
  // Candidates table
  db.exec(`
    CREATE TABLE IF NOT EXISTS candidates (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      email TEXT NOT NULL UNIQUE,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    )
  `);

  // Challenges table
  db.exec(`
    CREATE TABLE IF NOT EXISTS challenges (
      id TEXT PRIMARY KEY,
      title TEXT NOT NULL,
      description TEXT NOT NULL,
      initial_sql TEXT,
      solution_sql TEXT NOT NULL,
      time_limit_minutes INTEGER DEFAULT 30,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    )
  `);

  // Assessments table
  db.exec(`
    CREATE TABLE IF NOT EXISTS assessments (
      id TEXT PRIMARY KEY,
      candidate_id TEXT NOT NULL,
      challenge_id TEXT NOT NULL,
      status TEXT DEFAULT 'pending',
      started_at DATETIME,
      submitted_at DATETIME,
      candidate_sql TEXT,
      score INTEGER,
      feedback TEXT,
      FOREIGN KEY (candidate_id) REFERENCES candidates(id),
      FOREIGN KEY (challenge_id) REFERENCES challenges(id)
    )
  `);

  // Seed sample challenges if none exist
  const count = db.prepare('SELECT COUNT(*) as cnt FROM challenges').get();
  if (count.cnt === 0) {
    seedChallenges();
  }

  console.log('✅ Database initialized');
}

function seedChallenges() {
  const challenges = [
    {
      id: 'ch-basic-select',
      title: 'Basic SELECT',
      description: 'Write a query to select all users from the users table.',
      initial_sql: '-- Write your SQL query below\nSELECT ',
      solution_sql: 'SELECT * FROM users',
      time_limit_minutes: 15
    },
    {
      id: 'ch-filter-users',
      title: 'Filter Users',
      description: 'Find all users whose email ends with "@gmail.com".',
      initial_sql: '-- Write your SQL query below\nSELECT ',
      solution_sql: "SELECT * FROM users WHERE email LIKE '%@gmail.com'",
      time_limit_minutes: 20
    },
    {
      id: 'ch-join-orders',
      title: 'Join Orders with Users',
      description: 'Write a query to get all orders with user names.',
      initial_sql: '-- Write your SQL query below\nSELECT ',
      solution_sql: `SELECT o.id, o.amount, u.name 
FROM orders o 
JOIN users u ON o.user_id = u.id`,
      time_limit_minutes: 25
    },
    {
      id: 'ch-aggregate-sales',
      title: 'Aggregate Sales Data',
      description: 'Calculate total revenue per user.',
      initial_sql: '-- Write your SQL query below\nSELECT ',
      solution_sql: `SELECT user_id, SUM(amount) as total_revenue 
FROM orders 
GROUP BY user_id`,
      time_limit_minutes: 30
    }
  ];

  const stmt = db.prepare(`
    INSERT INTO challenges (id, title, description, initial_sql, solution_sql, time_limit_minutes)
    VALUES (@id, @title, @description, @initial_sql, @solution_sql, @time_limit_minutes)
  `);

  for (const ch of challenges) {
    stmt.run(ch);
  }

  console.log('✅ Seeded sample challenges');
}

module.exports = { db, initDatabase };