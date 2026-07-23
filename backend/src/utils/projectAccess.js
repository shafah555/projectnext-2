const pool = require('../config/db');

// Returns the membership row (with role) if the user belongs to the project, else null
async function getMembership(projectId, userId) {
  const { rows } = await pool.query(
    'SELECT * FROM project_members WHERE project_id = $1 AND user_id = $2',
    [projectId, userId]
  );
  return rows[0] || null;
}

async function requireMember(projectId, userId) {
  const membership = await getMembership(projectId, userId);
  if (!membership) {
    const err = new Error('You are not a member of this project.');
    err.status = 403;
    throw err;
  }
  return membership;
}

module.exports = { getMembership, requireMember };
