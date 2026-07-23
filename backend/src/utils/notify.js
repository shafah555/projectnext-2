const pool = require('../config/db');
const { emitToUser } = require('../sockets');

// Creates a notification row in the DB and pushes it in real-time via WebSocket
async function notifyUser({ userId, type, content, projectId = null, taskId = null }) {
  const { rows } = await pool.query(
    `INSERT INTO notifications (user_id, type, content, project_id, task_id)
     VALUES ($1, $2, $3, $4, $5) RETURNING *`,
    [userId, type, content, projectId, taskId]
  );
  const notification = rows[0];
  emitToUser(userId, 'notification:new', notification);
  return notification;
}

module.exports = { notifyUser };
