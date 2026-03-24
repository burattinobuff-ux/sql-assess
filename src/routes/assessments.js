const express = require('express');
const router = express.Router();
const { db } = require('../db/database');
const { v4: uuidv4 } = require('uuid');

// Get all assessments (with candidate and challenge info)
router.get('/', (req, res) => {
  const assessments = db.prepare(`
    SELECT a.*, c.name as candidate_name, c.email as candidate_email,
           ch.title as challenge_title
    FROM assessments a
    JOIN candidates c ON a.candidate_id = c.id
    JOIN challenges ch ON a.challenge_id = ch.id
    ORDER BY a.started_at DESC
  `).all();
  res.json(assessments);
});

// Get single assessment
router.get('/:id', (req, res) => {
  const assessment = db.prepare(`
    SELECT a.*, c.name as candidate_name, c.email as candidate_email,
           ch.title as challenge_title, ch.description as challenge_description,
           ch.initial_sql, ch.solution_sql
    FROM assessments a
    JOIN candidates c ON a.candidate_id = c.id
    JOIN challenges ch ON a.challenge_id = ch.id
    WHERE a.id = ?
  `).get(req.params.id);
  
  if (!assessment) {
    return res.status(404).json({ error: 'Assessment not found' });
  }
  res.json(assessment);
});

// Create/schedule assessment for a candidate
router.post('/', (req, res) => {
  const { candidate_id, challenge_id } = req.body;
  
  if (!candidate_id || !challenge_id) {
    return res.status(400).json({ error: 'candidate_id and challenge_id required' });
  }

  // Verify candidate exists
  const candidate = db.prepare('SELECT id FROM candidates WHERE id = ?').get(candidate_id);
  if (!candidate) {
    return res.status(404).json({ error: 'Candidate not found' });
  }

  // Verify challenge exists
  const challenge = db.prepare('SELECT id FROM challenges WHERE id = ?').get(challenge_id);
  if (!challenge) {
    return res.status(404).json({ error: 'Challenge not found' });
  }

  const id = 'ass-' + uuidv4().slice(0, 8);
  
  db.prepare(`
    INSERT INTO assessments (id, candidate_id, challenge_id, status)
    VALUES (?, ?, ?, 'pending')
  `).run(id, candidate_id, challenge_id);
  
  const assessment = db.prepare(`
    SELECT a.*, ch.title as challenge_title
    FROM assessments a
    JOIN challenges ch ON a.challenge_id = ch.id
    WHERE a.id = ?
  `).get(id);
  
  res.status(201).json(assessment);
});

// Start assessment
router.post('/:id/start', (req, res) => {
  const assessment = db.prepare('SELECT * FROM assessments WHERE id = ?').get(req.params.id);
  
  if (!assessment) {
    return res.status(404).json({ error: 'Assessment not found' });
  }
  
  if (assessment.status !== 'pending') {
    return res.status(400).json({ error: 'Assessment already started or completed' });
  }

  db.prepare(`
    UPDATE assessments SET status = 'in_progress', started_at = CURRENT_TIMESTAMP
    WHERE id = ?
  `).run(req.params.id);

  const updated = db.prepare(`
    SELECT a.*, ch.title, ch.description, ch.initial_sql, ch.time_limit_minutes
    FROM assessments a
    JOIN challenges ch ON a.challenge_id = ch.id
    WHERE a.id = ?
  `).get(req.params.id);

  res.json(updated);
});

// Submit assessment
router.post('/:id/submit', (req, res) => {
  const { candidate_sql } = req.body;
  
  const assessment = db.prepare('SELECT * FROM assessments WHERE id = ?').get(req.params.id);
  
  if (!assessment) {
    return res.status(404).json({ error: 'Assessment not found' });
  }
  
  if (assessment.status !== 'in_progress') {
    return res.status(400).json({ error: 'Assessment not in progress' });
  }

  // Get the solution for scoring
  const challenge = db.prepare('SELECT * FROM challenges WHERE id = ?').get(assessment.challenge_id);
  
  // Simple scoring: check if key elements from solution are in candidate's SQL
  const score = calculateScore(candidate_sql, challenge.solution_sql);
  
  db.prepare(`
    UPDATE assessments 
    SET status = 'completed', submitted_at = CURRENT_TIMESTAMP, candidate_sql = ?, score = ?
    WHERE id = ?
  `).run(candidate_sql, score, req.params.id);

  const updated = db.prepare(`
    SELECT a.*, ch.title as challenge_title, ch.solution_sql
    FROM assessments a
    JOIN challenges ch ON a.challenge_id = ch.id
    WHERE a.id = ?
  `).get(req.params.id);

  res.json(updated);
});

function calculateScore(candidateSql, solutionSql) {
  if (!candidateSql || !candidateSql.trim()) return 0;
  
  const candidate = candidateSql.toLowerCase().replace(/\s+/g, ' ').trim();
  const solution = solutionSql.toLowerCase().replace(/\s+/g, ' ').trim();
  
  // Check for exact match
  if (candidate === solution) return 100;
  
  // Extract key parts
  const solutionParts = solution.split(/\s+/);
  const candidateParts = candidate.split(/\s+/);
  
  // Check for table references
  const tableMatch = solution.includes('from') && candidate.includes('from');
  
  // Check for key SQL keywords
  const keywords = ['select', 'from', 'where', 'join', 'group by', 'order by', 'having', 'sum', 'count', 'avg'];
  let keywordScore = 0;
  let matchedKeywords = 0;
  
  for (const kw of keywords) {
    if (solution.includes(kw)) {
      matchedKeywords++;
      if (candidate.includes(kw)) {
        keywordScore++;
      }
    }
  }
  
  const keywordRatio = matchedKeywords > 0 ? (keywordScore / matchedKeywords) * 40 : 0;
  const tableScore = tableMatch ? 30 : 0;
  const exactMatch = candidate.includes(solutionParts.slice(1, -1).join(' ')) ? 30 : 0;
  
  return Math.min(100, Math.round(keywordScore > 0 ? keywordScore / matchedKeywords * 100 : 0));
}

module.exports = router;