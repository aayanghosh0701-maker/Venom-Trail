// ── Config ──────────────────────────────────────────────────────────
const COLS = 24, ROWS = 24, CELL = 22;
const canvas = document.getElementById('game-canvas');
const ctx    = canvas.getContext('2d');
canvas.width  = COLS * CELL;
canvas.height = ROWS * CELL;

const SPEEDS = { slow: 140, normal: 95, fast: 60 };
let speedMode = 'slow';
let intervalMs = SPEEDS[speedMode];

// ── Sound Engine (Web Audio API — no files needed) ───────────────────
const AudioCtx = window.AudioContext || window.webkitAudioContext;
let audioCtx = null;
let muted = false;

function toggleMute() {
  muted = !muted;
  const btn = document.getElementById('btn-mute');
  btn.textContent = muted ? '🔇' : '🔊';
  btn.classList.toggle('active', !muted);
}

function getAudio() {
  if (muted) return null;
  if (!audioCtx) audioCtx = new AudioCtx();
  if (audioCtx.state === 'suspended') audioCtx.resume();
  return audioCtx;
}

function playEat() {
  const ac = getAudio(); if (!ac) return;
  const osc = ac.createOscillator();
  const gain = ac.createGain();
  osc.connect(gain); gain.connect(ac.destination);
  osc.type = 'square';
  osc.frequency.setValueAtTime(440, ac.currentTime);
  osc.frequency.exponentialRampToValueAtTime(880, ac.currentTime + 0.08);
  gain.gain.setValueAtTime(0.18, ac.currentTime);
  gain.gain.exponentialRampToValueAtTime(0.001, ac.currentTime + 0.15);
  osc.start(ac.currentTime);
  osc.stop(ac.currentTime + 0.15);
}

function playBonus() {
  const ac = getAudio(); if (!ac) return;
  const notes = [523, 659, 784, 1047]; // C5 E5 G5 C6 — major chord arp
  notes.forEach((freq, i) => {
    const osc  = ac.createOscillator();
    const gain = ac.createGain();
    osc.connect(gain); gain.connect(ac.destination);
    osc.type = 'sine';
    const t = ac.currentTime + i * 0.07;
    osc.frequency.setValueAtTime(freq, t);
    gain.gain.setValueAtTime(0.22, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + 0.18);
    osc.start(t);
    osc.stop(t + 0.18);
  });
}

function playLevelUp() {
  const ac = getAudio(); if (!ac) return;
  const notes = [392, 523, 659, 784, 1047];
  notes.forEach((freq, i) => {
    const osc  = ac.createOscillator();
    const gain = ac.createGain();
    osc.connect(gain); gain.connect(ac.destination);
    osc.type = 'triangle';
    const t = ac.currentTime + i * 0.09;
    osc.frequency.setValueAtTime(freq, t);
    gain.gain.setValueAtTime(0.2, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + 0.22);
    osc.start(t);
    osc.stop(t + 0.22);
  });
}

function playDie() {
  const ac = getAudio(); if (!ac) return;
  // Descending noise burst + low thud
  const bufSize = ac.sampleRate * 0.5;
  const buf  = ac.createBuffer(1, bufSize, ac.sampleRate);
  const data = buf.getChannelData(0);
  for (let i = 0; i < bufSize; i++) data[i] = (Math.random() * 2 - 1);
  const noise = ac.createBufferSource();
  noise.buffer = buf;
  const nGain = ac.createGain();
  const filter = ac.createBiquadFilter();
  filter.type = 'bandpass';
  filter.frequency.setValueAtTime(400, ac.currentTime);
  filter.frequency.exponentialRampToValueAtTime(80, ac.currentTime + 0.4);
  noise.connect(filter); filter.connect(nGain); nGain.connect(ac.destination);
  nGain.gain.setValueAtTime(0.4, ac.currentTime);
  nGain.gain.exponentialRampToValueAtTime(0.001, ac.currentTime + 0.5);
  noise.start(ac.currentTime);
  noise.stop(ac.currentTime + 0.5);

  // Low descending tone
  const osc  = ac.createOscillator();
  const gain = ac.createGain();
  osc.connect(gain); gain.connect(ac.destination);
  osc.type = 'sawtooth';
  osc.frequency.setValueAtTime(220, ac.currentTime);
  osc.frequency.exponentialRampToValueAtTime(55, ac.currentTime + 0.5);
  gain.gain.setValueAtTime(0.25, ac.currentTime);
  gain.gain.exponentialRampToValueAtTime(0.001, ac.currentTime + 0.5);
  osc.start(ac.currentTime);
  osc.stop(ac.currentTime + 0.5);
}

function playMove() {
  const ac = getAudio(); if (!ac) return;
  const osc  = ac.createOscillator();
  const gain = ac.createGain();
  osc.connect(gain); gain.connect(ac.destination);
  osc.type = 'sine';
  osc.frequency.setValueAtTime(120, ac.currentTime);
  gain.gain.setValueAtTime(0.04, ac.currentTime);
  gain.gain.exponentialRampToValueAtTime(0.001, ac.currentTime + 0.04);
  osc.start(ac.currentTime);
  osc.stop(ac.currentTime + 0.04);
}

function playStart() {
  const ac = getAudio(); if (!ac) return;
  const notes = [262, 330, 392, 523];
  notes.forEach((freq, i) => {
    const osc  = ac.createOscillator();
    const gain = ac.createGain();
    osc.connect(gain); gain.connect(ac.destination);
    osc.type = 'square';
    const t = ac.currentTime + i * 0.1;
    osc.frequency.setValueAtTime(freq, t);
    gain.gain.setValueAtTime(0.12, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + 0.15);
    osc.start(t);
    osc.stop(t + 0.15);
  });
}

// ── State ────────────────────────────────────────────────────────────
let snake, dir, nextDir, food, bonusFood, score, best, level, gameLoop, running, paused;
let bonusTimer = 0;
let bonusSpawnCounter = 0;

best = parseInt(localStorage.getItem('snakeBest') || '0');
document.getElementById('best-display').textContent = best;

// ── Game init ────────────────────────────────────────────────────────
function startGame() {
  clearInterval(gameLoop);
  snake    = [{ x: 12, y: 12 }, { x: 11, y: 12 }, { x: 10, y: 12 }];
  dir      = { x: 1, y: 0 };
  nextDir  = { x: 1, y: 0 };
  score    = 0;
  level    = 1;
  bonusFood = null;
  bonusTimer = 0;
  bonusSpawnCounter = 0;
  running  = true;
  paused   = false;
  placeFood();
  updateHUD();
  hideOverlays();
  document.getElementById('canvas-wrap').style.animation = '';
  playStart();
  gameLoop = setInterval(tick, intervalMs);
}

// ── Food placement ───────────────────────────────────────────────────
function placeFood() {
  let pos;
  do {
    pos = { x: randInt(0, COLS - 1), y: randInt(0, ROWS - 1) };
  } while (snakeHas(pos) || (bonusFood && pos.x === bonusFood.x && pos.y === bonusFood.y));
  food = pos;
}

function placeBonusFood() {
  let pos;
  do {
    pos = { x: randInt(0, COLS - 1), y: randInt(0, ROWS - 1) };
  } while (snakeHas(pos) || (food && pos.x === food.x && pos.y === food.y));
  bonusFood = pos;
  bonusTimer = 60;
}

// ── Main tick ────────────────────────────────────────────────────────
function tick() {
  if (!running || paused) return;

  dir = { ...nextDir };
  const head = { x: snake[0].x + dir.x, y: snake[0].y + dir.y };

  // Wall collision
  if (head.x < 0 || head.x >= COLS || head.y < 0 || head.y >= ROWS) {
    return endGame();
  }
  // Self collision
  if (snakeHas(head)) return endGame();

  snake.unshift(head);

  // Regular food
  if (head.x === food.x && head.y === food.y) {
    score += 10 * level;
    bonusSpawnCounter++;
    placeFood();
    if (bonusSpawnCounter % 5 === 0) placeBonusFood();
    // Level up every 5 food eaten
    if (snake.length % 5 === 0) {
      level++;
      clearInterval(gameLoop);
      intervalMs = Math.max(SPEEDS[speedMode] - (level - 1) * 6, 40);
      gameLoop = setInterval(tick, intervalMs);
      playLevelUp();
    } else {
      playEat();
    }
    animateScorePop();
  }
  // Bonus food
  else if (bonusFood && head.x === bonusFood.x && head.y === bonusFood.y) {
    score += 50 * level;
    bonusFood = null;
    bonusTimer = 0;
    playBonus();
    animateScorePop();
  }
  else {
    snake.pop();
    playMove();
  }

  // Bonus timer countdown
  if (bonusFood) {
    bonusTimer--;
    if (bonusTimer <= 0) bonusFood = null;
  }

  updateHUD();
  draw();
}

// ── Draw ─────────────────────────────────────────────────────────────
function draw() {
  // Background
  ctx.fillStyle = '#070b14';
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  // Grid
  ctx.strokeStyle = 'rgba(26,42,74,0.5)';
  ctx.lineWidth = 0.5;
  for (let x = 0; x <= COLS; x++) {
    ctx.beginPath(); ctx.moveTo(x * CELL, 0); ctx.lineTo(x * CELL, canvas.height); ctx.stroke();
  }
  for (let y = 0; y <= ROWS; y++) {
    ctx.beginPath(); ctx.moveTo(0, y * CELL); ctx.lineTo(canvas.width, y * CELL); ctx.stroke();
  }

  // Snake body
  snake.forEach((seg, i) => {
    const isHead = i === 0;
    const t = 1 - i / snake.length;
    const alpha = 0.35 + t * 0.65;

    if (isHead) {
      ctx.shadowBlur  = 18;
      ctx.shadowColor = '#00ff88';
    } else {
      ctx.shadowBlur  = 8;
      ctx.shadowColor = `rgba(0,255,136,${alpha * 0.4})`;
    }

    const g = Math.round(204 + t * 51);
    const b = Math.round(102 - t * 50);
    ctx.fillStyle = `rgba(0,${g},${b},${alpha})`;

    const pad    = isHead ? 1 : 2;
    const radius = isHead ? 5 : 4;
    roundRect(ctx, seg.x * CELL + pad, seg.y * CELL + pad, CELL - pad * 2, CELL - pad * 2, radius);
    ctx.fill();

    // Head eyes
    if (isHead) {
      ctx.shadowBlur = 0;
      ctx.fillStyle = '#001a08';
      const ex = seg.x * CELL, ey = seg.y * CELL;
      if      (dir.x ===  1) { fillEye(ex+15, ey+5);  fillEye(ex+15, ey+14); }
      else if (dir.x === -1) { fillEye(ex+5,  ey+5);  fillEye(ex+5,  ey+14); }
      else if (dir.y === -1) { fillEye(ex+5,  ey+5);  fillEye(ex+14, ey+5);  }
      else                   { fillEye(ex+5,  ey+14); fillEye(ex+14, ey+14); }
    }
  });

  ctx.shadowBlur = 0;

  // Regular food
  drawFood(food, '#ff3355', '#ff6677', 0);

  // Bonus food
  if (bonusFood) {
    drawFood(bonusFood, '#ffd700', '#ffec6e', 1);
    const urgency = bonusTimer / 60;
    ctx.strokeStyle = `rgba(255,215,0,${urgency})`;
    ctx.lineWidth = 2;
    ctx.shadowBlur  = 6;
    ctx.shadowColor = '#ffd700';
    ctx.beginPath();
    ctx.arc(
      bonusFood.x * CELL + CELL / 2,
      bonusFood.y * CELL + CELL / 2,
      CELL / 2 - 1,
      -Math.PI / 2,
      -Math.PI / 2 + urgency * Math.PI * 2
    );
    ctx.stroke();
    ctx.shadowBlur = 0;
  }
}

function fillEye(x, y) {
  ctx.beginPath();
  ctx.arc(x, y, 2.5, 0, Math.PI * 2);
  ctx.fill();
}

function drawFood(pos, color1, color2, type) {
  const cx    = pos.x * CELL + CELL / 2;
  const cy    = pos.y * CELL + CELL / 2;
  const pulse = Math.sin(Date.now() / 300) * 1.5;
  const r     = (type === 1 ? 6 : 5) + pulse * 0.5;

  ctx.shadowBlur  = 16 + pulse;
  ctx.shadowColor = color1;

  const grad = ctx.createRadialGradient(cx - 1, cy - 1, 1, cx, cy, r + 2);
  grad.addColorStop(0, color2);
  grad.addColorStop(1, color1);
  ctx.fillStyle = grad;

  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = 'rgba(255,255,255,0.5)';
  ctx.beginPath();
  ctx.arc(cx - 1.5, cy - 1.5, r * 0.3, 0, Math.PI * 2);
  ctx.fill();

  ctx.shadowBlur = 0;
}

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + w - r, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + r);
  ctx.lineTo(x + w, y + h - r);
  ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  ctx.lineTo(x + r, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - r);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
}

// ── Game Over ────────────────────────────────────────────────────────
function endGame() {
  running = false;
  clearInterval(gameLoop);
  playDie();

  if (score > best) {
    best = score;
    localStorage.setItem('snakeBest', best);
    document.getElementById('best-display').textContent = best;
    document.getElementById('new-best-msg').style.display = 'block';
  } else {
    document.getElementById('new-best-msg').style.display = 'none';
  }

  document.getElementById('final-score-display').textContent = 'SCORE: ' + score;
  document.getElementById('overlay-gameover').classList.remove('hidden');
  document.getElementById('canvas-wrap').style.animation = 'flashRed 0.3s ease 3';
}

// ── HUD ──────────────────────────────────────────────────────────────
function updateHUD() {
  document.getElementById('score-display').textContent  = score;
  document.getElementById('level-display').textContent  = level;
  document.getElementById('length-display').textContent = snake.length;
}

function animateScorePop() {
  const el = document.getElementById('score-display');
  el.classList.remove('score-pop');
  void el.offsetWidth;
  el.classList.add('score-pop');
}

// ── Overlays ─────────────────────────────────────────────────────────
function hideOverlays() {
  document.getElementById('overlay-start').classList.add('hidden');
  document.getElementById('overlay-gameover').classList.add('hidden');
  document.getElementById('overlay-pause').classList.add('hidden');
}

// ── Keyboard input ───────────────────────────────────────────────────
document.addEventListener('keydown', e => {
  switch (e.key) {
    case 'ArrowUp':    case 'w': case 'W': if (dir.y === 0) nextDir = { x: 0, y: -1 }; e.preventDefault(); break;
    case 'ArrowDown':  case 's': case 'S': if (dir.y === 0) nextDir = { x: 0, y:  1 }; e.preventDefault(); break;
    case 'ArrowLeft':  case 'a': case 'A': if (dir.x === 0) nextDir = { x:-1, y:  0 }; e.preventDefault(); break;
    case 'ArrowRight': case 'd': case 'D': if (dir.x === 0) nextDir = { x: 1, y:  0 }; e.preventDefault(); break;
    case 'p': case 'P': togglePause(); break;
    case ' ': togglePause(); e.preventDefault(); break;
    case 'r': case 'R': startGame(); break;
  }
});

function togglePause() {
  if (!running) return;
  paused = !paused;
  if (paused) {
    document.getElementById('overlay-pause').classList.remove('hidden');
  } else {
    document.getElementById('overlay-pause').classList.add('hidden');
  }
}

// ── Mobile D-Pad ─────────────────────────────────────────────────────
function mobileDir(d) {
  if (!running || paused) { startGame(); return; }
  if (d === 'UP'    && dir.y === 0) nextDir = { x: 0, y: -1 };
  if (d === 'DOWN'  && dir.y === 0) nextDir = { x: 0, y:  1 };
  if (d === 'LEFT'  && dir.x === 0) nextDir = { x:-1, y:  0 };
  if (d === 'RIGHT' && dir.x === 0) nextDir = { x: 1, y:  0 };
}

// ── Speed control ────────────────────────────────────────────────────
function setSpeed(s) {
  speedMode = s;
  ['slow', 'normal', 'fast'].forEach(id => {
    document.getElementById('btn-' + id).classList.toggle('active', id === s);
  });
  if (running && !paused) {
    clearInterval(gameLoop);
    intervalMs = Math.max(SPEEDS[speedMode] - (level - 1) * 6, 40);
    gameLoop = setInterval(tick, intervalMs);
  } else {
    intervalMs = SPEEDS[speedMode];
  }
}

// ── Helpers ──────────────────────────────────────────────────────────
function snakeHas(pos) {
  return snake.some(s => s.x === pos.x && s.y === pos.y);
}
function randInt(min, max) {
  return Math.floor(Math.random() * (max - min + 1)) + min;
}

// ── Initial draw (before game starts) ────────────────────────────────
(function initDraw() {
  ctx.fillStyle = '#070b14';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.strokeStyle = 'rgba(26,42,74,0.5)';
  ctx.lineWidth = 0.5;
  for (let x = 0; x <= COLS; x++) {
    ctx.beginPath(); ctx.moveTo(x * CELL, 0); ctx.lineTo(x * CELL, canvas.height); ctx.stroke();
  }
  for (let y = 0; y <= ROWS; y++) {
    ctx.beginPath(); ctx.moveTo(0, y * CELL); ctx.lineTo(canvas.width, y * CELL); ctx.stroke();
  }
})();
