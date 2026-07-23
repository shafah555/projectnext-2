const jwt = require('jsonwebtoken');

let ioInstance = null;

function initSocket(io) {
  ioInstance = io;

  // Authenticate socket connections using the JWT sent from the client
  io.use((socket, next) => {
    const token = socket.handshake.auth?.token;
    if (!token) return next(new Error('Authentication token missing'));
    try {
      const decoded = jwt.verify(token, process.env.JWT_SECRET);
      socket.user = decoded;
      next();
    } catch (err) {
      next(new Error('Invalid authentication token'));
    }
  });

  io.on('connection', (socket) => {
    // Every user gets a personal room for direct notifications
    socket.join(`user:${socket.user.id}`);

    socket.on('project:join', (projectId) => {
      socket.join(`project:${projectId}`);
    });

    socket.on('project:leave', (projectId) => {
      socket.leave(`project:${projectId}`);
    });

    socket.on('disconnect', () => {
      // no-op, cleanup handled automatically by socket.io
    });
  });
}

function getIO() {
  if (!ioInstance) throw new Error('Socket.io has not been initialized yet.');
  return ioInstance;
}

// Broadcast an update to everyone viewing a given project's board
function emitToProject(projectId, event, payload) {
  if (!ioInstance) return;
  ioInstance.to(`project:${projectId}`).emit(event, payload);
}

// Send a private event/notification to one specific user
function emitToUser(userId, event, payload) {
  if (!ioInstance) return;
  ioInstance.to(`user:${userId}`).emit(event, payload);
}

module.exports = { initSocket, getIO, emitToProject, emitToUser };
