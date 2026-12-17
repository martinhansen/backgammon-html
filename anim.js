let isAnimating = false;
let lastLandedPoint = null;

function getLocationElement(idx) {
    if (idx === 25) return document.getElementById('barP1');
    if (idx === 0) return document.getElementById('barP2');
    if (idx === -1) return document.getElementById('offP1');
    if (idx === 26) return document.getElementById('offP2');
    return document.querySelector(`.point[data-idx="${idx}"]`);
}

function getTargetCoords(idx, player) {
    const el = getLocationElement(idx);
    if (!el) return { x: window.innerWidth / 2, y: window.innerHeight / 2 };

    const checkers = el.querySelectorAll(`.checker.p${player}`);
    if (checkers.length > 0) {
        const r = checkers[checkers.length - 1].getBoundingClientRect();
        return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
    }

    const rect = el.getBoundingClientRect();
    if (idx >= 13 && idx <= 24) {
        return { x: rect.left + rect.width / 2, y: rect.top + 26 };
    }
    if (idx >= 1 && idx <= 12) {
        return { x: rect.left + rect.width / 2, y: rect.bottom - 26 };
    }
    return { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 };
}

function animateStep(move, player) {
    return new Promise(resolve => {
        const fromEl = getLocationElement(move.from);
        const start = getTargetCoords(move.from, player);
        const end = getTargetCoords(move.to, player);

        let sourceChecker = null;
        if (fromEl) {
            const list = fromEl.querySelectorAll(`.checker.p${player}`);
            if (list.length > 0) {
                sourceChecker = list[list.length - 1];
                sourceChecker.style.opacity = '0.25';
            }
        }

        const size = Math.min(44, Math.max(30, window.innerWidth * 0.038));
        const flyer = document.createElement('div');
        flyer.className = `checker p${player} flying-checker`;
        flyer.style.width = `${size}px`;
        flyer.style.height = `${size}px`;
        flyer.style.left = `${start.x - size / 2}px`;
        flyer.style.top = `${start.y - size / 2}px`;
        document.body.appendChild(flyer);

        flyer.getBoundingClientRect();

        const dx = end.x - start.x;
        const dy = end.y - start.y;
        flyer.style.transform = `translate(${dx}px, ${dy}px) scale(1.08)`;

        setTimeout(() => {
            flyer.remove();
            if (sourceChecker) sourceChecker.style.opacity = '';
            resolve();
        }, 700);
    });
}

async function executeAnimatedSteps(steps, player) {
    isAnimating = true;
    render();

    for (const step of steps) {
        await animateStep(step, player);
        applyMove(state, step, player);
        lastLandedPoint = step.to;
        render();
    }

    isAnimating = false;
    render();
    setTimeout(() => {
        lastLandedPoint = null;
        render();
    }, 800);
}

function animateDiceRoll(player, finalRolls) {
    return new Promise(resolve => {
        isAnimating = true;
        render();

        const leftEl = document.getElementById('diceLeft');
        const rightEl = document.getElementById('diceRight');
        leftEl.innerHTML = '';
        rightEl.innerHTML = '';
        leftEl.classList.remove('clickable');
        rightEl.classList.remove('clickable');

        const container = player === 1 ? rightEl : leftEl;
        const baseClass = player === 1 ? 'die' : 'die p2-die';

        const d1El = document.createElement('div');
        const d2El = document.createElement('div');
        d1El.className = `${baseClass} spinning`;
        d2El.className = `${baseClass} spinning`;
        d1El.textContent = rollDie();
        d2El.textContent = rollDie();

        container.appendChild(d1El);
        container.appendChild(d2El);

        const ticker = setInterval(() => {
            d1El.textContent = rollDie();
            d2El.textContent = rollDie();
        }, 75);

        setTimeout(() => {
            clearInterval(ticker);
            d1El.classList.remove('spinning');
            d2El.classList.remove('spinning');
            d1El.textContent = finalRolls.at(0);
            d2El.textContent = finalRolls.at(1);
            isAnimating = false;
            resolve();
        }, 460);
    });
}
