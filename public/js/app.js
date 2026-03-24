// SQL Assess - Frontend Application

const API = '';

// State
let currentAssessment = null;
let timerInterval = null;

// Initialize
document.addEventListener('DOMContentLoaded', () => {
  setupNavigation();
  loadDashboard();
});

// Navigation
function setupNavigation() {
  document.querySelectorAll('.nav-links a').forEach(link => {
    link.addEventListener('click', (e) => {
      e.preventDefault();
      const view = e.target.dataset.view;
      if (view) showView(view);
    });
  });
}

function showView(view) {
  // Update nav
  document.querySelectorAll('.nav-links a').forEach(link => {
    link.classList.toggle('active', link.dataset.view === view);
  });
  
  // Update views
  document.querySelectorAll('.view').forEach(v => v.classList.remove('active'));
  document.getElementById(`${view}-view`).classList.add('active');
  
  // Load data
  switch(view) {
    case 'dashboard': loadDashboard(); break;
    case 'challenges': loadChallenges(); break;
    case 'candidates': loadCandidates(); break;
    case 'assessments': loadAssessments(); break;
  }
}

// Dashboard
async function loadDashboard() {
  try {
    const [challenges, candidates, assessments] = await Promise.all([
      fetchAPI('/api/challenges'),
      fetchAPI('/api/candidates'),
      fetchAPI('/api/assessments')
    ]);
    
    document.getElementById('stat-challenges').textContent = challenges.length;
    document.getElementById('stat-candidates').textContent = candidates.length;
    document.getElementById('stat-assessments').textContent = assessments.length;
    document.getElementById('stat-completed').textContent = 
      assessments.filter(a => a.status === 'completed').length;
    
    // Recent assessments
    const tbody = document.querySelector('#recent-assessments tbody');
    if (assessments.length === 0) {
      tbody.innerHTML = '<tr><td colspan="5" class="empty-state">No assessments yet</td></tr>';
    } else {
      tbody.innerHTML = assessments.slice(0, 5).map(a => `
        <tr>
          <td>${a.candidate_name}</td>
          <td>${a.challenge_title}</td>
          <td><span class="status status-${a.status}">${a.status}</span></td>
          <td>${a.score !== null ? a.score + '%' : '-'}</td>
          <td>${formatDate(a.started_at)}</td>
        </tr>
      `).join('');
    }
  } catch(err) {
    console.error('Dashboard load error:', err);
  }
}

// Challenges
async function loadChallenges() {
  const challenges = await fetchAPI('/api/challenges');
  const container = document.getElementById('challenges-list');
  
  if (challenges.length === 0) {
    container.innerHTML = '<div class="empty-state">No challenges yet</div>';
    return;
  }
  
  container.innerHTML = challenges.map(ch => `
    <div class="card">
      <div class="card-title">${ch.title}</div>
      <p class="card-meta">${ch.description.slice(0, 100)}...</p>
      <p class="card-meta">⏱ ${ch.time_limit_minutes} min</p>
    </div>
  `).join('');
}

// Candidates
async function loadCandidates() {
  const candidates = await fetchAPI('/api/candidates');
  const tbody = document.querySelector('#candidates-table tbody');
  
  if (candidates.length === 0) {
    tbody.innerHTML = '<tr><td colspan="5" class="empty-state">No candidates yet</td></tr>';
    return;
  }
  
  tbody.innerHTML = candidates.map(c => `
    <tr>
      <td>${c.name}</td>
      <td>${c.email}</td>
      <td>${c.assessment_count} assessment(s)</td>
      <td>${formatDate(c.created_at)}</td>
      <td>
        <button class="btn btn-danger btn-small" onclick="deleteCandidate('${c.id}')">Delete</button>
      </td>
    </tr>
  `).join('');
}

// Assessments
async function loadAssessments() {
  const assessments = await fetchAPI('/api/assessments');
  const tbody = document.querySelector('#assessments-table tbody');
  
  if (assessments.length === 0) {
    tbody.innerHTML = '<tr><td colspan="6" class="empty-state">No assessments yet</td></tr>';
    return;
  }
  
  tbody.innerHTML = assessments.map(a => `
    <tr>
      <td>${a.candidate_name}<br><small>${a.candidate_email}</small></td>
      <td>${a.challenge_title}</td>
      <td><span class="status status-${a.status}">${a.status}</span></td>
      <td class="score ${getScoreClass(a.score)}">${a.score !== null ? a.score + '%' : '-'}</td>
      <td>${formatDate(a.started_at)}</td>
      <td>
        ${a.status === 'pending' ? `<button class="btn btn-primary btn-small" onclick="startAssessment('${a.id}')">Start</button>` : ''}
        ${a.status === 'in_progress' ? `<button class="btn btn-secondary btn-small" onclick="takeAssessment('${a.id}')">Continue</button>` : ''}
        ${a.status === 'completed' ? `<button class="btn btn-secondary btn-small" onclick="viewAssessment('${a.id}')">View</button>` : ''}
      </td>
    </tr>
  `).join('');
}

// Assessment execution
async function takeAssessment(id) {
  currentAssessment = await fetchAPI(`/api/assessments/${id}`);
  
  document.getElementById('assessment-title').textContent = currentAssessment.challenge_title;
  document.getElementById('challenge-description').textContent = currentAssessment.challenge_description;
  document.getElementById('sql-editor').value = currentAssessment.candidate_sql || currentAssessment.initial_sql || '';
  
  // Load schema
  const schema = await fetchAPI('/api/query/schema');
  displaySchema(schema);
  
  // Start timer
  startTimer(currentAssessment.time_limit_minutes);
  
  showView('assessment');
}

function startTimer(minutes) {
  let remaining = minutes * 60;
  
  if (timerInterval) clearInterval(timerInterval);
  
  updateTimerDisplay(remaining);
  
  timerInterval = setInterval(() => {
    remaining--;
    updateTimerDisplay(remaining);
    
    if (remaining <= 0) {
      clearInterval(timerInterval);
      submitAssessment();
    }
  }, 1000);
}

function updateTimerDisplay(seconds) {
  const mins = Math.floor(seconds / 60);
  const secs = seconds % 60;
  document.getElementById('assessment-timer').textContent = 
    `${mins.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}`;
}

async function runQuery() {
  const sql = document.getElementById('sql-editor').value;
  const resultsDiv = document.getElementById('query-results');
  
  if (!sql.trim()) {
    resultsDiv.innerHTML = '<div class="error-message">Enter a SQL query</div>';
    return;
  }
  
  resultsDiv.innerHTML = 'Running query...';
  
  try {
    const result = await fetchAPI('/api/query/execute', 'POST', { sql });
    
    if (!result.success) {
      resultsDiv.innerHTML = `<div class="error-message">${result.error}</div>`;
      return;
    }
    
    if (result.rowCount === 0) {
      resultsDiv.innerHTML = '<div class="empty-state">No results</div>';
      return;
    }
    
    // Build table
    let html = '<table><thead><tr>';
    result.columns.forEach(col => {
      html += `<th>${col}</th>`;
    });
    html += '</tr></thead><tbody>';
    
    result.rows.forEach(row => {
      html += '<tr>';
      result.columns.forEach(col => {
        html += `<td>${row[col]}</td>`;
      });
      html += '</tr>';
    });
    html += '</tbody></table>';
    
    html += `<div style="margin-top: 0.5rem; color: var(--text-muted)">${result.rowCount} row(s)</div>`;
    
    resultsDiv.innerHTML = html;
  } catch(err) {
    resultsDiv.innerHTML = `<div class="error-message">${err.message}</div>`;
  }
}

async function submitAssessment() {
  if (!currentAssessment) return;
  
  const sql = document.getElementById('sql-editor').value;
  
  try {
    await fetchAPI(`/api/assessments/${currentAssessment.id}/submit`, 'POST', { candidate_sql: sql });
    
    if (timerInterval) clearInterval(timerInterval);
    currentAssessment = null;
    
    alert('Assessment submitted!');
    showView('assessments');
    loadAssessments();
  } catch(err) {
    alert('Error submitting: ' + err.message);
  }
}

async function viewAssessment(id) {
  const assessment = await fetchAPI(`/api/assessments/${id}`);
  
  document.getElementById('modal-title').textContent = 'Assessment Results';
  document.getElementById('modal-body').innerHTML = `
    <div class="form-group">
      <label>Candidate</label>
      <p>${assessment.candidate_name} (${assessment.candidate_email})</p>
    </div>
    <div class="form-group">
      <label>Challenge</label>
      <p>${assessment.challenge_title}</p>
    </div>
    <div class="form-group">
      <label>Score</label>
      <p class="score ${getScoreClass(assessment.score)}" style="font-size: 1.5rem">${assessment.score}%</p>
    </div>
    <div class="form-group">
      <label>Submitted SQL</label>
      <pre style="background: var(--bg); padding: 1rem; border-radius: 6px; overflow-x: auto">${assessment.candidate_sql}</pre>
    </div>
    <div class="form-group">
      <label>Solution</label>
      <pre style="background: var(--bg); padding: 1rem; border-radius: 6px; overflow-x: auto">${assessment.solution_sql}</pre>
    </div>
  `;
  
  document.getElementById('modal').classList.add('active');
}

// Schema display
function displaySchema(schema) {
  let html = '';
  for (const [table, cols] of Object.entries(schema)) {
    html += `\n📋 ${table}\n`;
    cols.forEach(c => {
      html += `  - ${c.name} (${c.type})${c.pk ? ' PK' : ''}\n`;
    });
  }
  document.getElementById('schema-info').textContent = html || 'No schema';
}

// Modal helpers
function showCreateCandidate() {
  document.getElementById('modal-title').textContent = 'New Candidate';
  document.getElementById('modal-body').innerHTML = `
    <form onsubmit="createCandidate(event)">
      <div class="form-group">
        <label>Name</label>
        <input type="text" name="name" required>
      </div>
      <div class="form-group">
        <label>Email</label>
        <input type="email" name="email" required>
      </div>
      <div class="form-actions">
        <button type="button" class="btn btn-secondary" onclick="closeModal()">Cancel</button>
        <button type="submit" class="btn btn-primary">Create</button>
      </div>
    </form>
  `;
  document.getElementById('modal').classList.add('active');
}

async function createCandidate(e) {
  e.preventDefault();
  const form = e.target;
  const data = {
    name: form.name.value,
    email: form.email.value
  };
  
  try {
    await fetchAPI('/api/candidates', 'POST', data);
    closeModal();
    showView('candidates');
  } catch(err) {
    alert(err.message);
  }
}

function showCreateChallenge() {
  document.getElementById('modal-title').textContent = 'New Challenge';
  document.getElementById('modal-body').innerHTML = `
    <form onsubmit="createChallenge(event)">
      <div class="form-group">
        <label>Title</label>
        <input type="text" name="title" required>
      </div>
      <div class="form-group">
        <label>Description</label>
        <textarea name="description" required></textarea>
      </div>
      <div class="form-group">
        <label>Initial SQL (optional)</label>
        <textarea name="initial_sql" placeholder="-- Starting code for candidate"></textarea>
      </div>
      <div class="form-group">
        <label>Solution SQL</label>
        <textarea name="solution_sql" required placeholder="SELECT * FROM users"></textarea>
      </div>
      <div class="form-group">
        <label>Time Limit (minutes)</label>
        <input type="number" name="time_limit_minutes" value="30" min="5">
      </div>
      <div class="form-actions">
        <button type="button" class="btn btn-secondary" onclick="closeModal()">Cancel</button>
        <button type="submit" class="btn btn-primary">Create</button>
      </div>
    </form>
  `;
  document.getElementById('modal').classList.add('active');
}

async function createChallenge(e) {
  e.preventDefault();
  const form = e.target;
  const data = {
    title: form.title.value,
    description: form.description.value,
    initial_sql: form.initial_sql.value,
    solution_sql: form.solution_sql.value,
    time_limit_minutes: parseInt(form.time_limit_minutes.value)
  };
  
  try {
    await fetchAPI('/api/challenges', 'POST', data);
    closeModal();
    showView('challenges');
  } catch(err) {
    alert(err.message);
  }
}

async function showCreateAssessment() {
  const [candidates, challenges] = await Promise.all([
    fetchAPI('/api/candidates'),
    fetchAPI('/api/challenges')
  ]);
  
  if (candidates.length === 0 || challenges.length === 0) {
    alert('Need at least one candidate and one challenge to create an assessment');
    return;
  }
  
  document.getElementById('modal-title').textContent = 'New Assessment';
  document.getElementById('modal-body').innerHTML = `
    <form onsubmit="createAssessment(event)">
      <div class="form-group">
        <label>Candidate</label>
        <select name="candidate_id" required>
          ${candidates.map(c => `<option value="${c.id}">${c.name}</option>`).join('')}
        </select>
      </div>
      <div class="form-group">
        <label>Challenge</label>
        <select name="challenge_id" required>
          ${challenges.map(ch => `<option value="${ch.id}">${ch.title}</option>`).join('')}
        </select>
      </div>
      <div class="form-actions">
        <button type="button" class="btn btn-secondary" onclick="closeModal()">Cancel</button>
        <button type="submit" class="btn btn-primary">Create</button>
      </div>
    </form>
  `;
  document.getElementById('modal').classList.add('active');
}

async function createAssessment(e) {
  e.preventDefault();
  const form = e.target;
  const data = {
    candidate_id: form.candidate_id.value,
    challenge_id: form.challenge_id.value
  };
  
  try {
    await fetchAPI('/api/assessments', 'POST', data);
    closeModal();
    showView('assessments');
  } catch(err) {
    alert(err.message);
  }
}

async function startAssessment(id) {
  try {
    await fetchAPI(`/api/assessments/${id}/start`, 'POST');
    showView('assessments');
    loadAssessments();
  } catch(err) {
    alert(err.message);
  }
}

async function deleteCandidate(id) {
  if (!confirm('Delete this candidate and all their assessments?')) return;
  
  try {
    await fetchAPI(`/api/candidates/${id}`, 'DELETE');
    showView('candidates');
  } catch(err) {
    alert(err.message);
  }
}

function closeModal() {
  document.getElementById('modal').classList.remove('active');
}

// Utilities
async function fetchAPI(endpoint, method = 'GET', body = null) {
  const options = { method };
  if (body) {
    options.headers = { 'Content-Type': 'application/json' };
    options.body = JSON.stringify(body);
  }
  
  const res = await fetch(API + endpoint, options);
  const data = await res.json();
  
  if (!res.ok) {
    throw new Error(data.error || 'API error');
  }
  
  return data;
}

function formatDate(dateStr) {
  if (!dateStr) return '-';
  return new Date(dateStr).toLocaleDateString();
}

function getScoreClass(score) {
  if (score === null) return '';
  if (score >= 80) return 'score-high';
  if (score >= 50) return 'score-mid';
  return 'score-low';
}

// Close modal on outside click
document.getElementById('modal').addEventListener('click', (e) => {
  if (e.target.id === 'modal') closeModal();
});