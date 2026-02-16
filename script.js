// ===== INVISIBLE ART CHALLENGE - GAME SCRIPT =====

// Game state variables
let difficulty = 'easy';
let timeLeft = 60;
let gameActive = true;
let isDrawing = false;
let timerInterval = null;
// The score variable has been removed
// let currentScore = 0;

// Canvas and drawing variables
let canvas = null;
let ctx = null;
let currentColor = '#000000';
let currentBrushSize = 5;
// The eraser mode has been removed
// let isEraserMode = false;
let drawnStrokes = [];

// Audio elements
let bgMusic = null;
let dingSound = null;

// ===== INITIALIZATION =====
document.addEventListener('DOMContentLoaded', function () {
    initializeGame();
});

function initializeGame() {
    // Check if we are on a page with a canvas
    const canvasEl = document.getElementById('drawing-canvas');
    if (!canvasEl) {
        // Not on game page, just init sidebar and exit
        initSidebar();
        return;
    }

    // Parse difficulty from URL
    parseDifficultyFromURL();

    // Initialize DOM elements
    initializeElements();

    // Load random prompt image
    loadRandomPrompt();

    // Initialize canvas
    initializeCanvas();

    // Initialize audio
    initializeAudio();

    // Set up event listeners
    setupEventListeners();

    // Init Sidebar (also needed here)
    initSidebar();

    // Start timer
    startTimer();
}

// ===== URL PARSING =====
function parseDifficultyFromURL() {
    const urlParams = new URLSearchParams(window.location.search);
    const levelParam = urlParams.get('level');

    if (levelParam && ['easy', 'medium', 'hard'].includes(levelParam)) {
        difficulty = levelParam;
    }

    // Set time based on difficulty
    switch (difficulty) {
        case 'easy':
            timeLeft = 60;
            break;
        case 'medium':
            timeLeft = 45;
            break;
        case 'hard':
            timeLeft = 30;
            break;
    }
}

// ===== DOM ELEMENT INITIALIZATION =====
function initializeElements() {
    canvas = document.getElementById('drawing-canvas');
    if (canvas) ctx = canvas.getContext('2d');

    bgMusic = document.getElementById('bg-music');
    dingSound = document.getElementById('ding-sound');
}

// ===== PROMPT IMAGE LOADING =====
// ===== PROMPT IMAGE LOADING =====
function loadRandomPrompt() {
    const urlParams = new URLSearchParams(window.location.search);
    const mode = urlParams.get('mode');
    const challengeId = urlParams.get('id');

    // Global Mode Flags
    window.gameMode = mode || 'normal'; // normal, coop, xray, daily, custom

    if (mode === 'daily') {
        const dailyPrompts = [
            'assets/prompts/easy/prompt1-easy.png',
            'assets/prompts/medium/prompt2-medium.png',
            'assets/prompts/hard/prompt3-hard.png',
            'assets/prompts/easy/prompt2-easy.png',
            'assets/prompts/medium/prompt1-medium.png'
        ];
        const todayIndex = new Date().getDate() % dailyPrompts.length;
        const imagePath = dailyPrompts[todayIndex];

        // Set global difficulty context for saving
        difficulty = 'daily';
        timeLeft = 60; // Standard time for daily
        updateTimerDisplay(); // Update UI immediately

        loadPromptImage(imagePath);
        return;
    }

    if (mode === 'xray') {
        const promptNumber = Math.floor(Math.random() * 3) + 1;
        const imagePath = `assets/prompts/hard/prompt${promptNumber}-hard.png`; // X-ray is hard!
        loadPromptImage(imagePath);
        document.body.classList.add('xray-theme'); // Add theme class
        return;
    }

    if (mode === 'coop') {
        // Co-op starts with Player 1
        window.coopStep = 1;
        const promptNumber = Math.floor(Math.random() * 3) + 1;
        const imagePath = `assets/prompts/medium/prompt${promptNumber}-medium.png`;
        loadPromptImage(imagePath);
        alert("Player 1: Draw the TOP HALF of the image!");
        return;
    }

    if (mode === 'custom' && challengeId) {
        // Load custom challenge
        const challenges = JSON.parse(localStorage.getItem('customChallenges')) || [];
        const challenge = challenges.find(c => c.id == challengeId);

        if (challenge) {
            loadPromptImage(challenge.image);
            return;
        }
    }

    // Default Random Logic
    const promptNumber = Math.floor(Math.random() * 3) + 1;
    let diff = difficulty || 'easy';
    const imagePath = `assets/prompts/${diff}/prompt${promptNumber}-${diff}.png`;
    loadPromptImage(imagePath);
}

function loadPromptImage(src) {
    const promptImage = document.getElementById('prompt-image');
    if (promptImage) {
        promptImage.src = src;
        promptImage.onload = function () {
            // Set canvas resolution to image resolution
            canvas.width = this.naturalWidth || 400;
            canvas.height = this.naturalHeight || 400;

            // Set display size to maintain aspect ratio (fit within container)
            canvas.style.width = '100%';
            canvas.style.height = 'auto'; // Allow height to scale proportionally
            canvas.style.maxHeight = '60vh'; // Prevent it from getting too tall
            canvas.style.objectFit = 'contain';

            setupDrawingContext();
        };
        promptImage.onerror = function () {
            console.error("Failed to load prompt image:", src);
            // Fallback to blank canvas or error message
            canvas.width = 400;
            canvas.height = 350;
            setupDrawingContext();

            // Helpful alert for debugging (or user feedback)
            // alert("Error loading prompt image. Please check assets.");
        };
    }
}


// Global Dark Mode Init
if (localStorage.getItem('theme') === 'dark') {
    document.body.classList.add('dark-mode');
}

// ===== CANVAS INITIALIZATION =====
function initializeCanvas() {
    // Canvas will be sized when prompt image loads
    setupDrawingContext();
}

function setupDrawingContext() {
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.lineWidth = currentBrushSize;

    if (window.gameMode === 'xray') {
        ctx.strokeStyle = '#ffffff'; // White ink for X-Ray
        currentColor = '#ffffff';
        ctx.fillStyle = '#000000'; // Black canvas
    } else {
        ctx.strokeStyle = currentColor;
        ctx.fillStyle = '#ffffff';
    }

    // Make drawing invisible initially (unless X-Ray uses "visible negative"? No, user asked for Invisible Art features)
    // "Invisible Art Challenge" implies invisible.
    // X-Ray Mode: "Draw on black canvas with white ink" - usually implies visible for "X-Ray Specs" feel?
    // User said: "Inverted Mode. Canvas black. Ink white. Reveal is negative."
    // If it's the "Invisible Art Challenge", it should still be invisible?
    // "The canvas stays invisible until you reveal".
    // So:
    ctx.globalAlpha = 0; // Still invisible!

    // Clear canvas
    ctx.fillRect(0, 0, canvas.width, canvas.height);
}

// ===== AUDIO INITIALIZATION =====
function initializeAudio() {
    if (bgMusic) {
        bgMusic.volume = 0.3;
        bgMusic.play().catch(e => {
            console.log('Autoplay prevented, user interaction required');
        });
    }

    if (dingSound) {
        dingSound.volume = 0.5;
    }
}

// ===== EVENT LISTENERS =====
function setupEventListeners() {
    // Drawing events
    canvas.addEventListener('mousedown', startDrawing);
    canvas.addEventListener('mousemove', draw);
    canvas.addEventListener('mouseup', stopDrawing);
    canvas.addEventListener('mouseout', stopDrawing);

    // Touch events for mobile
    canvas.addEventListener('touchstart', handleTouch);
    canvas.addEventListener('touchmove', handleTouch);
    canvas.addEventListener('touchend', stopDrawing);

    // Color palette
    const colorOptions = document.querySelectorAll('.color-option');
    colorOptions.forEach(option => {
        option.addEventListener('click', selectColor);
    });

    // Brush sizes
    const brushSizes = document.querySelectorAll('.brush-size');
    brushSizes.forEach(brush => {
        brush.addEventListener('click', selectBrushSize);
    });

    // Tool buttons
    document.getElementById('clear-canvas').addEventListener('click', clearCanvas);
    // The eraser button listener has been removed

    // Game controls
    document.getElementById('reveal-btn').addEventListener('click', revealDrawing);
    document.getElementById('restart-btn').addEventListener('click', restartGame);

    // Flashlight
    const flashlightBtn = document.getElementById('flashlight-btn');
    if (flashlightBtn) {
        flashlightBtn.addEventListener('click', activateFlashlight);
    }

    // Track mouse for flashlight
    document.getElementById('canvas-container').addEventListener('mousemove', (e) => {
        if (!flashlightActive) return;
        const rect = canvas.getBoundingClientRect();
        const x = e.clientX - rect.left;
        const y = e.clientY - rect.top;
        document.getElementById('flashlight-overlay').style.setProperty('--x', x + 'px');
        document.getElementById('flashlight-overlay').style.setProperty('--y', y + 'px');
    });

    // Enable audio on first user interaction
    document.addEventListener('click', enableAudio, { once: true });
}

// ===== FLASHLIGHT POWER-UP =====
let flashlightActive = false;
let flashlightCooldown = false;

function activateFlashlight() {
    if (flashlightCooldown || !gameActive || timeLeft <= 10) return;

    // Cost: 10 seconds
    timeLeft = Math.max(0, timeLeft - 10);
    updateTimerDisplay();
    // Visual feedback for penalty
    const timer = document.getElementById('timer');
    timer.classList.add('penalty');
    setTimeout(() => timer.classList.remove('penalty'), 500);

    flashlightActive = true;
    flashlightCooldown = true;
    const btn = document.getElementById('flashlight-btn');
    btn.disabled = true;

    // 1. Reveal Strokes (Redraw all with alpha 1)
    redrawVisible(); // Temporarily show everything? 
    // Wait, redrawVisible clears and draws all. 
    // But we want it to be "covered" except for the flashlight circle.
    // CSS Masking is easiest.

    // We redraw Visible, but the CSS 'white overlay' covers it?
    // Actually, simply RedrawVisible() makes it visible.
    // We need a wrapper to hide it again.

    // Let's rely on the CSS Mix-blend mode.
    // We already redrew visible.

    // HACK: To make "Flashlight" work with "Invisible Ink":
    // 1. Redraw content Visible (alpha 1).
    // 2. Cover canvas with White Overlay (opacity 1).
    // 3. Flashlight hole punches through White Overlay.

    // Let's set a class on container
    document.getElementById('canvas-container').classList.add('flashlight-mode');

    // Redraw Visible
    redrawVisible();

    setTimeout(() => {
        // Deactivate
        flashlightActive = false;
        document.getElementById('canvas-container').classList.remove('flashlight-mode');

        // Hide strokes again (Clear and reset context)
        ctx.clearRect(0, 0, canvas.width, canvas.height);
        setupDrawingContext(); // Resets alpha to 0

        btn.innerText = "Recharging...";
        setTimeout(() => {
            flashlightCooldown = false;
            btn.disabled = false;
            btn.innerHTML = '<i class="fas fa-lightbulb"></i> Flashlight (Cost: 10s)';
        }, 5000); // 5s Cooldown
    }, 2000); // 2s Duration
}

// ===== DRAWING FUNCTIONS =====
function startDrawing(e) {
    if (!gameActive) return;

    isDrawing = true;
    const rect = canvas.getBoundingClientRect();
    const x = (e.clientX - rect.left) * (canvas.width / rect.width);
    const y = (e.clientY - rect.top) * (canvas.height / rect.height);

    ctx.beginPath();
    ctx.moveTo(x, y);

    // Store stroke start
    drawnStrokes.push({
        type: 'start',
        x: x,
        y: y,
        color: currentColor, // Eraser mode removed, always use current color
        size: currentBrushSize
    });
}

function draw(e) {
    if (!isDrawing || !gameActive) return;

    const rect = canvas.getBoundingClientRect();
    const x = (e.clientX - rect.left) * (canvas.width / rect.width);
    const y = (e.clientY - rect.top) * (canvas.height / rect.height);

    ctx.lineWidth = currentBrushSize;
    ctx.strokeStyle = currentColor; // Eraser mode removed, always use current color
    ctx.lineTo(x, y);
    ctx.stroke();

    // Store stroke point
    drawnStrokes.push({
        type: 'draw',
        x: x,
        y: y,
        color: currentColor, // Eraser mode removed, always use current color
        size: currentBrushSize
    });

    // Visual Feedback: Pulse Canvas Border
    if (!canvas.classList.contains('canvas-pulse')) {
        canvas.classList.add('canvas-pulse');
        // Remove after short delay if stopped (handled in stopDrawing mostly, but debounce here too)
        clearTimeout(window.pulseTimeout);
        window.pulseTimeout = setTimeout(() => {
            canvas.classList.remove('canvas-pulse');
        }, 500);
    }
}

// Simple Sound Synth
function playSound(type) {
    try {
        const AudioContext = window.AudioContext || window.webkitAudioContext;
        if (!AudioContext) return;

        const audioCtx = new AudioContext();
        const oscillator = audioCtx.createOscillator();
        const gainNode = audioCtx.createGain();

        oscillator.connect(gainNode);
        gainNode.connect(audioCtx.destination);

        if (type === 'click') {
            oscillator.type = 'sine';
            oscillator.frequency.setValueAtTime(800, audioCtx.currentTime);
            gainNode.gain.setValueAtTime(0.1, audioCtx.currentTime);
            oscillator.start();
            oscillator.stop(audioCtx.currentTime + 0.1);
        } else if (type === 'success') {
            oscillator.type = 'triangle';
            oscillator.frequency.setValueAtTime(400, audioCtx.currentTime);
            oscillator.frequency.linearRampToValueAtTime(800, audioCtx.currentTime + 0.2);
            gainNode.gain.setValueAtTime(0.1, audioCtx.currentTime);
            oscillator.start();
            oscillator.stop(audioCtx.currentTime + 0.5);
        }
    } catch (e) {
        console.log('Audio error', e);
    }
}

// Add global click sound
document.addEventListener('click', (e) => {
    if (e.target.tagName === 'BUTTON' || e.target.closest('button') || e.target.classList.contains('nav-item')) {
        playSound('click');
    }
});

function stopDrawing() {
    if (!isDrawing) return;
    isDrawing = false;
    ctx.beginPath();

    // Store stroke end
    drawnStrokes.push({ type: 'end' });
}

function handleTouch(e) {
    e.preventDefault();
    const touch = e.touches[0];
    const mouseEvent = new MouseEvent(e.type === 'touchstart' ? 'mousedown' :
        e.type === 'touchmove' ? 'mousemove' : 'mouseup', {
        clientX: touch.clientX,
        clientY: touch.clientY
    });
    canvas.dispatchEvent(mouseEvent);
}

// ===== TOOL FUNCTIONS =====
function selectColor(e) {
    // Remove active class from all colors
    document.querySelectorAll('.color-option').forEach(option => {
        option.classList.remove('active');
    });

    // Add active class to selected color
    e.target.classList.add('active');

    // Update current color
    currentColor = e.target.dataset.color;
    // Eraser mode and its logic have been removed
}

function selectBrushSize(e) {
    // Remove active class from all brush sizes
    document.querySelectorAll('.brush-size').forEach(brush => {
        brush.classList.remove('active');
    });

    // Add active class to selected brush
    e.target.classList.add('active');

    // Update current brush size
    currentBrushSize = parseInt(e.target.dataset.size);
}

function clearCanvas() {
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    drawnStrokes = [];
    setupDrawingContext();
}

// The toggleEraser function has been removed

// ===== TIMER FUNCTIONS =====
function startTimer() {
    updateTimerDisplay();

    timerInterval = setInterval(() => {
        timeLeft--;
        updateTimerDisplay();

        // Play ding in last 3 seconds
        if (timeLeft <= 3 && timeLeft > 0) {
            playDingSound();
        }

        // Auto-reveal when time runs out
        if (timeLeft <= 0) {
            clearInterval(timerInterval);
            revealDrawing();
        }
    }, 1000);
}

function updateTimerDisplay() {
    const minutes = Math.floor(timeLeft / 60);
    const seconds = timeLeft % 60;
    const timerElement = document.getElementById('timer');

    timerElement.textContent = `${minutes.toString().padStart(2, '0')}:${seconds.toString().padStart(2, '0')}`;

    // Change color when time is running low
    if (timeLeft <= 10) {
        timerElement.style.color = '#e53e3e';
    } else if (timeLeft <= 30) {
        timerElement.style.color = '#dd6b20';
    }
}

function playDingSound() {
    if (dingSound) {
        dingSound.currentTime = 0;
        dingSound.play().catch(e => console.log('Could not play ding sound'));
    }
}

// ===== AUDIO FUNCTIONS =====
function enableAudio() {
    if (bgMusic && bgMusic.paused) {
        bgMusic.play().catch(e => console.log('Could not play background music'));
    }
}

// ===== FAKE BACKEND SIMULATION =====
const MOCK_NAMES = ["ArtVandelay", "PixelPicasso", "ColorQueen", "ScribbleMaster", "InvisibleNinja", "BobRossApprentice", "MonetOrNay", "DaliLlama"];

function simulateGlobalData() {
    if (!localStorage.getItem('globalLeaderboard')) {
        const mockEntries = [];
        // Generate 10 random entries
        for (let i = 0; i < 10; i++) {
            const randomDifficulty = ['easy', 'medium', 'hard'][Math.floor(Math.random() * 3)];
            const randomName = MOCK_NAMES[Math.floor(Math.random() * MOCK_NAMES.length)] + Math.floor(Math.random() * 100);

            mockEntries.push({
                id: Date.now() + i,
                username: randomName,
                image: `assets/prompts/${randomDifficulty}/prompt${Math.floor(Math.random() * 3) + 1}-${randomDifficulty}.png`, // Placeholder images
                likes: Math.floor(Math.random() * 500) + 20,
                difficulty: randomDifficulty,
                timestamp: new Date().toISOString()
            });
        }

        // Add Simulated Daily Entries
        for (let j = 0; j < 5; j++) {
            mockEntries.push({
                id: Date.now() + 100 + j,
                username: ["DailyArtist", "TheChallengeKing", "PixelMaster", "InvisibleNinja", "ArtVandelay"][j],
                image: `assets/prompts/hard/prompt1-hard.png`,
                likes: Math.floor(Math.random() * 300) + 50,
                difficulty: 'daily',
                timestamp: new Date().toISOString()
            });
        }

        mockEntries.sort((a, b) => b.likes - a.likes);
        localStorage.setItem('globalLeaderboard', JSON.stringify(mockEntries));
    }
}

// Call on load
simulateGlobalData();

// ===== COMPETITION LOGIC =====
function revealDrawing() {
    if (!gameActive) return;

    if (window.gameMode === 'coop' && window.coopStep === 1) {
        // End Player 1 Turn
        gameActive = false; // Pause
        clearInterval(timerInterval);

        // Visual indication
        alert("Player 1 Done! Pass the device to Player 2 to draw the BOTTOM HALF.");

        // Reset for Player 2
        window.coopStep = 2;
        timeLeft = 60; // Reset timer for P2
        gameActive = true;
        startTimer();

        // We DON'T clear the strokes data, but we might want to clear the canvas VISUALLY (it's already invisible though)
        // Just verify context
        setupDrawingContext();
        return;
    }

    gameActive = false;
    clearInterval(timerInterval);

    // Disable reveal button
    document.getElementById('reveal-btn').disabled = true;

    // Make drawing visible immediately
    redrawVisible();

    // Save strokes AND dimensions for Replay
    localStorage.setItem('lastGameStrokes', JSON.stringify(drawnStrokes));
    localStorage.setItem('lastGameDimensions', JSON.stringify({
        width: canvas.width,
        height: canvas.height
    }));

    // Show Submission Modal instead of AI Loading
    showSubmissionUI();
}

function showSubmissionUI() {
    const modal = document.createElement('div');
    modal.className = 'submission-modal';
    modal.innerHTML = `
        <div class="modal-content">
            <h2>🎨 Masterpiece Complete!</h2>
            <p>Ready to compete with artists around the world?</p>
            <input type="text" id="username-input" class="submission-input" placeholder="Enter your artist name" maxlength="15">
            
            <div class="game-controls">
                <button id="replay-btn" class="secondary-btn small" style="width:100%; margin-bottom:1rem"><i class="fas fa-play"></i> Watch Instant Replay</button>
                <div style="display:flex; gap:10px; width:100%">
                    <button id="submit-btn" class="primary-btn" style="flex:1">Submit to Contest</button>
                    <button id="skip-btn" class="secondary-btn" style="flex:1">Skip</button>
                </div>
            </div>
        </div>
    `;

    document.body.appendChild(modal);

    document.getElementById('submit-btn').addEventListener('click', () => {
        const username = document.getElementById('username-input').value.trim();
        if (!username) {
            alert("Please enter a name to compete!");
            return;
        }
        playSound('success');
        spawnConfetti();
        setTimeout(() => saveAndSubmit(username), 1000); // Delay for effect
    });

    document.getElementById('skip-btn').addEventListener('click', () => {
        saveLocalOnly();
    });

    document.getElementById('replay-btn').addEventListener('click', () => {
        playReplay();
    });
}

function redrawVisible() {
    // Clear canvas and redraw with full opacity
    ctx.clearRect(0, 0, canvas.width, canvas.height);

    if (window.gameMode === 'xray') {
        ctx.fillStyle = '#000000';
    } else {
        ctx.fillStyle = '#ffffff';
    }
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    ctx.globalAlpha = 1;

    // Redraw all strokes
    drawnStrokes.forEach(stroke => {
        if (stroke.type === 'start') {
            ctx.beginPath();
            ctx.moveTo(stroke.x, stroke.y);
            ctx.lineWidth = stroke.size;
            ctx.strokeStyle = stroke.color;
        } else if (stroke.type === 'draw') {
            ctx.lineTo(stroke.x, stroke.y);
            ctx.stroke();
        } else if (stroke.type === 'end') {
            ctx.beginPath();
        }
    });

    if (window.gameMode === 'xray') {
        canvas.style.filter = 'invert(1)'; // The "Negative" reveal!
    }
}

function saveAndSubmit(username) {
    const drawnImage = canvas.toDataURL();
    const timestamp = new Date().toISOString();

    // 1. Add to Global Leaderboard (Simulation)
    const newEntry = {
        id: Date.now(),
        username: username,
        image: drawnImage,
        likes: 0,
        difficulty: difficulty,
        timestamp: timestamp
    };

    const leaderboard = JSON.parse(localStorage.getItem('globalLeaderboard') || '[]');
    leaderboard.unshift(newEntry);
    localStorage.setItem('globalLeaderboard', JSON.stringify(leaderboard));

    // 2. Save Locally
    saveToHistory(drawnImage, timestamp, "Competition Entry");

    // 3. Redirect
    // 3. Redirect
    if (difficulty === 'daily') {
        window.location.href = 'leaderboard.html?mode=daily&new=true';
    } else {
        window.location.href = 'leaderboard.html?new=true';
    }
}

// ===== EFFECTS =====
function spawnConfetti() {
    for (let i = 0; i < 50; i++) {
        const confetti = document.createElement('div');
        confetti.className = 'confetti';
        confetti.style.left = Math.random() * 100 + 'vw';
        confetti.style.top = '-10px';
        confetti.style.backgroundColor = ['#f00', '#0f0', '#00f', '#ff0', '#0ff'][Math.floor(Math.random() * 5)];
        confetti.style.transform = `rotate(${Math.random() * 360}deg)`;

        document.body.appendChild(confetti);

        const animation = confetti.animate([
            { transform: `translate(0, 0) rotate(0deg)`, opacity: 1 },
            { transform: `translate(${Math.random() * 100 - 50}px, 100vh) rotate(${Math.random() * 720}deg)`, opacity: 0 }
        ], {
            duration: 1000 + Math.random() * 1000,
            easing: 'cubic-bezier(0.25, 0.46, 0.45, 0.94)'
        });

        animation.onfinish = () => confetti.remove();
    }
}

function saveLocalOnly() {
    const drawnImage = canvas.toDataURL();
    const timestamp = new Date().toISOString();

    // Save Locally
    saveToHistory(drawnImage, timestamp, "Private Drawing");

    // Redirect
    window.location.href = 'profile.html';
}

// ===== REPLAY SYSTEM =====
function playReplay() {
    // 1. Get strokes. If we just finished a game, 'drawnStrokes' variable might still be populated if we are on same page?
    // Wait, result.html is a separate page. State is lost.
    // We must load from localStorage "lastGameStrokes" which we need to save.

    const strokes = JSON.parse(localStorage.getItem('lastGameStrokes'));
    const dimensions = JSON.parse(localStorage.getItem('lastGameDimensions')) || { width: 400, height: 350 };

    if (!strokes || !strokes.length) {
        alert("No replay data found. Play a game first!");
        return;
    }

    // Create a full-screen overlay for replay
    const overlay = document.createElement('div');
    overlay.style.position = 'fixed';
    overlay.style.top = '0';
    overlay.style.left = '0';
    overlay.style.width = '100%';
    overlay.style.height = '100%';
    overlay.style.background = 'rgba(0,0,0,0.95)';
    overlay.style.zIndex = '10000';
    overlay.style.display = 'flex';
    overlay.style.flexDirection = 'column';
    overlay.style.alignItems = 'center';
    overlay.style.justifyContent = 'center';

    overlay.innerHTML = `
        <h2 style="color:white; margin-bottom: 20px">Instant Replay</h2>
        <canvas id="replay-canvas" style="background: white; border-radius: 8px; box-shadow: 0 0 20px rgba(255,255,255,0.2)"></canvas>
        <button id="close-replay" class="secondary-btn" style="margin-top: 20px">Close</button>
    `;

    document.body.appendChild(overlay);

    const rCanvas = document.getElementById('replay-canvas');
    const rCtx = rCanvas.getContext('2d');

    // Set exact dimensions from recording
    rCanvas.width = dimensions.width;
    rCanvas.height = dimensions.height;

    // Responsive styling to fit screen
    rCanvas.style.maxWidth = '90vw';
    rCanvas.style.maxHeight = '70vh';
    rCanvas.style.width = 'auto';
    rCanvas.style.height = 'auto';
    rCanvas.style.objectFit = 'contain';

    // Setup context
    rCtx.lineCap = 'round';
    rCtx.lineJoin = 'round';

    // Handle X-Ray Replay
    if (window.gameMode === 'xray' || document.body.classList.contains('xray-theme')) {
        rCanvas.style.filter = 'invert(1)';
        rCtx.fillStyle = '#000000'; // Draw background black
        rCtx.fillRect(0, 0, rCanvas.width, rCanvas.height);
    } else {
        rCtx.fillStyle = '#ffffff'; // Draw background white
        rCtx.fillRect(0, 0, rCanvas.width, rCanvas.height);
    }

    rCtx.globalAlpha = 1;

    // Animation Loop
    let i = 0;
    let speed = 2; // Strokes per frame

    function animate() {
        if (!document.body.contains(overlay)) return;

        for (let k = 0; k < speed; k++) {
            if (i >= strokes.length) break;
            const s = strokes[i];

            if (s.type === 'start') {
                rCtx.beginPath();
                rCtx.moveTo(s.x, s.y);
                rCtx.lineWidth = s.size;
                rCtx.strokeStyle = s.color;
            } else if (s.type === 'draw') {
                rCtx.lineTo(s.x, s.y);
                rCtx.stroke();
            } else if (s.type === 'end') {
                rCtx.beginPath();
            }
            i++;
        }

        if (i < strokes.length) {
            requestAnimationFrame(animate);
        }
    }

    animate();

    document.getElementById('close-replay').addEventListener('click', () => {
        overlay.remove();
    });
}

// Update saveToHistory to include strokes
function saveToHistory(image, date, feedback) {
    const historyItem = {
        id: Date.now(),
        date: date,
        image: image,
        feedback: feedback, // Replacing 'roast' with type/status
        difficulty: difficulty,
        strokes: drawnStrokes // Save strokes!
    };

    let drawingHistory = JSON.parse(localStorage.getItem('drawingHistory')) || [];
    drawingHistory.unshift(historyItem);
    localStorage.setItem('drawingHistory', JSON.stringify(drawingHistory));
}

// Replay Implementation for Result Page (needs to load strokes)
// Since this is a SPA-like structure for the game part but MPA for pages, 
// result.html is actually just a static template in this codebase? 
// No, result.html exists. But the game usually redirects to leaderboard or profile.
// The user might not land on 'result.html' in the current flow (saveAndSubmit -> Leaderboard).
// Let's add Replay to the 'Submission Modal' or 'Profile View'?
// Or just let them replay simply.

function runReplayOnCanvas(strokes) {
    if (!strokes || !strokes.length) return;

    // Clear
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.globalAlpha = 1;

    let i = 0;
    function animateStroke() {
        if (i >= strokes.length) return;
        const s = strokes[i];

        if (s.type === 'start') {
            ctx.beginPath();
            ctx.moveTo(s.x, s.y);
            ctx.lineWidth = s.size;
            ctx.strokeStyle = s.color;
        } else if (s.type === 'draw') {
            ctx.lineTo(s.x, s.y);
            ctx.stroke();
        } else if (s.type === 'end') {
            ctx.beginPath();
        }

        i++;
        // Speed up replay
        if (i % 3 === 0) requestAnimationFrame(animateStroke);
        else animateStroke();
    }
    animateStroke();
}

// ===== GAME CONTROL =====
function restartGame() {
    window.location.href = 'index.html';
}

// ===== ERROR HANDLING =====
window.addEventListener('error', function (e) {
    console.error('Game error:', e.error);
});

// Prevent context menu on canvas
canvas?.addEventListener('contextmenu', function (e) {
    e.preventDefault();
});

// ===== SIDEBAR LOGIC (Shared) =====
function initSidebar() {
    // Inject Toggle Button if it doesn't exist (for older pages)
    const sidebar = document.querySelector('.sidebar');
    if (sidebar && !document.querySelector('.sidebar-toggle-btn')) {
        const toggleBtn = document.createElement('button');
        toggleBtn.className = 'sidebar-toggle-btn';
        toggleBtn.innerHTML = '<i class="fas fa-arrow-left"></i> <span class="toggle-btn-text">Collapse</span>';

        toggleBtn.addEventListener('click', toggleSidebar);
        sidebar.appendChild(toggleBtn);

        // Restore state
        const isCollapsed = localStorage.getItem('sidebarCollapsed') === 'true';
        if (isCollapsed) {
            sidebar.classList.add('collapsed');
            toggleBtn.innerHTML = '<i class="fas fa-arrow-right"></i> <span class="toggle-btn-text">Expand</span>';
        }
    }
}

function toggleSidebar() {
    const sidebar = document.querySelector('.sidebar');
    const toggleBtn = document.querySelector('.sidebar-toggle-btn');

    sidebar.classList.toggle('collapsed');
    const isCollapsed = sidebar.classList.contains('collapsed');

    localStorage.setItem('sidebarCollapsed', isCollapsed);

    if (isCollapsed) {
        toggleBtn.innerHTML = '<i class="fas fa-arrow-right"></i> <span class="toggle-btn-text">Expand</span>';
    } else {
        toggleBtn.innerHTML = '<i class="fas fa-arrow-left"></i> <span class="toggle-btn-text">Collapse</span>';
    }
}

// Run sidebar init
// ===== DAILY CHALLENGE =====
function startDailyChallenge() {
    window.location.href = 'draw.html?mode=daily';
}
