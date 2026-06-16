/**
 * LAB-7 — Escape Room VR  |  lab7-escape-room.js
 * ─────────────────────────────────────────────────
 * FIXES vs v1:
 *   - Componente lab7-interact registrado ANTES del parseo HTML (sin DOMContentLoaded)
 *   - cursor con rayOrigin:entity (no :mouse) → compatible con look-controls
 *   - WASD habilitado en el HTML; el JS sólo maneja lógica de juego
 *   - handleBoard usa prompt() como fallback desktop (reemplazable por UI VR)
 *
 * Puzzles:
 *   Terminal   → dígito 7   (pared derecha)
 *   Microscopio→ dígito 4   (pared izquierda)
 *   Tubos C+D  → dígito 3   (pared fondo)
 *   Pizarrón   → dígito 5   (X + 3 = 8)
 * Código final: 7-4-3-5
 */

// ══════════════════════════════════════════════════════════════
//  ESTADO GLOBAL DEL JUEGO
// ══════════════════════════════════════════════════════════════
const Game = {
  started:       false,
  over:          false,
  timerSeconds:  300,
  timerInterval: null,
  cluesFound:    [false, false, false, false],
  digits:        ['_', '_', '_', '_'],
  tubeState:     { a:false, b:false, c:false, d:false, e:false },
  boardSolved:   false,

  CLUE_MAP:      { terminal:0, microscope:1, tube:2, board:3 },
  DIGIT:         { 0:'7', 1:'4', 2:'3', 3:'5' },
  CORRECT_TUBES: { a:false, b:false, c:true, d:true, e:false },
};

// ══════════════════════════════════════════════════════════════
//  COMPONENTE A-FRAME: lab7-interact
//  DEBE registrarse ANTES de que A-Frame parsee la escena.
//  Por eso está aquí arriba y el script NO tiene defer en el HTML.
// ══════════════════════════════════════════════════════════════
AFRAME.registerComponent('lab7-interact', {
  init () {
    // Click (desktop) y triggerdown (VR controller)
    this.el.addEventListener('click',        () => this._fire());
    this.el.addEventListener('triggerdown',  () => this._fire());

    // Highlight visual al hacer hover con el cursor
    this.el.addEventListener('mouseenter', () => {
      this.el.setAttribute('material');
    });
    this.el.addEventListener('mouseleave', () => {
      this.el.setAttribute('material');
    });
  },

  _fire () {
    if (!Game.started || Game.over) return;
    const puzzle = this.el.dataset.puzzle;
    if (!puzzle) return;

    switch (puzzle) {
      case 'terminal':   handleTerminal();               break;
      case 'microscope': handleMicroscope();             break;
      case 'tube':       handleTube(this.el.dataset.tube); break;
      case 'board':      handleBoard();                  break;
      case 'exit':       handleExitSubmit();             break;
    }
  },
});

// ══════════════════════════════════════════════════════════════
//  COMPONENTE: lab7-scene-init
//  Se llama cuando la escena A-Frame termina de cargar.
//  Adjunta lab7-interact a todos los .interactable.
// ══════════════════════════════════════════════════════════════
AFRAME.registerComponent('lab7-scene-init', {
  init () {
    const attachInteractables = () => {
      const els = document.querySelectorAll('.interactable');
      els.forEach(el => {
        if (!el.components['lab7-interact']) {
          el.setAttribute('lab7-interact', '');
        }
      });
      console.log('[LAB-7] Interactables registrados:', els.length);
    };

    if (this.el.hasLoaded) {
      attachInteractables();
    } else {
      this.el.addEventListener('loaded', attachInteractables);
    }
  },
});

// ══════════════════════════════════════════════════════════════
//  DOM READY — loading screen + arranque
// ══════════════════════════════════════════════════════════════
const LOAD_MSGS = [
  'CARGANDO ENTORNO...',
  'INICIALIZANDO SENSORES...',
  'CALIBRANDO PROTOCOLO VR...',
  'LISTO. AGUARDANDO ENTRADA.',
];

function init() {
  // Adjuntar lab7-scene-init a la escena
  const scene = document.getElementById('main-scene');
  if (scene) scene.setAttribute('lab7-scene-init', '');

  // Secuencia de loading
  const statusEl = document.getElementById('loading-status');
  const enterBtn  = document.getElementById('enter-btn');
  let idx = 0;

  const tick = () => {
    if (idx < LOAD_MSGS.length - 1) {
      statusEl.textContent = LOAD_MSGS[idx++];
      setTimeout(tick, 500 + Math.random() * 250);
    } else {
      statusEl.textContent = LOAD_MSGS[LOAD_MSGS.length - 1];
      enterBtn.style.display = 'block';
    }
  };
  setTimeout(tick, 2200);

  // Botón ENTRAR EN VR
  enterBtn.addEventListener('click', () => {
    const screen = document.getElementById('loading-screen');
    screen.classList.add('hidden');
    setTimeout(() => {
      screen.style.display = 'none';
      document.getElementById('hud').style.display = 'block';
      startGame();
    }, 850);
  });
};
if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', init);
} else {
  init(); // el DOM ya estaba listo cuando se ejecutó el script
}
// ══════════════════════════════════════════════════════════════
//  TIMER
// ══════════════════════════════════════════════════════════════
function startGame () {
   Game.started = true;
  Game.timerInterval = setInterval(tickTimer, 1000);
  startAmbientAnimations();
}
function startAmbientAnimations() {
  // Cartel de salida pulsante
  const exitSign = document.querySelector('#exit-area a-plane');
  let exitIntensity = 0.4;
  let exitDir = 1;
  setInterval(() => {
    exitIntensity += 0.02 * exitDir;
    if (exitIntensity >= 1.3) exitDir = -1;
    if (exitIntensity <= 0.4) exitDir = 1;
    if (exitSign) exitSign.setAttribute('material', `color:#042143; shader:flat`);
  }, 30);

  // Lente del microscopio
  const lens = document.getElementById('micro-lens');
  let lensIntensity = 0.5;
  let lensDir = 1;
  setInterval(() => {
    lensIntensity += 0.015 * lensDir;
    if (lensIntensity >= 1.5) lensDir = -1;
    if (lensIntensity <= 0.5) lensDir = 1;
    if (lens) lens.setAttribute('material', `color:#3DE1FD; shader:flat`);
  }, 30);

  // Luz verde del rack
  const rackLight = document.querySelector('#exit-light');
  let rackOpacity = 0.2;
  let rackDir = 1;
  setInterval(() => {
    rackOpacity += 0.015 * rackDir;
    if (rackOpacity >= 0.85) rackDir = -1;
    if (rackOpacity <= 0.2)  rackDir = 1;
    const rackEl = document.querySelector('[position="4.82 1.2 1.5"] a-box:nth-child(3)');
    if (rackEl) rackEl.setAttribute('material', `color:#39FF14; shader:flat; opacity:${rackOpacity}; transparent:true`);
  }, 30);
}
function tickTimer () {
  if (Game.over) return;
  Game.timerSeconds = Math.max(0, Game.timerSeconds - 1);
  updateTimerHUD();
  if (Game.timerSeconds === 0) {
    Game.over = true;
    clearInterval(Game.timerInterval);
    showTimeoutScreen();
  }
}

function updateTimerHUD () {
  const el = document.getElementById('hud-timer');
  const m  = Math.floor(Game.timerSeconds / 60);
  const s  = Game.timerSeconds % 60;
  el.textContent = `${String(m).padStart(2,'0')}:${String(s).padStart(2,'0')}`;
  el.classList.remove('warning', 'danger');
  if      (Game.timerSeconds <= 30) el.classList.add('danger');
  else if (Game.timerSeconds <= 60) el.classList.add('warning');
}

function showTimeoutScreen () {
  const vs = document.getElementById('victory-screen');
  document.getElementById('victory-time').textContent = 'TIEMPO AGOTADO';
  document.querySelector('.victory-title').textContent = 'CONTENCIÓN FALLIDA';
  document.querySelector('.victory-title').style.color = '#FF3A3A';
  vs.classList.add('show');
}

// ══════════════════════════════════════════════════════════════
//  PISTAS
// ══════════════════════════════════════════════════════════════
function resolveClue (puzzleId) {
  const idx = Game.CLUE_MAP[puzzleId];
  if (Game.cluesFound[idx]) return;

  Game.cluesFound[idx] = true;
  const digit = Game.DIGIT[idx];

  // Primer slot vacío
  const emptySlot = Game.digits.indexOf('_');
  if (emptySlot !== -1) {
    Game.digits[emptySlot] = digit;
    updateCodePanel();
  }

  document.getElementById(`dot-${idx}`).classList.add('found');
  showToast(`✓ DÍGITO ${digit} ENCONTRADO`);

  if (Game.cluesFound.every(Boolean)) {
    setTimeout(() => showToast('¡TODOS LOS DÍGITOS — IR A LA SALIDA!', 3500), 2200);
  }
}

function updateCodePanel () {
  Game.digits.forEach((d, i) => {
    const el = document.getElementById(`slot-text-${i}`);
    if (el) el.setAttribute('value', d);
  });
}

// ══════════════════════════════════════════════════════════════
//  TOAST
// ══════════════════════════════════════════════════════════════
let _toastTimer = null;
function showToast (msg, duration = 2200) {
  const toast = document.getElementById('hud-toast');
  toast.textContent = msg;
  toast.classList.add('show');
  clearTimeout(_toastTimer);
  _toastTimer = setTimeout(() => toast.classList.remove('show'), duration);
}

// ══════════════════════════════════════════════════════════════
//  HANDLERS DE PUZZLES
// ══════════════════════════════════════════════════════════════

// ── 1. TERMINAL ───────────────────────────────────────────────
function handleTerminal () {
  if (Game.cluesFound[0]) { showToast('TERMINAL: DÍGITO 7 YA REGISTRADO'); return; }

  const screen = document.getElementById('terminal-screen');
  const hint   = document.getElementById('terminal-hint');

  // Flash de confirmación
screen.setAttribute('material', 1);
setTimeout(() => screen.setAttribute('material', 0.5), 500);

  if (hint) hint.setAttribute('value', '✓ LOG LEÍDO');

  resolveClue('terminal');
}

// ── 2. MICROSCOPIO ────────────────────────────────────────────
function handleMicroscope () {
  if (Game.cluesFound[1]) { showToast('MICROSCOPIO: MUESTRA #4 YA ANALIZADA'); return; }

  // Actualizar label
  const label = document.getElementById('microscope-interact');
  if (label) {
    const txt = label.querySelector('a-text');
    if (txt) txt.setAttribute('value', 'MUESTRA #4  ✓ ANALIZADA');
  }

  resolveClue('microscope');
}

// ── 3. TUBOS ──────────────────────────────────────────────────
function handleTube (tube) {
  if (Game.cluesFound[2]) { showToast('PANEL: SECUENCIA YA COMPLETADA'); return; }
  if (!tube) return;

  Game.tubeState[tube] = !Game.tubeState[tube];

  const fill = document.getElementById(`tube-${tube}-fill`);
  const btn  = document.getElementById(`tube-btn-${tube}`);

  if (Game.tubeState[tube]) {
    if (fill) {
      fill.setAttribute('material', 'color', '#3DE1FD');
      fill.setAttribute('material', 1.4);
    }
    if (btn) btn.setAttribute('material', 0.9);
  } else {
    if (fill) {
      fill.setAttribute('material', 'color', '#733E86');
      fill.setAttribute('material', 0.7);
    }
    if (btn) btn.setAttribute('material', 0.3);
  }

  // Verificar secuencia
  const allCorrect = Object.keys(Game.CORRECT_TUBES).every(
    k => !!Game.tubeState[k] === Game.CORRECT_TUBES[k]
  );

  if (allCorrect) {
    const hint = document.getElementById('tube-hint');
    if (hint) {
      hint.setAttribute('value', '✓ SECUENCIA CIAN CORRECTA — DÍGITO: 3');
      hint.setAttribute('color', '#39FF14');
    }
    resolveClue('tube');
  }
}

// ── 4. PIZARRÓN ───────────────────────────────────────────────
function handleBoard () {
  if (Game.boardSolved) { showToast('ECUACIÓN YA RESUELTA: X = 5'); return; }

  const answer = window.prompt('X + 3 = 8\n\n¿Cuánto vale X?', '');
  if (answer === null) return;

  if (answer.trim() === '5') {
    Game.boardSolved = true;
    const txt = document.getElementById('board-input-text');
    if (txt) txt.setAttribute('value', 'X = 5  ✓');

   const boardFace = document.getElementById('board-answer');
if (boardFace) boardFace.setAttribute('material', 0.5);

    resolveClue('board');
  } else {
    showToast('RESPUESTA INCORRECTA — INTENTÁ DE NUEVO');

    const panel = document.getElementById('board-answer');
    if (panel) {
      panel.setAttribute('material', 'emissiveIntensity', 0.8);
      setTimeout(() => panel.setAttribute('material', 'emissiveIntensity', 0.12), 600);
    }
  }
}

// ── 5. SALIDA ─────────────────────────────────────────────────
function handleExitSubmit () {
  if (Game.over) return;

  const entered = Game.digits.join('');

  if (entered.includes('_')) {
    showToast('FALTAN PISTAS — COMPLETÁ LOS 4 DÍGITOS');
    return;
  }

  if (entered === '7435') {
    triggerVictory();
  } else {
    showToast(`CÓDIGO ${entered} INCORRECTO`);
    const statusEl = document.getElementById('exit-status');
    if (statusEl) {
      statusEl.setAttribute('value', '✗ ACCESO DENEGADO');
      statusEl.setAttribute('color', '#FF3A3A');
      setTimeout(() => statusEl.setAttribute('value', ''), 2000);
    }
  }
}

// ══════════════════════════════════════════════════════════════
//  VICTORIA
// ══════════════════════════════════════════════════════════════
function triggerVictory () {
  Game.over = true;
  clearInterval(Game.timerInterval);

  // Animación de apertura de puerta
  const door = document.getElementById('door-panel');
  if (door) {
    door.setAttribute('animation__slide', {
      property: 'position',
      to: { x: 1.1, y: 1.15, z: 0.06 },
      dur: 1100, easing: 'easeInOutQuad',
    });
    door.setAttribute('animation__fade', {
      property: 'material.opacity',
      from: 1, to: 0, dur: 1100,
    });
  }

  // Luz de salida a cyan
  const exitLight = document.getElementById('exit-light');
  if (exitLight) {
    exitLight.setAttribute('color', '#3DE1FD');
    exitLight.setAttribute('intensity', '4');
  }

  // Pantalla de victoria
  const elapsed = 300 - Game.timerSeconds;
  const m = Math.floor(elapsed / 60);
  const s = elapsed % 60;
  setTimeout(() => {
    document.getElementById('victory-time').textContent =
      `TIEMPO: ${String(m).padStart(2,'0')}:${String(s).padStart(2,'0')}`;
    document.getElementById('victory-screen').classList.add('show');
  }, 1300);
}