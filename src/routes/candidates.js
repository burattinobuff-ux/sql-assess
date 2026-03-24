const express = require('express');
const router = express.Router();
const { db } = require('../db/database');
const { v4: uuidv4 } = require('uuid');

// Get all candidates
router.get('/', (req, res) => {
  const candidates = db.prepare(`
    SELECT c.*, 
      (SELECT COUNT(*) FROM assessments WHERE candidate_id = c.id) as assessment_count
    FROM candidates c 
    ORDER BY c.created_at DESC
  `).all();
  res.json(candidates);
});

// Get single candidate with assessments
router.get('/:id', (req, res) => {
  const candidate = db.prepare('SELECT * FROM candidates WHERE id = ?').get(req.params.id);
  if (!candidate) {
    return res.status(404).json({ error: 'Candidate not found' });
  }
  
  const assessments = db.prepare(`
    SELECT a.*, ch.title as challenge_title, ch.description as challenge_description
    FROM assessments a
    JOIN challenges ch ON a.challenge_id = ch.id
    WHERE a.candidate_id = ?
    ORDER BY a.started_at DESC
  `).all(candidate.id);
  
  res.json({ ...candidate, assessments });
});

// Create candidate
router.post('/', (req, res) => {
  const { name, email } = req.body;
  
  if (!name || !email) {
    return res.status(400).json({ error: 'Name and email required' });
  }

  const existing = db.prepare('SELECT id FROM candidates WHERE email = ?').get(email);
  if (existing) {
    return res.status(409).json({ error: 'Candidate with this email already exists' });
  }

  const id = 'cand-' + uuidv4().slice(0, 8);
  
  db.prepare('INSERT INTO candidates (id, name, email) VALUES (?, ?, ?)').run(id, name, email);
  
  const candidate = db.prepare('SELECT * FROM candidates WHERE id = ?').get(id);
  res.status(201).json(candidate);
});

// Delete candidate
router.delete('/:id', (req, res) => {
  // First delete their assessments
  db.prepare('DELETE FROM assessments WHERE candidate_id = ?').run(req.params.id);
  const result = db.prepare('DELETE FROM candidates WHERE id = ?').run(req.params.id);
  
  if (result.changes === 0) {
    return res.status(404).json({ error: 'Candidate not found' });
  }
  res.json({ success: true });
});

module.exports = router;