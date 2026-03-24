const express = require('express');
const router = express.Router();
const { db } = require('../db/database');
const { v4: uuidv4 } = require('uuid');

// Get all challenges
router.get('/', (req, res) => {
  const challenges = db.prepare(`
    SELECT id, title, description, time_limit_minutes, created_at
    FROM challenges ORDER BY created_at DESC
  `).all();
  res.json(challenges);
});

// Get single challenge
router.get('/:id', (req, res) => {
  const challenge = db.prepare(`
    SELECT * FROM challenges WHERE id = ?
  `).get(req.params.id);
  
  if (!challenge) {
    return res.status(404).json({ error: 'Challenge not found' });
  }
  res.json(challenge);
});

// Create challenge
router.post('/', (req, res) => {
  const { title, description, initial_sql, solution_sql, time_limit_minutes } = req.body;
  
  if (!title || !description || !solution_sql) {
    return res.status(400).json({ error: 'Title, description, and solution_sql required' });
  }

  const id = 'ch-' + uuidv4().slice(0, 8);
  
  db.prepare(`
    INSERT INTO challenges (id, title, description, initial_sql, solution_sql, time_limit_minutes)
    VALUES (?, ?, ?, ?, ?, ?)
  `).run(id, title, description, initial_sql || '', solution_sql, time_limit_minutes || 30);

  const challenge = db.prepare('SELECT * FROM challenges WHERE id = ?').get(id);
  res.status(201).json(challenge);
});

// Update challenge
router.put('/:id', (req, res) => {
  const { title, description, initial_sql, solution_sql, time_limit_minutes } = req.body;
  
  const existing = db.prepare('SELECT * FROM challenges WHERE id = ?').get(req.params.id);
  if (!existing) {
    return res.status(404).json({ error: 'Challenge not found' });
  }

  db.prepare(`
    UPDATE challenges 
    SET title = ?, description = ?, initial_sql = ?, solution_sql = ?, time_limit_minutes = ?
    WHERE id = ?
  `).run(
    title || existing.title,
    description || existing.description,
    initial_sql ?? existing.initial_sql,
    solution_sql ?? existing.solution_sql,
    time_limit_minutes ?? existing.time_limit_minutes,
    req.params.id
  );

  const challenge = db.prepare('SELECT * FROM challenges WHERE id = ?').get(req.params.id);
  res.json(challenge);
});

// Delete challenge
router.delete('/:id', (req, res) => {
  const result = db.prepare('DELETE FROM challenges WHERE id = ?').run(req.params.id);
  if (result.changes === 0) {
    return res.status(404).json({ error: 'Challenge not found' });
  }
  res.json({ success: true });
});

module.exports = router;