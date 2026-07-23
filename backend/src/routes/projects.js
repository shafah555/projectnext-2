const express = require('express');
const { body, validationResult } = require('express-validator');
const pool = require('../config/db');
const { authRequired } = require('../middleware/auth');
const { requireMember, getMembership } = require('../utils/projectAccess');
const { notifyUser } = require('../utils/notify');
const { emitToProject } = require('../sockets');

const router = express.Router();
router.use(authRequired);

// GET /api/projects - list all projects the current user belongs to
router.get('/', async (req, res) => {
  const { rows } = await pool.query(
    `SELECT p.*, pm.role,
        (SELECT COUNT(*) FROM project_members WHERE project_id = p.id) AS member_count,
        (SELECT COUNT(*) FROM tasks WHERE project_id = p.id) AS task_count
     FROM projects p
     JOIN project_members pm ON pm.project_id = p.id
     WHERE pm.user_id = $1
     ORDER BY p.updated_at DESC`,
    [req.user.id]
  );
  res.json({ projects: rows });
});

// POST /api/projects - create a new project (creator becomes owner + gets 3 default lists)
router.post(
  '/',
  [body('name').trim().isLength({ min: 1 }).withMessage('Project name is required')],
  async (req, res) => {
    const errors = validationResult(req);
    if (!errors.isEmpty()) return res.status(400).json({ error: errors.array()[0].msg });

    const { name, description = '' } = req.body;
    const client = await pool.connect();
    try {
      await client.query('BEGIN');

      const projectResult = await client.query(
        `INSERT INTO projects (name, description, owner_id) VALUES ($1, $2, $3) RETURNING *`,
        [name, description, req.user.id]
      );
      const project = projectResult.rows[0];

      await client.query(
        `INSERT INTO project_members (project_id, user_id, role) VALUES ($1, $2, 'owner')`,
        [project.id, req.user.id]
      );

      const defaultLists = ['To Do', 'In Progress', 'Done'];
      for (let i = 0; i < defaultLists.length; i++) {
        await client.query(
          `INSERT INTO lists (project_id, title, position) VALUES ($1, $2, $3)`,
          [project.id, defaultLists[i], i]
        );
      }

      await client.query('COMMIT');
      res.status(201).json({ project });
    } catch (err) {
      await client.query('ROLLBACK');
      throw err;
    } finally {
      client.release();
    }
  }
);

// GET /api/projects/:id - full project detail: lists, tasks, members
router.get('/:id', async (req, res) => {
  const { id } = req.params;
  await requireMember(id, req.user.id);

  const project = (await pool.query('SELECT * FROM projects WHERE id = $1', [id])).rows[0];
  if (!project) return res.status(404).json({ error: 'Project not found.' });

  const members = (
    await pool.query(
      `SELECT u.id, u.name, u.email, u.avatar_color, pm.role
       FROM project_members pm JOIN users u ON u.id = pm.user_id
       WHERE pm.project_id = $1 ORDER BY pm.joined_at ASC`,
      [id]
    )
  ).rows;

  const lists = (
    await pool.query('SELECT * FROM lists WHERE project_id = $1 ORDER BY position ASC', [id])
  ).rows;

  const tasks = (
    await pool.query(
      `SELECT t.*, u.name AS assignee_name, u.avatar_color AS assignee_color
       FROM tasks t LEFT JOIN users u ON u.id = t.assignee_id
       WHERE t.project_id = $1 ORDER BY t.position ASC`,
      [id]
    )
  ).rows;

  res.json({ project, members, lists, tasks });
});

// PATCH /api/projects/:id - update project name/description (owner/admin only)
router.patch('/:id', async (req, res) => {
  const { id } = req.params;
  const membership = await requireMember(id, req.user.id);
  if (!['owner', 'admin'].includes(membership.role)) {
    return res.status(403).json({ error: 'Only the owner or admins can edit this project.' });
  }

  const { name, description } = req.body;
  const { rows } = await pool.query(
    `UPDATE projects SET name = COALESCE($1, name), description = COALESCE($2, description),
     updated_at = NOW() WHERE id = $3 RETURNING *`,
    [name, description, id]
  );
  emitToProject(id, 'project:updated', rows[0]);
  res.json({ project: rows[0] });
});

// DELETE /api/projects/:id - owner only
router.delete('/:id', async (req, res) => {
  const { id } = req.params;
  const project = (await pool.query('SELECT * FROM projects WHERE id = $1', [id])).rows[0];
  if (!project) return res.status(404).json({ error: 'Project not found.' });
  if (project.owner_id !== req.user.id) {
    return res.status(403).json({ error: 'Only the project owner can delete this project.' });
  }
  await pool.query('DELETE FROM projects WHERE id = $1', [id]);
  emitToProject(id, 'project:deleted', { id });
  res.json({ success: true });
});

// POST /api/projects/:id/members - invite a member by email
router.post(
  '/:id/members',
  [body('email').isEmail().withMessage('Valid email is required')],
  async (req, res) => {
    const { id } = req.params;
    const membership = await requireMember(id, req.user.id);
    if (!['owner', 'admin'].includes(membership.role)) {
      return res.status(403).json({ error: 'Only the owner or admins can invite members.' });
    }

    const errors = validationResult(req);
    if (!errors.isEmpty()) return res.status(400).json({ error: errors.array()[0].msg });

    const { email } = req.body;
    const userResult = await pool.query('SELECT * FROM users WHERE email = $1', [email]);
    const invitee = userResult.rows[0];
    if (!invitee) {
      return res.status(404).json({ error: 'No user found with that email address.' });
    }

    const already = await getMembership(id, invitee.id);
    if (already) {
      return res.status(409).json({ error: 'This user is already a member of the project.' });
    }

    await pool.query(
      `INSERT INTO project_members (project_id, user_id, role) VALUES ($1, $2, 'member')`,
      [id, invitee.id]
    );

    const project = (await pool.query('SELECT * FROM projects WHERE id = $1', [id])).rows[0];

    await notifyUser({
      userId: invitee.id,
      type: 'project_invite',
      content: `${req.user.name} added you to the project "${project.name}"`,
      projectId: id,
    });

    emitToProject(id, 'member:added', {
      id: invitee.id,
      name: invitee.name,
      email: invitee.email,
      avatar_color: invitee.avatar_color,
      role: 'member',
    });

    res.status(201).json({
      member: { id: invitee.id, name: invitee.name, email: invitee.email, role: 'member' },
    });
  }
);

// DELETE /api/projects/:id/members/:userId - remove a member (owner/admin only)
router.delete('/:id/members/:userId', async (req, res) => {
  const { id, userId } = req.params;
  const membership = await requireMember(id, req.user.id);
  if (!['owner', 'admin'].includes(membership.role) && req.user.id !== userId) {
    return res.status(403).json({ error: 'You do not have permission to remove this member.' });
  }
  await pool.query('DELETE FROM project_members WHERE project_id = $1 AND user_id = $2', [id, userId]);
  emitToProject(id, 'member:removed', { userId });
  res.json({ success: true });
});

// ----- LISTS (board columns) -----

// POST /api/projects/:id/lists - create a new list/column
router.post(
  '/:id/lists',
  [body('title').trim().isLength({ min: 1 }).withMessage('List title is required')],
  async (req, res) => {
    const { id } = req.params;
    await requireMember(id, req.user.id);

    const errors = validationResult(req);
    if (!errors.isEmpty()) return res.status(400).json({ error: errors.array()[0].msg });

    const { title } = req.body;
    const countResult = await pool.query('SELECT COUNT(*) FROM lists WHERE project_id = $1', [id]);
    const position = parseInt(countResult.rows[0].count, 10);

    const { rows } = await pool.query(
      `INSERT INTO lists (project_id, title, position) VALUES ($1, $2, $3) RETURNING *`,
      [id, title, position]
    );

    emitToProject(id, 'list:created', rows[0]);
    res.status(201).json({ list: rows[0] });
  }
);

// PATCH /api/lists/:listId - rename or reposition a list
router.patch('/lists/:listId', async (req, res) => {
  const { listId } = req.params;
  const { title, position } = req.body;

  const list = (await pool.query('SELECT * FROM lists WHERE id = $1', [listId])).rows[0];
  if (!list) return res.status(404).json({ error: 'List not found.' });
  await requireMember(list.project_id, req.user.id);

  const { rows } = await pool.query(
    `UPDATE lists SET title = COALESCE($1, title), position = COALESCE($2, position) WHERE id = $3 RETURNING *`,
    [title, position, listId]
  );
  emitToProject(list.project_id, 'list:updated', rows[0]);
  res.json({ list: rows[0] });
});

// DELETE /api/lists/:listId
router.delete('/lists/:listId', async (req, res) => {
  const { listId } = req.params;
  const list = (await pool.query('SELECT * FROM lists WHERE id = $1', [listId])).rows[0];
  if (!list) return res.status(404).json({ error: 'List not found.' });
  await requireMember(list.project_id, req.user.id);

  await pool.query('DELETE FROM lists WHERE id = $1', [listId]);
  emitToProject(list.project_id, 'list:deleted', { id: listId });
  res.json({ success: true });
});

module.exports = router;
