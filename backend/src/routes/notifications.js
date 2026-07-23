const express = require('express');
const pool = require('../config/db');
const { authRequired } = require('../middleware/auth');

const router = express.Router();
router.use(authRequired);

// GET /api/notifications - latest notifications for the current user
router.get('/', async (req, res) => {
  const { rows } = await pool.query(
    `SELECT * FROM notifications WHERE user_id = $1 ORDER BY created_at DESC LIMIT 50`,
    [req.user.id]
  );
  res.json({ notifications: rows });
});

// PATCH /api/notifications/:id/read - mark one as read
router.patch('/:id/read', async (req, res) => {
  const { rows } = await pool.query(
    `UPDATE notifications SET is_read = TRUE WHERE id = $1 AND user_id = $2 RETURNING *`,
    [req.params.id, req.user.id]
  );
  if (!rows[0]) return res.status(404).json({ error: 'Notification not found.' });
  res.json({ notification: rows[0] });
});

// PATCH /api/notifications/read-all
router.patch('/read-all', async (req, res) => {
  await pool.query(`UPDATE notifications SET is_read = TRUE WHERE user_id = $1`, [req.user.id]);
  res.json({ success: true });
});

module.exports = router;
