(() => {
  // ---------- Room setup ----------
  const params = new URLSearchParams(location.search);
  let room = params.get('room');
  if (!room) {
    room = Math.random().toString(36).slice(2, 8);
    params.set('room', room);
    history.replaceState(null, '', `${location.pathname}?${params.toString()}`);
  }
  document.getElementById('roomId').textContent = room;

  // ---------- Canvas setup ----------
  const canvas = document.getElementById('board');
  const ctx = canvas.getContext('2d');
  let strokes = []; // full history, normalized coords, for redraw-on-resize

  function resizeCanvas() {
    const rect = canvas.getBoundingClientRect();
    const dpr = window.devicePixelRatio || 1;
    canvas.width = rect.width * dpr;
    canvas.height = rect.height * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    redrawAll();
  }
  window.addEventListener('resize', resizeCanvas);

  function drawSegment(stroke) {
    const rect = canvas.getBoundingClientRect();
    ctx.beginPath();
    ctx.moveTo(stroke.x0 * rect.width, stroke.y0 * rect.height);
    ctx.lineTo(stroke.x1 * rect.width, stroke.y1 * rect.height);
    ctx.strokeStyle = stroke.tool === 'erase' ? '#FFFFFF' : stroke.color;
    ctx.lineWidth = stroke.size;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.stroke();
  }

  function redrawAll() {
    const rect = canvas.getBoundingClientRect();
    ctx.clearRect(0, 0, rect.width, rect.height);
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, rect.width, rect.height);
    strokes.forEach(drawSegment);
  }

  // ---------- Tool state ----------
  const state = {
    color: '#14161B',
    size: 5,
    tool: 'pen', // 'pen' | 'erase'
    drawing: false,
    last: null,
  };

  const PALETTE = ['#14161B', '#E14C4C', '#F3722C', '#F9C74F', '#43AA8B', '#3355FF', '#9B5DE5', '#F15BB5'];
  const swatchWrap = document.getElementById('colorSwatches');
  PALETTE.forEach((c, i) => {
    const s = document.createElement('button');
    s.className = 'swatch' + (i === 0 ? ' active' : '');
    s.style.background = c;
    s.onclick = () => {
      state.color = c;
      state.tool = 'pen';
      document.querySelectorAll('.swatch').forEach(el => el.classList.remove('active'));
      s.classList.add('active');
      setActiveTool('pen');
    };
    swatchWrap.appendChild(s);
  });

  document.getElementById('colorPicker').oninput = (e) => {
    state.color = e.target.value;
    state.tool = 'pen';
    document.querySelectorAll('.swatch').forEach(el => el.classList.remove('active'));
    setActiveTool('pen');
  };

  const penBtn = document.getElementById('penTool');
  const eraserBtn = document.getElementById('eraserTool');
  function setActiveTool(tool) {
    state.tool = tool;
    penBtn.classList.toggle('active', tool === 'pen');
    eraserBtn.classList.toggle('active', tool === 'erase');
  }
  penBtn.onclick = () => setActiveTool('pen');
  eraserBtn.onclick = () => setActiveTool('erase');

  const sizeSlider = document.getElementById('sizeSlider');
  const sizeLabel = document.getElementById('sizeLabel');
  sizeSlider.oninput = (e) => {
    state.size = Number(e.target.value);
    sizeLabel.textContent = state.size + 'px';
  };

  document.getElementById('clearBtn').onclick = () => {
    strokes = [];
    redrawAll();
    socket.emit('clear');
  };

  document.getElementById('copyLink').onclick = () => {
    navigator.clipboard.writeText(location.href).then(showToast('Invite link copied'));
  };

  let toastTimer;
  function showToast(msg) {
    return () => {
      const t = document.getElementById('toast');
      t.textContent = msg;
      t.classList.add('show');
      clearTimeout(toastTimer);
      toastTimer = setTimeout(() => t.classList.remove('show'), 1800);
    };
  }

  // ---------- Pointer drawing ----------
  function getNormPos(e) {
    const rect = canvas.getBoundingClientRect();
    return {
      x: (e.clientX - rect.left) / rect.width,
      y: (e.clientY - rect.top) / rect.height,
    };
  }

  let lastCursorSent = 0;
  canvas.addEventListener('pointerdown', (e) => {
    canvas.setPointerCapture(e.pointerId);
    state.drawing = true;
    state.last = getNormPos(e);
  });

  canvas.addEventListener('pointermove', (e) => {
    const pos = getNormPos(e);

    // throttle cursor broadcast to ~20/sec
    const now = performance.now();
    if (now - lastCursorSent > 50) {
      socket.emit('cursor', pos);
      lastCursorSent = now;
    }

    if (!state.drawing || !state.last) return;
    const stroke = {
      x0: state.last.x, y0: state.last.y,
      x1: pos.x, y1: pos.y,
      color: state.color, size: state.size, tool: state.tool,
    };
    strokes.push(stroke);
    drawSegment(stroke);
    socket.emit('draw', stroke);
    state.last = pos;
  });

  function endStroke() { state.drawing = false; state.last = null; }
  canvas.addEventListener('pointerup', endStroke);
  canvas.addEventListener('pointerleave', endStroke);
  canvas.addEventListener('pointercancel', endStroke);

  // ---------- Socket.IO ----------
  const socket = io({ query: { room } });
  const cursorLayer = document.getElementById('cursorLayer');
  const remoteCursors = new Map(); // id -> element
  const userMeta = new Map();      // id -> {name,color}

  function renderAvatars(users) {
    const wrap = document.getElementById('avatars');
    wrap.innerHTML = '';
    users.slice(0, 5).forEach(u => {
      const el = document.createElement('div');
      el.className = 'avatar';
      el.style.background = u.color;
      el.title = u.name;
      el.textContent = u.name.split(' ').map(w => w[0]).join('');
      wrap.appendChild(el);
    });
  }

  socket.on('init', ({ self, board, users }) => {
    strokes = board;
    resizeCanvas();
    users.forEach(u => userMeta.set(u.id, u));
    renderAvatars(users);
    showToast(`You are "${self.name}"`)();
  });

  socket.on('user-joined', (u) => {
    userMeta.set(u.id, u);
    renderAvatars(Array.from(userMeta.values()));
    showToast(`${u.name} joined`)();
  });

  socket.on('user-left', (id) => {
    const u = userMeta.get(id);
    userMeta.delete(id);
    renderAvatars(Array.from(userMeta.values()));
    const el = remoteCursors.get(id);
    if (el) { el.remove(); remoteCursors.delete(id); }
    if (u) showToast(`${u.name} left`)();
  });

  socket.on('user-count', (n) => {
    document.getElementById('userCount').textContent = n + (n === 1 ? ' online' : ' online');
  });

  socket.on('draw', (stroke) => {
    strokes.push(stroke);
    drawSegment(stroke);
  });

  socket.on('clear', () => {
    strokes = [];
    redrawAll();
  });

  socket.on('cursor', ({ id, x, y }) => {
    const rect = canvas.getBoundingClientRect();
    const meta = userMeta.get(id);
    if (!meta) return;
    let el = remoteCursors.get(id);
    if (!el) {
      el = document.createElement('div');
      el.className = 'remote-cursor';
      el.innerHTML = `<div class="dot" style="background:${meta.color}"></div><div class="label" style="background:${meta.color}">${meta.name}</div>`;
      cursorLayer.appendChild(el);
      remoteCursors.set(id, el);
    }
    el.style.left = (x * rect.width) + 'px';
    el.style.top = (y * rect.height) + 'px';
  });

  // initial sizing before socket data arrives
  resizeCanvas();
})();
