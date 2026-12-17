// Board indices:
// 1..24 = points (Player 1 [White] moves 24 -> 1; Player 2 [Black] moves 1 -> 24)
// 25 = Player 1 Bar, 0 = Player 2 Bar
// -1 = Player 1 Off, 26 = Player 2 Off

let state = null;
let turnHistory = [];
let selectedFrom = null;

function createInitialState() {
  const points = new Array(26).fill(0);
  points[24] = 2;  points[13] = 5;  points[8] = 3;  points[6] = 5;
  points[1] = -2;  points[12] = -5; points[17] = -3; points[19] = -5;

  return {
    points: points,
    bar1: 0,
    bar2: 0,
    off1: 0,
    off2: 0,
    turn: 1,
    phase: 'moving', // 'rolling' | 'moving' | 'gameover'
    dice: [],
    usedDice: []
  };
}

function getBar(s, player) {
  return player === 1 ? s.bar1 : s.bar2;
}

function setBar(s, player, val) {
  if (player === 1) s.bar1 = val;
  else s.bar2 = val;
}

function getOff(s, player) {
  return player === 1 ? s.off1 : s.off2;
}

function setOff(s, player, val) {
  if (player === 1) s.off1 = val;
  else s.off2 = val;
}

function calculatePips(s, player) {
  let pips = 0;
  if (player === 1) {
    pips += s.bar1 * 25;
    for (let i = 1; i <= 24; i++) {
      if (s.points[i] > 0) pips += s.points[i] * i;
    }
  } else {
    pips += s.bar2 * 25;
    for (let i = 1; i <= 24; i++) {
      if (s.points[i] < 0) pips += Math.abs(s.points[i]) * (25 - i);
    }
  }
  return pips;
}

function rollDie() {
  return Math.floor(Math.random() * 6) + 1;
}

function setDice(rolls) {
  if (rolls[0] === rolls[1]) {
    state.dice = [rolls[0], rolls[0], rolls[0], rolls[0]];
  } else {
    state.dice = [rolls[0], rolls[1]];
  }
  state.usedDice = [];
}

function saveTurnSnapshot() {
  turnHistory = [JSON.parse(JSON.stringify(state))];
}

function pushMoveSnapshot() {
  turnHistory.push(JSON.parse(JSON.stringify(state)));
}

function canBearOff(s, player) {
  if (getBar(s, player) > 0) return false;
  if (player === 1) {
    for (let i = 7; i <= 24; i++) {
      if (s.points[i] > 0) return false;
    }
  } else {
    for (let i = 1; i <= 18; i++) {
      if (s.points[i] < 0) return false;
    }
  }
  return true;
}

function getAvailableDice(s) {
  const counts = {};
  s.dice.forEach(d => {
    counts[d] = (counts[d] || 0) + 1;
  });
  s.usedDice.forEach(d => {
    counts[d]--;
  });
  return Object.keys(counts)
  .map(Number)
  .filter(d => counts[d] > 0);
}

function getLegalMoves(s, player) {
  const moves = [];
  const availDice = getAvailableDice(s);
  const dir = player === 1 ? -1 : 1;
  const onBar = getBar(s, player) > 0;
  const bearOffAllowed = canBearOff(s, player);

  const sources = [];
  if (onBar) {
    sources.push(player === 1 ? 25 : 0);
  } else {
    for (let i = 1; i <= 24; i++) {
      if ((player === 1 && s.points[i] > 0) || (player === 2 && s.points[i] < 0)) {
        sources.push(i);
      }
    }
  }

  for (const from of sources) {
    for (const die of availDice) {
      const to = from + dir * die;

      if (to >= 1 && to <= 24) {
        const destCount = s.points[to];
        const isBlocked = (player === 1 && destCount <= -2) || (player === 2 && destCount >= 2);
        if (!isBlocked) {
          moves.push({ from: from, to: to, die: die });
        }
      } else if (bearOffAllowed) {
        if (player === 1 && to <= 0) {
          if (to === 0) {
            moves.push({ from: from, to: -1, die: die });
          } else {
            let higherExists = false;
            for (let h = from + 1; h <= 6; h++) {
              if (s.points[h] > 0) higherExists = true;
            }
            if (!higherExists) {
              moves.push({ from: from, to: -1, die: die });
            }
          }
        } else if (player === 2 && to >= 25) {
          if (to === 25) {
            moves.push({ from: from, to: 26, die: die });
          } else {
            let higherExists = false;
            for (let h = from - 1; h >= 19; h--) {
              if (s.points[h] < 0) higherExists = true;
            }
            if (!higherExists) {
              moves.push({ from: from, to: 26, die: die });
            }
          }
        }
      }
    }
  }
  return moves;
}

function applyMove(s, move, player) {
  const sign = player === 1 ? 1 : -1;

  if (move.from === 25 || move.from === 0) {
    setBar(s, player, getBar(s, player) - 1);
  } else {
    s.points[move.from] -= sign;
  }

  if (move.to === -1 || move.to === 26) {
    setOff(s, player, getOff(s, player) + 1);
  } else {
    if (player === 1 && s.points[move.to] === -1) {
      s.points[move.to] = 0;
      s.bar2 += 1;
    } else if (player === 2 && s.points[move.to] === 1) {
      s.points[move.to] = 0;
      s.bar1 += 1;
    }
    s.points[move.to] += sign;
  }

  s.usedDice.push(move.die);

  if (getOff(s, player) === 15) {
    s.phase = 'gameover';
  }
}

function getMoveSequencesFrom(s, player, startFrom) {
  const sequences = [];

  function explore(simState, currentFrom, steps) {
    if (simState.phase === 'gameover') return;
    const moves = getLegalMoves(simState, player).filter(m => m.from === currentFrom);

    for (const m of moves) {
      const nextState = JSON.parse(JSON.stringify(simState));
      applyMove(nextState, m, player);
      const nextSteps = [...steps, m];
      sequences.push({ to: m.to, steps: nextSteps });

      if (m.to >= 1 && m.to <= 24) {
        explore(nextState, m.to, nextSteps);
      }
    }
  }

  explore(s, startFrom, []);

  sequences.sort((a, b) => a.steps.length - b.steps.length);
  const byTarget = new Map();
  for (const seq of sequences) {
    if (!byTarget.has(seq.to)) {
      byTarget.set(seq.to, seq.steps);
    }
  }
  return byTarget;
}
