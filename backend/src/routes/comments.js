const express = require('express');
const { body, validationResult } = require('express-validator');
const pool = require('../config/db');
const { authRequired } = require('../middleware/auth');
const { requireMember } = require('../utils/projectAccess');
const { notifyUser } = require('../utils/notify');
const { emitToProject } = require('../sockets');

const router = express.Router();
router.use(authRequired);

// GET /api/tasks/:taskId/comments
router.get('/:taskId/comments', async (req, res) => {
  const { taskId } = req.params;
  const task = (await pool.query('SELECT * FROM tasks WHERE id = $1', [taskId])).rows[0];
  if (!task) return res.status(404).json({ error: 'Task not found.' });
  await requireMember(task.project_id, req.user.id);

  const { rows } = await pool.query(
    `SELECT c.*, u.name AS author_name, u.avatar_color AS author_color
     FROM comments c JOIN users u ON u.id = c.user_id
     WHERE c.task_id = $1 ORDER BY c.created_at ASC`,
    [taskId]
  );
  res.json({ comments: rows });
});

// POST /api/tasks/:taskId/comments
router.post(
  '/:taskId/comments',
  [body('content').trim().isLength({ min: 1 }).withMessage('Comment cannot be empty')],
  async (req, res) => {
    const { taskId } = req.params;
    const errors = validationResult(req);
    if (!errors.isEmpty()) return res.status(400).json({ error: errors.array()[0].msg });

    const task = (await pool.query('SELECT * FROM tasks WHERE id = $1', [taskId])).rows[0];
    if (!task) return res.status(404).json({ error: 'Task not found.' });
    await requireMember(task.project_id, req.user.id);

    const { content } = req.body;
    const { rows } = await pool.query(
      `INSERT INTO comments (task_id, user_id, content) VALUES ($1, $2, $3) RETURNING *`,
      [taskId, req.user.id, content]
    );

    const commentWithAuthor = {
      ...rows[0],
      author_name: req.user.name,
    };

    emitToProject(task.project_id, 'comment:created', { ...commentWithAuthor, taskId });

    // Notify the assignee (if it's not the commenter) that a new comment was posted
    if (task.assignee_id && task.assignee_id !== req.user.id) {
      await notifyUser({
        userId: task.assignee_id,
        type: 'comment_added',
        content: `${req.user.name} commented on "${task.title}"`,
        projectId: task.project_id,
        taskId: task.id,
      });
    }

    // Also notify the task creator if different from commenter and assignee
    if (task.created_by && task.created_by !== req.user.id && task.created_by !== task.assignee_id) {
      await notifyUser({
        userId: task.created_by,
        type: 'comment_added',
        content: `${req.user.name} commented on "${task.title}"`,
        projectId: task.project_id,
        taskId: task.id,
      });
    }

    res.status(201).json({ comment: commentWithAuthor });
  }
);

// DELETE /api/tasks/comments/:commentId
router.delete('/comments/:commentId', async (req, res) => {
  const { commentId } = req.params;
  const comment = (await pool.query('SELECT * FROM comments WHERE id = $1', [commentId])).rows[0];
  if (!comment) return res.status(404).json({ error: 'Comment not found.' });
  if (comment.user_id !== req.user.id) {
    return res.status(403).json({ error: 'You can only delete your own comments.' });
  }

  const task = (await pool.query('SELECT * FROM tasks WHERE id = $1', [comment.task_id])).rows[0];
  await pool.query('DELETE FROM comments WHERE id = $1', [commentId]);
  if (task) emitToProject(task.project_id, 'comment:deleted', { id: commentId, taskId: task.id });
  res.json({ success: true });
});

module.exports = router;
