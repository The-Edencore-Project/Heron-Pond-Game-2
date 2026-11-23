const canvas = document.getElementById('gameCanvas');
const ctx = canvas.getContext('2d');

// Landscape 16:9
function resizeCanvas() {
    const w = Math.min(window.innerWidth, window.innerHeight * 1.778);
    const h = w / 1.778;
    canvas.width = w;
    canvas.height = h;
}
resizeCanvas();
window.addEventListener('resize', resizeCanvas);

// Game state
let gameRunning = false;
let score = 0;
let highScore = localStorage.getItem('heronHighScore') || 0;
let time = 0;
let tiltX = 0, tiltY = 0;

// Goldfish player
const fish = {
    x: 0, y: 0, w: 36, h: 24,
    targetX: 0, targetY: 0,
    angle: 0
};

// Heron — hunts from above
const heron = {
    x: 0, y: -100,
    active: false,
    diving: false,
    diveSpeed: 0,
    cooldown: 0
};

// Pond elements
let lilies = [];
let ripples = [];
let reeds = [];
let bubbles = [];

// Device tilt
if (window.DeviceOrientationEvent) {
    window.addEventListener('deviceorientation', e => {
        if (!gameRunning) return;
        tiltX = e.gamma / 45;   // -1..1 left-right
        tiltY = e.beta / 45;    // -1..1 up-down
        tiltX = Math.max(-1, Math.min(1, tiltX));
        tiltY = Math.max(-1, Math.min(1, tiltY));
    });
}

// Touch fallback
let touchTarget = null;
canvas.addEventListener('touchstart', e => {
    if (!gameRunning) return;
    e.preventDefault();
    touchTarget = { x: e.touches[0].clientX, y: e.touches[0].clientY };
});
canvas.addEventListener('touchmove', e => {
    if (!gameRunning || !touchTarget) return;
    e.preventDefault();
    fish.targetX = e.touches[0].clientX;
    fish.targetY = e.touches[0].clientY;
});
canvas.addEventListener('touchend', () => touchTarget = null);

// Mouse fallback
canvas.addEventListener('mousemove', e => {
    if (!gameRunning) return;
    fish.targetX = e.clientX;
    fish.targetY = e.clientY;
});

// Init game
function initGame() {
    fish.x = canvas.width / 2;
    fish.y = canvas.height * 0.7;
    fish.targetX = fish.x;
    fish.targetY = fish.y;
    heron.active = false;
    heron.diving = false;
    heron.cooldown = 2000;
    lilies = [];
    ripples = [];
    initBubbles();
    initReeds();
    score = 0;
    time = 0;
    updateScoreUI();
}

function initBubbles() {
    bubbles = [];
    for (let i = 0; i < 25; i++) {
        bubbles.push({
            x: Math.random() * canvas.width,
            y: Math.random() * canvas.height,
            r: Math.random() * 3 + 1,
            speed: 0.3 + Math.random() * 0.4
        });
    }
}

function initReeds() {
    reeds = [];
    for (let i = 0; i < 12; i++) {
        reeds.push({
            x: i * (canvas.width / 11),
            h: 60 + Math.random() * 80,
            sway: Math.random() * Math.PI * 2
        });
    }
}

function spawnLily() {
    lilies.push({
        x: Math.random() * (canvas.width - 60) + 30,
        y: -40,
        size: 28,
        sway: Math.random() * Math.PI * 2
    });
}

function updateScoreUI() {
    document.getElementById('score').textContent = score;
    document.getElementById('highscore').textContent = highScore;
}

// Heron attack logic
function updateHeron(deltaTime) {
    heron.cooldown -= deltaTime;

    if (!heron.active && heron.cooldown <= 0) {
        // Heron appears at top edge, looking for fish
        heron.x = Math.random() * canvas.width;
        heron.y = -60;
        heron.active = true;
        heron.diving = false;
        heron.targetX = fish.x;
        heron.targetY = fish.y;
    }

    if (heron.active && !heron.diving) {
        // Glide across top watching
        heron.x += (fish.x - heron.x) * 0.02;
        heron.y = -40 + Math.sin(time / 500) * 10;

        // Dive if fish is too shallow
        if (fish.y < canvas.height * 0.4 && Math.random() < 0.008) {
            heron.diving = true;
            heron.diveSpeed = 1.5;
        }
    }

    if (heron.diving) {
        heron.diveSpeed += 0.008;
        const angle = Math.atan2(fish.y - heron.y, fish.x - heron.x);
        heron.x += Math.cos(angle) * heron.diveSpeed;
        heron.y += Math.sin(angle) * heron.diveSpeed;

        // Caught!
        const dist = Math.hypot(fish.x - heron.x, fish.y - heron.y);
        if (dist < 35) {
            gameOver();
            return;
        }

        // Missed — resurface
        if (heron.y > canvas.height + 50) {
            heron.active = false;
            heron.diving = false;
            heron.cooldown = 4000 + Math.random() * 3000;
        }
    }
}

function isColliding(a, b, r1, r2) {
    const dist = Math.hypot(a.x - b.x, a.y - b.y);
    return dist < r1 + r2;
}

// Game loop
function update(deltaTime) {
    if (!gameRunning) return;
    time += deltaTime;

    // Fish movement — tilt or touch/mouse
    if (!touchTarget) {
        fish.targetX = canvas.width / 2 + tiltX * canvas.width * 0.35;
        fish.targetY = canvas.height * 0.55 + tiltY * canvas.height * 0.25;
    }
    // Keep fish in water — not too shallow, not too deep
    fish.targetY = Math.max(canvas.height * 0.25, Math.min(canvas.height * 0.92, fish.targetY));
    fish.targetX = Math.max(20, Math.min(canvas.width - 20, fish.targetX));

    // Smooth movement
    const dx = fish.targetX - fish.x;
    const dy = fish.targetY - fish.y;
    fish.x += dx * 0.08;
    fish.y += dy * 0.08;
    fish.angle = Math.atan2(dy, dx);

    // Spawn lilies
    if (Math.random() < 0.015) spawnLily();

    // Update lilies floating down
    for (let i = lilies.length - 1; i >= 0; i--) {
        const lily = lilies[i];
        lily.y += 0.6;
        lily.sway += 0.02;
        lily.x += Math.sin(lily.sway) * 0.3;

        // Collect
        if (isColliding(fish, lily, 18, lily.size / 2)) {
            score += 1;
            lilies.splice(i, 1);
            ripples.push({ x: lily.x, y: lily.y, r: 5, alpha: 0.6 });
            updateScoreUI();
            continue;
        }

        if (lily.y > canvas.height + 30) lilies.splice(i, 1);
    }

    // Update ripples
    for (let i = ripples.length - 1; i >= 0; i--) {
        ripples[i].r += 1.2;
        ripples[i].alpha -= 0.015;
        if (ripples[i].alpha <= 0) ripples.splice(i, 1);
    }

    // Bubbles rise
    bubbles.forEach(b => {
        b.y -= b.speed;
        b.x += Math.sin(time / 800 + b.r * 3) * 0.15;
        if (b.y < -b.r) {
            b.y = canvas.height + b.r;
            b.x = Math.random() * canvas.width;
        }
    });

    // Heron behaviour
    updateHeron(deltaTime);
}

// Draw the pond
function draw() {
    // Sky at top
    const sky = ctx.createLinearGradient(0, 0, 0, canvas.height * 0.25);
    sky.addColorStop(0, '#fccb6e');
    sky.addColorStop(1, '#98d8c8');
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, canvas.width, canvas.height * 0.25);

    // Water body
    const water = ctx.createLinearGradient(0, canvas.height * 0.18, 0, canvas.height);
    water.addColorStop(0, 'rgba(69, 162, 158, 0.85)');
    water.addColorStop(0.5, '#1a759f');
    water.addColorStop(1, '#073b4c');
    ctx.fillStyle = water;
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    // Water surface shimmer
    ctx.fillStyle = 'rgba(255, 255, 255, 0.03)';
    for (let i = 0; i < 8; i++) {
        const y = canvas.height * 0.2 + Math.sin(time / 600 + i) * 3;
        ctx.fillRect(0, y, canvas.width, 2);
    }

    // Reeds at edges
    reeds.forEach(reed => {
        const sway = Math.sin(time / 900 + reed.sway) * 4;
        ctx.strokeStyle = '#2d6a4f';
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.moveTo(reed.x, canvas.height);
        ctx.quadraticCurveTo(reed.x + sway, canvas.height - reed.h / 2, reed.x + sway * 1.5, canvas.height - reed.h);
        ctx.stroke();
        // Leaf
        ctx.fillStyle = '#40916c';
        ctx.beginPath();
        ctx.ellipse(reed.x + sway * 1.2, canvas.height - reed.h * 0.7, 4, 10, sway * 0.05, 0, Math.PI * 2);
        ctx.fill();
    });

    // Bubbles
    bubbles.forEach(b => {
        ctx.beginPath();
        ctx.arc(b.x, b.y, b.r, 0, Math.PI * 2);
        ctx.fillStyle = 'rgba(255, 255, 255, 0.12)';
        ctx.fill();
    });

    // Water lilies
    lilies.forEach(lily => {
        const floatY = lily.y + Math.sin(lily.sway * 2) * 2;
        // Leaf
        ctx.fillStyle = '#52b69a';
        ctx.beginPath();
        ctx.ellipse(lily.x, floatY, lily.size, lily.size * 0.7, 0, 0, Math.PI * 2);
        ctx.fill();
        // Flower
        ctx.fillStyle = '#ffd6a5';
        ctx.beginPath();
        ctx.arc(lily.x, floatY - 6, 8, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#fdffb6';
        ctx.beginPath();
        ctx.arc(lily.x, floatY - 6, 4, 0, Math.PI * 2);
        ctx.fill();
    });

    // Ripples
    ripples.forEach(r => {
        ctx.strokeStyle = `rgba(255, 255, 255, ${r.alpha})`;
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.arc(r.x, r.y, r.r, 0, Math.PI * 2);
        ctx.stroke();
    });

    // Goldfish 🐟
    ctx.save();
    ctx.translate(fish.x, fish.y);
    ctx.rotate(fish.angle);
    // Body
    const bodyGrad = ctx.createRadialGradient(0, 0, 2, 0, 0, 18);
    bodyGrad.addColorStop(0, '#ffd700');
    bodyGrad.addColorStop(1, '#f77f00');
    ctx.fillStyle = bodyGrad;
    ctx.beginPath();
    ctx.ellipse(0, 0, 18, 11, 0, 0, Math.PI * 2);
    ctx.fill();
    // Tail
    ctx.fillStyle = '#ffa902';
    ctx.beginPath();
    ctx.moveTo(-16, 0);
    ctx.quadraticCurveTo(-26, -9, -22, 0);
    ctx.quadraticCurveTo(-26, 9, -16, 0);
    ctx.fill();
    // Eye
    ctx.fillStyle = '#000';
    ctx.beginPath();
    ctx.arc(11, -2, 2.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#fff';
    ctx.beginPath();
    ctx.arc(12, -3, 1, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    // Heron 🦢
    if (heron.active) {
        ctx.save();
        ctx.translate(heron.x, heron.y);

        if (heron.diving) {
            // Diving pose — beak pointed down
            const diveAngle = Math.atan2(fish.y - heron.y, fish.x - heron.x);
            ctx.rotate(diveAngle + Math.PI / 2);
            ctx.fillStyle = '#f8f9fa';
            ctx.beginPath();
            ctx.moveTo(0, -25);
            ctx.lineTo(-10, 15);
            ctx.lineTo(10, 15);
            ctx.closePath();
            ctx.fill();
            // Beak
            ctx.fillStyle = '#e07a5f';
            ctx.beginPath();
            ctx.moveTo(0, -30);
            ctx.lineTo(-4, -22);
            ctx.lineTo(4, -22);
            ctx.closePath();
            ctx.fill();
        } else {
            // Standing/watching at water surface
            ctx.fillStyle = '#e9ecef';
            ctx.beginPath();
            ctx.ellipse(0, 15, 22, 12, 0, 0, Math.PI * 2);
            ctx.fill();
            // Neck curved S-shape
            ctx.strokeStyle = '#dee2e6';
            ctx.lineWidth = 6;
            ctx.lineCap = 'round';
            ctx.beginPath();
            ctx.moveTo(15, 10);
            ctx.quadraticCurveTo(25, -15, 10, -30);
            ctx.stroke();
            // Head
            ctx.fillStyle = '#f8f9fa';
            ctx.beginPath();
            ctx.arc(10, -33, 9, 0, Math.PI * 2);
            ctx.fill();
            // Beak
            ctx.fillStyle = '#e07a5f';
            ctx.beginPath();
            ctx.moveTo(18, -33);
            ctx.lineTo(30, -30);
            ctx.lineTo(18, -27);
            ctx.closePath();
            ctx.fill();
            // Eye
            ctx.fillStyle = '#212529';
            ctx.beginPath();
            ctx.arc(8
