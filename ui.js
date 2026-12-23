const statusEl = document.getElementById('status');
const turnPillEl = document.getElementById('turnPill');
const turnDotEl = document.getElementById('turnDot');
const rollBtn = document.getElementById('rollBtn');
const undoBtn = document.getElementById('undoBtn');
const newGameBtn = document.getElementById('newGameBtn');
const modeSelect = document.getElementById('modeSelect');
const diceLeftEl = document.getElementById('diceLeft');
const diceRightEl = document.getElementById('diceRight');
const startOverlayEl = document.getElementById('startOverlay');
const startModeSelect = document.getElementById('startModeSelect');
const startGameBtn = document.getElementById('startGameBtn');

function playerLabel(player) {
  if (player === 1) return "White";
  return modeSelect.value === 'ai' ? "Black (AI)" : "Black";
}

function showStartScreen() {
  if (isAnimating) return;
  state = createInitialState();
  state.phase = 'idle';
  turnHistory = [];
  selectedFrom = null;
  lastLandedPoint = null;
  startModeSelect.value = modeSelect.value;
  startOverlayEl.classList.remove('hidden');
  render();
}

async function startNewGame() {
  if (isAnimating) return;
  startOverlayEl.classList.add('hidden');
  state = createInitialState();
  turnHistory = [];
  selectedFrom = null;
  lastLandedPoint = null;

  let d1 = rollDie();
  let d2 = rollDie();
  while (d1 === d2) {
    d1 = rollDie();
    d2 = rollDie();
  }

  state.turn = d1 > d2 ? 1 : 2;
  state.phase = 'moving';
  statusEl.textContent = 'Rolling for first turn...';

  await animateDiceRoll(state.turn, [d1, d2]);

  setDice([d1, d2]);
  saveTurnSnapshot();
  render();

  statusEl.textContent = `${playerLabel(state.turn)} won opening roll (${d1}-${d2})`;

  if (state.turn === 2 && modeSelect.value === 'ai') {
    setTimeout(runAITurn, 950);
  }
}

startGameBtn.addEventListener('click', () => {
  modeSelect.value = startModeSelect.value;
  startNewGame();
});

newGameBtn.addEventListener('click', showStartScreen);

async function handleRollClick() {
  if (isAnimating || !state || state.phase !== 'rolling') return;
  if (state.turn === 2 && modeSelect.value === 'ai') return;

  const rolls = [rollDie(), rollDie()];
  statusEl.textContent = `${playerLabel(state.turn)} rolling...`;

  await animateDiceRoll(state.turn, rolls);

  setDice(rolls);
  state.phase = 'moving';
  selectedFrom = null;
  lastLandedPoint = null;
  saveTurnSnapshot();
  render();

  if (getLegalMoves(state, state.turn).length === 0) {
    setTimeout(checkTurnProgression, 1000);
  }
}

rollBtn.addEventListener('click', handleRollClick);
diceLeftEl.addEventListener('click', handleRollClick);
diceRightEl.addEventListener('click', handleRollClick);

undoBtn.addEventListener('click', () => {
  if (isAnimating) return;
  if (turnHistory.length > 1) {
    turnHistory.pop();
    state = JSON.parse(JSON.stringify(turnHistory[turnHistory.length - 1]));
    selectedFrom = null;
    lastLandedPoint = null;
    render();
  }
});

async function handlePointTap(pointIndex) {
  if (isAnimating || !state || state.phase !== 'moving') return;
  if (state.turn === 2 && modeSelect.value === 'ai') return;

  if (selectedFrom !== null) {
    const seqMap = getMoveSequencesFrom(state, state.turn, selectedFrom);
    if (seqMap.has(pointIndex)) {
      const steps = seqMap.get(pointIndex);
      pushMoveSnapshot();
      selectedFrom = null;
      await executeAnimatedSteps(steps, state.turn);
      checkTurnProgression();
      return;
    }
  }

  const allMoves = getLegalMoves(state, state.turn);
  const movesFromHere = allMoves.filter(m => m.from === pointIndex);
  if (movesFromHere.length > 0) {
    selectedFrom = (selectedFrom === pointIndex) ? null : pointIndex;
  } else {
    selectedFrom = null;
  }
  render();
}

function checkTurnProgression() {
  render();
  if (state.phase === 'gameover') {
    statusEl.textContent = `${playerLabel(state.turn)} wins!`;
    undoBtn.disabled = true;
    return;
  }

  const remainingMoves = getLegalMoves(state, state.turn);
  if (remainingMoves.length === 0) {
    const hadUnused = getAvailableDice(state).length > 0;
    const prevName = playerLabel(state.turn);

    setTimeout(async () => {
      state.turn = state.turn === 1 ? 2 : 1;
      state.dice = [];
      state.usedDice = [];
      selectedFrom = null;
      turnHistory = [];

      if (state.turn === 2 && modeSelect.value === 'ai') {
        state.phase = 'moving';
        const aiRolls = [rollDie(), rollDie()];
        statusEl.textContent = hadUnused
        ? `${prevName} blocked — Black (AI) rolling...`
        : `Black (AI) rolling...`;

        await animateDiceRoll(2, aiRolls);

        setDice(aiRolls);
        render();

        setTimeout(() => {
          if (getLegalMoves(state, 2).length === 0) {
            checkTurnProgression();
          } else {
            runAITurn();
          }
        }, 700);
      } else {
        state.phase = 'rolling';
        render();
        if (hadUnused) {
          statusEl.textContent = `${prevName} had no moves — ${playerLabel(state.turn)}: Roll Dice`;
        }
      }
    }, hadUnused ? 950 : 400);
  }
}
async function runAITurn() {
  if (isAnimating || !state || state.phase !== 'moving' || state.turn !== 2) return;

  const moves = getLegalMoves(state, 2);
  if (moves.length === 0) {
    checkTurnProgression();
    return;
  }

  let bestMove = moves[0];
  let bestScore = -Infinity;

  for (const move of moves) {
    let score = 0;
    const sim = JSON.parse(JSON.stringify(state));

    if (move.to >= 1 && move.to <= 24 && sim.points[move.to] === 1) score += 35;
    if (move.to === 26) score += 45;
    if (move.from === 0) score += 30;

    applyMove(sim, move, 2);

    if (move.to >= 1 && move.to <= 24 && sim.points[move.to] <= -2) score += 25;
    if (move.to >= 1 && move.to <= 24 && sim.points[move.to] === -1) score -= 18;
    if (move.from >= 1 && move.from <= 24 && sim.points[move.from] === -1) score -= 14;
    score += (move.to - move.from) * 0.6;

    if (score > bestScore) {
      bestScore = score;
      bestMove = move;
    }
  }

  await executeAnimatedSteps([bestMove], 2);

  if (state.phase === 'gameover') {
    checkTurnProgression();
  } else if (getLegalMoves(state, 2).length > 0) {
    setTimeout(runAITurn, 700);
  } else {
    checkTurnProgression();
  }
}

function renderCheckers(container, count, player, isSelected) {
  const absCount = Math.abs(count);
  const displayCount = Math.min(absCount, 5);
  for (let i = 0; i < displayCount; i++) {
    const c = document.createElement('div');
    c.className = `checker p${player}`;
    if (isSelected && i === displayCount - 1) c.classList.add('selected');
    if (absCount > 5 && i === displayCount - 1) c.textContent = absCount;
    container.appendChild(c);
  }
}

function createDieElement(value, player, rolling = false) {
  const die = document.createElement('div');
  die.className = player === 1 ? 'die' : 'die p2-die';

  const orientation = {
    1: [0, 0],
    2: [0, -90],
    3: [-90, 0],
    4: [90, 0],
    5: [0, 90],
    6: [0, 180]
  }[value];

  const cube = document.createElement('div');
  cube.className = 'die-cube';
  cube.style.transform = `rotateX(${orientation[0]}deg) rotateY(${orientation[1]}deg)`;
  cube.style.setProperty('--roll-x', `${720 + orientation[0]}deg`);
  cube.style.setProperty('--roll-y', `${720 + orientation[1]}deg`);
  cube.style.setProperty('--roll-z', '360deg');

  const faces = [
    ['front', 1], ['back', 6], ['right', 2],
    ['left', 5], ['top', 3], ['bottom', 4]
  ];
  const pipPositions = {
    1: [[2, 2]],
    2: [[1, 1], [3, 3]],
    3: [[1, 1], [2, 2], [3, 3]],
    4: [[1, 1], [1, 3], [3, 1], [3, 3]],
    5: [[1, 1], [1, 3], [2, 2], [3, 1], [3, 3]],
    6: [[1, 1], [2, 1], [3, 1], [1, 3], [2, 3], [3, 3]]
  };

  faces.forEach(([side, faceValue]) => {
    const face = document.createElement('div');
    face.className = `die-face ${side}`;
    pipPositions[faceValue].forEach(([row, column]) => {
      const pip = document.createElement('span');
      pip.className = 'die-pip';
      pip.style.gridRow = row;
      pip.style.gridColumn = column;
      face.appendChild(pip);
    });
    cube.appendChild(face);
  });

  if (rolling) {
    die.classList.add('rolling');
    cube.classList.add('rolling');
  }
  die.appendChild(cube);
  return die;
}

function renderBoardDice() {
  if (isAnimating) return;

  diceLeftEl.innerHTML = '';
  diceRightEl.innerHTML = '';
  diceLeftEl.classList.remove('clickable');
  diceRightEl.classList.remove('clickable');

  if (!state || state.phase === 'gameover' || state.phase === 'idle') return;

  const targetContainer = state.turn === 1 ? diceRightEl : diceLeftEl;

  if (state.phase === 'rolling') {
    targetContainer.classList.add('clickable');
    const prompt = document.createElement('div');
    prompt.className = 'prompt-pill';
    prompt.textContent = 'Roll Dice';
    targetContainer.appendChild(prompt);
    return;
  }

  const usedCopy = [...state.usedDice];
  state.dice.forEach(d => {
    const dieEl = createDieElement(d, state.turn);
    const usedIdx = usedCopy.indexOf(d);
    if (usedIdx !== -1) {
      dieEl.classList.add('used');
      usedCopy.splice(usedIdx, 1);
    }
    targetContainer.appendChild(dieEl);
  });
}

function renderQuadrant(elementId, indices, seqMap) {
  const el = document.getElementById(elementId);
  el.innerHTML = '';
  indices.forEach(idx => {
    const pt = document.createElement('div');
    pt.className = `point ${idx % 2 === 0 ? 'dark' : 'light'}`;
    pt.dataset.idx = idx;

    if (lastLandedPoint === idx) pt.classList.add('just-landed');

    if (seqMap.has(idx)) {
      pt.classList.add('valid');
    }

    const val = state.points[idx];
    if (val > 0) renderCheckers(pt, val, 1, selectedFrom === idx);
    if (val < 0) renderCheckers(pt, val, 2, selectedFrom === idx);

    pt.addEventListener('click', () => handlePointTap(idx));
    el.appendChild(pt);
  });
}

function render() {
  if (!state) return;

  const isHumanTurn = !(state.turn === 2 && modeSelect.value === 'ai');
  const canInteract = !isAnimating && state.phase === 'moving' && isHumanTurn;

  const seqMap = (canInteract && selectedFrom !== null)
  ? getMoveSequencesFrom(state, state.turn, selectedFrom)
  : new Map();

  renderQuadrant('topLeft', [13, 14, 15, 16, 17, 18], seqMap);
  renderQuadrant('topRight', [19, 20, 21, 22, 23, 24], seqMap);
  renderQuadrant('bottomLeft', [12, 11, 10, 9, 8, 7], seqMap);
  renderQuadrant('bottomRight', [6, 5, 4, 3, 2, 1], seqMap);

  const barP1 = document.getElementById('barP1');
  const barP2 = document.getElementById('barP2');
  barP1.innerHTML = '';
  barP2.innerHTML = '';
  if (state.bar1 > 0) renderCheckers(barP1, state.bar1, 1, selectedFrom === 25);
  if (state.bar2 > 0) renderCheckers(barP2, state.bar2, 2, selectedFrom === 0);
  barP1.onclick = () => handlePointTap(25);
  barP2.onclick = () => handlePointTap(0);

  const offP1 = document.getElementById('offP1');
  const offP2 = document.getElementById('offP2');
  const isPlaying = state.phase !== 'gameover' && state.phase !== 'idle';
  offP1.classList.toggle('valid', seqMap.has(-1));
  offP2.classList.toggle('valid', seqMap.has(26));
  offP1.classList.toggle('just-landed', lastLandedPoint === -1);
  offP2.classList.toggle('just-landed', lastLandedPoint === 26);
  offP1.classList.toggle('active-turn', state.turn === 1 && isPlaying);
  offP2.classList.toggle('active-turn', state.turn === 2 && isPlaying);

  document.getElementById('offCountP1').textContent = `${state.off1} / 15`;
  document.getElementById('offCountP2').textContent = `${state.off2} / 15`;
  document.getElementById('pipP1').textContent = `Pips: ${calculatePips(state, 1)}`;
  document.getElementById('pipP2').textContent = `Pips: ${calculatePips(state, 2)}`;
  offP1.onclick = () => handlePointTap(-1);
  offP2.onclick = () => handlePointTap(26);

  renderBoardDice();

  rollBtn.disabled = isAnimating || !(state.phase === 'rolling' && isHumanTurn);
  undoBtn.disabled = isAnimating || !(state.phase === 'moving' && turnHistory.length > 1 && isHumanTurn);

  turnDotEl.className = `turn-dot p${state.turn}`;
  turnPillEl.classList.toggle('p1-active', state.turn === 1 && isPlaying);
  turnPillEl.classList.toggle('p2-active', state.turn === 2 && isPlaying);

  if (state.phase === 'idle') {
    statusEl.textContent = 'Ready to Play';
  } else if (state.phase !== 'gameover' && !isAnimating) {
    const who = playerLabel(state.turn);
    if (state.phase === 'rolling') {
      statusEl.textContent = `${who}'s Turn — Roll Dice`;
    } else if (!isHumanTurn) {
      statusEl.textContent = `Black (AI) Moving...`;
    } else {
      statusEl.textContent = `${who}'s Turn — Move`;
    }
  }
}

showStartScreen();
