const express = require('express');
const http = require('http');
const path = require('path');
const { Server } = require('socket.io');

const app = express();
const server = http.createServer(app);
const io = new Server(server, {
  cors: { origin: '*' },
});

app.use(express.static(path.join(__dirname, 'public')));

// ---- In-memory state (per room) ----
// A "room" is just a shared board id, e.g. ?room=team-standup
const boards = new Map();      // roomId -> array of strokes
const roomUsers = new Map();   // roomId -> Map(socketId -> {id,name,color})

function getBoard(room) {
  if (!boards.has(room)) boards.set(room, []);
  return boards.get(room);
}
function getUsers(room) {
  if (!roomUsers.has(room)) roomUsers.set(room, new Map());
  return roomUsers.get(room);
}

const ADJECTIVES = ['Swift', 'Bright', 'Calm', 'Bold', 'Quiet', 'Vivid', 'Sharp', 'Lucky', 'Amber', 'Cosmic'];
const ANIMALS = ['Fox', 'Otter', 'Falcon', 'Lynx', 'Heron', 'Panda', 'Wren', 'Puma', 'Owl', 'Hare'];
const USER_COLORS = ['#F94144', '#F3722C', '#F9C74F', '#90BE6D', '#43AA8B', '#577590', '#9B5DE5', '#F15BB5'];

const randomName = () =>
  `${ADJECTIVES[Math.floor(Math.random() * ADJECTIVES.length)]} ${ANIMALS[Math.floor(Math.random() * ANIMALS.length)]}`;
const randomColor = () => USER_COLORS[Math.floor(Math.random() * USER_COLORS.length)];

io.on('connection', (socket) => {
  const room = (socket.handshake.query.room || 'main').toString().slice(0, 64);
  socket.join(room);
  socket.data.room = room;

  const user = { id: socket.id, name: randomName(), color: randomColor() };
  getUsers(room).set(socket.id, user);

  // Send the new client everything it needs to catch up
  socket.emit('init', {
    self: user,
    board: getBoard(room),
    users: Array.from(getUsers(room).values()),
  });

  socket.to(room).emit('user-joined', user);
  io.to(room).emit('user-count', getUsers(room).size);

  // A stroke segment: { x0,y0,x1,y1 (0-1 normalized), color, size, tool }
  socket.on('draw', (stroke) => {
    if (!stroke || typeof stroke !== 'object') return;
    getBoard(room).push(stroke);
    socket.to(room).emit('draw', stroke);
  });

  // Live cursor position for "who's drawing where"
  socket.on('cursor', (pos) => {
    if (!pos || typeof pos !== 'object') return;
    socket.to(room).emit('cursor', { id: socket.id, x: pos.x, y: pos.y });
  });

  socket.on('clear', () => {
    boards.set(room, []);
    io.to(room).emit('clear');
  });

  socket.on('disconnect', () => {
    getUsers(room).delete(socket.id);
    socket.to(room).emit('user-left', socket.id);
    io.to(room).emit('user-count', getUsers(room).size);
  });
});

const PORT = process.env.PORT || 3000;
server.listen(PORT, () => {
  console.log(`Live whiteboard server running on http://localhost:${PORT}`);
});
