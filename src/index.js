const express = require('express');
const compression = require('compression');
const path = require('path');
const { initDatabase } = require('./db/database');

const app = express();
const PORT = process.env.PORT || 3000;

// Middleware
app.use(compression());
app.use(express.json());
app.use(express.urlencoded({ extended: true }));
app.use(express.static(path.join(__dirname, '../public')));

// Initialize database
initDatabase();

// Routes
app.use('/api/challenges', require('./routes/challenges'));
app.use('/api/candidates', require('./routes/candidates'));
app.use('/api/assessments', require('./routes/assessments'));
app.use('/api/query', require('./routes/query'));

// Serve SPA for all other routes
app.get('*', (req, res) => {
  res.sendFile(path.join(__dirname, '../public/index.html'));
});

// Error handler
app.use((err, req, res, next) => {
  console.error(err.stack);
  res.status(500).json({ error: 'Internal server error' });
});

app.listen(PORT, () => {
  console.log(`🎯 SQL Assess running at http://localhost:${PORT}`);
});

module.exports = app;