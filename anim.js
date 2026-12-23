let isAnimating = false;
let lastLandedPoint = null;

const animationStyles = document.createElement('style');
animationStyles.textContent = `
    .flying-checker { will-change: transform; transition-timing-function: cubic-bezier(.42, 0, .58, 1) !important; }
    .point::before, .off-tray { transition: filter 180ms ease-out, transform 180ms ease-out; }
    .point.just-landed::before, .off-tray.just-landed { animation: checkerLand 280ms ease-out; }
    .die.spinning { will-change: transform; }
    .die.die-landed { animation: dieLand 180ms cubic-bezier(.2, .8, .25, 1); }
    @keyframes checkerLand { 0% { filter: brightness(1.55); } 100% { filter: brightness(1.28); } }
    @keyframes dieLand { 0% { transform: translateY(-5px) scale(1.08); } 65% { transform: translateY(1px) scale(.97); } 100% { transform: translateY(0) scale(1); } }
    @media (prefers-reduced-motion: reduce) {
        .flying-checker { transition-duration: 1ms !important; }
        .point::before, .off-tray, .die.spinning, .die.die-landed { animation-duration: 1ms !important; transition-duration: 1ms !important; }
    }
`;
document.head.appendChild(animationStyles);

function getLocationElement(idx) {
    if (idx === 25) return document.getElementById('barP1');
    if (idx === 0) return document.getElementById('barP2');
    if (idx === -1) return document.getElementById('offP1');
    if (idx === 26) return document.getElementById('offP2');
    return document.querySelector(`.point[data-idx="${idx}"]`);
}

function getTargetCoords(idx, player, forLanding = false) {
    const el = getLocationElement(idx);
    if (!el) return { x: window.innerWidth / 2, y: window.innerHeight / 2 };

    const checkers = el.querySelectorAll(`.checker.p${player}`);
    if (forLanding && checkers.length < 5 && (el.classList.contains('point') || el.classList.contains('bar-slot'))) {
        const displaced = [];
        if (el.classList.contains('point')) {
            el.querySelectorAll('.checker').forEach(checker => {
                if (!checker.classList.contains(`p${player}`)) {
                    checker.remove();
                    displaced.push(checker);
                }
            });
        }
        const preview = document.createElement('div');
        preview.className = `checker p${player}`;
        el.appendChild(preview);
        const rect = preview.getBoundingClientRect();
        preview.remove();
        displaced.forEach(checker => el.appendChild(checker));
        return { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 };
    }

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
        const end = getTargetCoords(move.to, player, true);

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
        const distance = Math.hypot(dx, dy);
        const duration = Math.round(Math.min(520, Math.max(280, 260 + distance * 0.22)) * 1.25);
        flyer.style.transitionDuration = `${duration}ms`;
        flyer.style.transform = `translate3d(${dx}px, ${dy}px, 0) scale(1.04)`;

        let finished = false;
        const finish = () => {
            if (finished) return;
            finished = true;
            flyer.remove();
            if (sourceChecker) sourceChecker.style.opacity = '';
            resolve();
        };

        flyer.addEventListener('transitionend', finish, { once: true });
        setTimeout(finish, duration + 80);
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
    }, 650);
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

        let tick = 0;
        let ticker;
        let spinFallback;
        let landingFallback;
        let rollFinished = false;
        let landingFinished = false;

        const finishLanding = () => {
            if (landingFinished) return;
            landingFinished = true;
            clearTimeout(landingFallback);
            d1El.classList.remove('die-landed');
            d2El.classList.remove('die-landed');
            isAnimating = false;
            resolve();
        };

        const finishRoll = () => {
            if (rollFinished) return;
            rollFinished = true;
            clearTimeout(ticker);
            clearTimeout(spinFallback);
            d1El.classList.remove('spinning');
            d2El.classList.remove('spinning');
            d1El.textContent = finalRolls.at(0);
            d2El.textContent = finalRolls.at(1);
            d1El.addEventListener('animationend', finishLanding, { once: true });
            d1El.classList.add('die-landed');
            d2El.classList.add('die-landed');
            landingFallback = setTimeout(finishLanding, 250);
        };

        const tickDice = () => {
            d1El.textContent = rollDie();
            d2El.textContent = rollDie();
            ticker = setTimeout(tickDice, Math.min(140, 50 + tick * 12));
            tick++;
        };

        d1El.addEventListener('animationend', finishRoll, { once: true });
        spinFallback = setTimeout(finishRoll, 750);
        tickDice();
    });
}
