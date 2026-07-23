const express = require('express');
const { body, validationResult } = require('express-validator');
const pool = require('../config/db');
const { authRequired } = require('../middleware/auth');
const { requireMember } = require('../utils/projectAccess');
const { notifyUser } = require('../utils/notify');
const { emitToProject } = require('../sockets');

const router = express.Router();
router.use(authRequired);

async function fetchTaskWithJoins(taskId) {
  const { rows } = await pool.query(
    `SELECT t.*, u.name AS assignee_name, u.avatar_color AS assignee_color
     FROM tasks t LEFT JOIN users u ON u.id = t.assignee_id
     WHERE t.id = $1`,
    [taskId]
  );
  return rows[0];
}

// POST /api/tasks - create a task card inside a list
router.post(
  '/',
  [
    body('listId').notEmpty().withMessage('listId is required'),
    body('title').trim().isLength({ min: 1 }).withMessage('Task title is required'),
  ],
  async (req, res) => {
    const errors = validationResult(req);
    if (!errors.isEmpty()) return res.status(400).json({ error: errors.array()[0].msg });

    const { listId, title, description = '', assigneeId = null, priority = 'medium', dueDate = null } = req.body;

    const list = (await pool.query('SELECT * FROM lists WHERE id = $1', [listId])).rows[0];
    if (!list) return res.status(404).json({ error: 'List not found.' });
    await requireMember(list.project_id, req.user.id);

    const countResult = await pool.query('SELECT COUNT(*) FROM tasks WHERE list_id = $1', [listId]);
    const position = parseInt(countResult.rows[0].count, 10);

    const { rows } = await pool.query(
      `INSERT INTO tasks (list_id, project_id, title, description, assignee_id, created_by, priority, due_date, position)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9) RETURNING *`,
      [listId, list.project_id, title, description, assigneeId, req.user.id, priority, dueDate, position]
    );

    const task = await fetchTaskWithJoins(rows[0].id);
    emitToProject(list.project_id, 'task:created', task);

    if (assigneeId && assigneeId !== req.user.id) {
      await notifyUser({
        userId: assigneeId,
        type: 'task_assigned',
        content: `${req.user.name} assigned you to "${title}"`,
        projectId: list.project_id,
        taskId: task.id,
      });
    }

    res.status(201).json({ task });
  }
);

// PATCH /api/tasks/:taskId - update fields, move between lists, reassign
router.patch('/:taskId', async (req, res) => {
  const { taskId } = req.params;
  const existing = await pool.query('SELECT * FROM tasks WHERE id = $1', [taskId]);
  const current = existing.rows[0];
  if (!current) return res.status(404).json({ error: 'Task not found.' });
  await requireMember(current.project_id, req.user.id);

  const { title, description, assigneeId, priority, dueDate, listId, position } = req.body;

  const { rows } = await pool.query(
    `UPDATE tasks SET
       title = COALESCE($1, title),
       description = COALESCE($2, description),
       assignee_id = COALESCE($3, assignee_id),
       priority = COALESCE($4, priority),
       due_date = COALESCE($5, due_date),
       list_id = COALESCE($6, list_id),
       position = COALESCE($7, position),
       updated_at = NOW()
     WHERE id = $8 RETURNING *`,
    [title, description, assigneeId, priority, dueDate, listId, position, taskId]
  );

  const task = await fetchTaskWithJoins(rows[0].id);
  emitToProject(current.project_id, 'task:updated', task);

  const assigneeChanged = assigneeId && assigneeId !== current.assignee_id && assigneeId !== req.user.id;
  if (assigneeChanged) {
    await notifyUser({
      userId: assigneeId,
      type: 'task_assigned',
      content: `${req.user.name} assigned you to "${task.title}"`,
      projectId: current.project_id,
      taskId: task.id,
    });
  }

  res.json({ task });
});

// DELETE /api/tasks/:taskId
router.delete('/:taskId', async (req, res) => {
  const { taskId } = req.params;
  const current = (await pool.query('SELECT * FROM tasks WHERE id = $1', [taskId])).rows[0];
  if (!current) return res.status(404).json({ error: 'Task not found.' });
  await requireMember(current.project_id, req.user.id);

  await pool.query('DELETE FROM tasks WHERE id = $1', [taskId]);
  emitToProject(current.project_id, 'task:deleted', { id: taskId, listId: current.list_id });
  res.json({ success: true });
});

// GET /api/tasks/:taskId - single task detail (used to open task modal)
router.get('/:taskId', async (req, res) => {
  const { taskId } = req.params;
  const task = await fetchTaskWithJoins(taskId);
  if (!task) return res.status(404).json({ error: 'Task not found.' });
  await requireMember(task.project_id, req.user.id);
  res.json({ task });
});

module.exports = router;
