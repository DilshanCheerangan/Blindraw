/**
 * Air Draw - Draw in the air using hand tracking
 * Uses MediaPipe Hand Landmarker for finger detection
 * Gesture: Close fist with index finger extended = draw mode
 */

// MediaPipe will be loaded dynamically to avoid module issues in plain HTML
const VISION_URL = 'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.8/vision_bundle.mjs';
const HAND_MODEL_URL = 'https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task';

// Landmark indices (MediaPipe Hands)
const WRIST = 0;
const INDEX_TIP = 8;
const INDEX_PIP = 6;
const MIDDLE_TIP = 12;
const MIDDLE_PIP = 10;
const RING_TIP = 16;
const RING_PIP = 14;
const PINKY_TIP = 20;
const PINKY_PIP = 18;

// State
let handLandmarker = null;
let video = null;
let outlineCanvas = null;
let drawCanvas = null;
let debugCanvas = null;
let outlineCtx = null;
let drawCtx = null;
let debugCtx = null;
let stream = null;
let lastVideoTime = -1;
let isPointing = false;
let isErasing = false;
let isDrawing = false;
let currentColor = '#000000';
let currentBrushSize = 8;
let drawnStrokes = [];
let strokeHistory = [];  // Array of completed strokes, each stroke = [{type,x,y,color,size},...]
let currentStroke = [];
let lastPoint = null;
let smoothPoint = null;
const SMOOTH_FACTOR = 0.2; // Lower is smoother
const BRUSH_OPACITY = 0.7; // For blending effect
const BRUSH_BLUR = 2; // For softer edges
let animationId = null;
let handLandmarkerInitialized = false;
let airTapHoldStart = null;
let airTapCooldownUntil = 0;
let pointingSmoothCount = 0;
const POINTING_START_FRAMES = 1;
const POINTING_STOP_FRAMES = 2;
const AIR_TAP_DURATION_MS = 600;
const AIR_TAP_COOLDOWN_MS = 800;

// Debug: set to false to hide hand skeleton overlay when done testing
const SHOW_HAND_DEBUG = true;

// Edge Tolerance State
let lastKnownTip = null;
let lastKnownGesture = 'none';
let outOfFrameRecoveryFrames = 0;
const MAX_RECOVERY_FRAMES = 15;

// DOM refs
let loadingEl, errorEl, mainEl, cursorEl, gestureHintEl;

async function init() {
    loadingEl = document.getElementById('air-draw-loading');
    errorEl = document.getElementById('air-draw-error');
    mainEl = document.getElementById('air-draw-main');
    cursorEl = document.getElementById('air-draw-cursor');
    gestureHintEl = document.getElementById('air-draw-gesture-hint');
    video = document.getElementById('air-draw-video');
    outlineCanvas = document.getElementById('air-draw-outline');
    drawCanvas = document.getElementById('air-draw-canvas');
    debugCanvas = document.getElementById('air-draw-debug');

    if (!outlineCanvas || !drawCanvas) return;

    try {
        await initCamera();
        await initHandLandmarker();
        initCanvases();
        setupEventListeners();
        loadingEl.classList.add('hidden');
        mainEl.classList.remove('hidden');
        startDetectionLoop();
    } catch (err) {
        console.error('Air Draw init error:', err);
        showError(err.message);
    }
}

function showError(msg) {
    loadingEl.classList.add('hidden');
    mainEl.classList.add('hidden');
    errorEl.classList.remove('hidden');
    document.getElementById('air-draw-error-msg').textContent = msg || 'Something went wrong';
}

async function initCamera() {
    stream = await navigator.mediaDevices.getUserMedia({
        video: {
            facingMode: 'user',
            width: { ideal: 1280 },
            height: { ideal: 720 }
        },
        audio: false
    });
    video.srcObject = stream;
    await new Promise(resolve => {
        video.onloadedmetadata = () => {
            video.play();
            resolve();
        };
    });
}

async function initHandLandmarker() {
    const vision = await import(VISION_URL);
    const { FilesetResolver, HandLandmarker } = vision;

    const wasm = await FilesetResolver.forVisionTasks(
        'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.8/wasm'
    );

    const handOptions = {
        baseOptions: {
            modelAssetPath: HAND_MODEL_URL,
            delegate: 'GPU'
        },
        numHands: 1,
        minHandDetectionConfidence: 0.6,
        minHandPresenceConfidence: 0.5,
        minTrackingConfidence: 0.5,
        runningMode: 'VIDEO'
    };

    try {
        handLandmarker = await HandLandmarker.createFromOptions(wasm, handOptions);
    } catch (e) {
        handLandmarker = await HandLandmarker.createFromOptions(wasm, {
            ...handOptions,
            baseOptions: {
                modelAssetPath: HAND_MODEL_URL,
                delegate: 'CPU'
            }
        });
    }
    handLandmarkerInitialized = true;
}

function initCanvases() {
    const w = video.videoWidth;
    const h = video.videoHeight;
    if (!w || !h) {
        setTimeout(initCanvases, 100);
        return;
    }

    [outlineCanvas, drawCanvas].forEach(c => {
        c.width = w;
        c.height = h;
    });
    if (debugCanvas) {
        debugCanvas.width = w;
        debugCanvas.height = h;
    }

    outlineCtx = outlineCanvas.getContext('2d');
    drawCtx = drawCanvas.getContext('2d');
    if (debugCanvas) debugCtx = debugCanvas.getContext('2d');

    // Set up oil painting style brush
    drawCtx.lineCap = 'round';
    drawCtx.lineJoin = 'round';
    drawCtx.globalAlpha = BRUSH_OPACITY;

    drawOutlineSketch();
}

function drawOutlineSketch() {
    const w = outlineCanvas.width;
    const h = outlineCanvas.height;
    outlineCtx.strokeStyle = 'rgba(100,100,100,0.6)';
    outlineCtx.lineWidth = 2;
    outlineCtx.beginPath();

    // Simple outline sketch - a house/castle shape as coloring template
    const cx = w / 2;
    const roofTop = h * 0.2;
    const roofLeft = cx - w * 0.35;
    const roofRight = cx + w * 0.35;
    const baseY = h * 0.85;

    // Roof triangle
    outlineCtx.moveTo(roofLeft, baseY - h * 0.4);
    outlineCtx.lineTo(cx, roofTop);
    outlineCtx.lineTo(roofRight, baseY - h * 0.4);
    outlineCtx.closePath();
    outlineCtx.stroke();

    // House body
    outlineCtx.strokeRect(roofLeft + w * 0.05, baseY - h * 0.35, w * 0.6, h * 0.35);

    // Door
    outlineCtx.strokeRect(cx - w * 0.08, baseY - h * 0.2, w * 0.16, h * 0.2);

    // Window left
    outlineCtx.strokeRect(roofLeft + w * 0.15, baseY - h * 0.28, w * 0.12, w * 0.12);

    // Window right
    outlineCtx.strokeRect(roofRight - w * 0.27, baseY - h * 0.28, w * 0.12, w * 0.12);

    outlineCtx.stroke();
}

// MediaPipe hand connections for skeleton drawing
const HAND_CONNECTIONS = [
    [0, 1], [1, 2], [2, 3], [3, 4],
    [0, 5], [5, 6], [6, 7], [7, 8],
    [0, 9], [9, 10], [10, 11], [11, 12],
    [0, 13], [13, 14], [14, 15], [15, 16],
    [0, 17], [17, 18], [18, 19], [19, 20],
    [5, 9], [9, 13], [13, 17]
];

function isIndexPointingGesture(landmarks) {
    if (!landmarks || landmarks.length < 21) return false;

    const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
    const wrist = landmarks[WRIST];
    const indexTip = landmarks[INDEX_TIP];
    const indexPip = landmarks[INDEX_PIP];

    const dIndex = dist(wrist, indexTip);
    const dMiddle = dist(wrist, landmarks[MIDDLE_TIP]);
    const dRing = dist(wrist, landmarks[RING_TIP]);
    const dPinky = dist(wrist, landmarks[PINKY_TIP]);

    const maxOther = Math.max(dMiddle, dRing, dPinky);

    // Index must be clearly extended and farther than other fingertips
    const indexClearlyFarthest = dIndex > maxOther * 1.25;
    const indexExtended = dIndex > 0.2 && dIndex > dist(wrist, indexPip) * 1.2;

    // A finger is curled if its tip is closer to the wrist than its PIP joint (with a small margin)
    // This works correctly whether loosely curled or tightly closed.
    const isCurled = (tipIdx, pipIdx) => dist(wrist, landmarks[tipIdx]) < dist(wrist, landmarks[pipIdx]) * 1.15;

    const othersCurled = isCurled(MIDDLE_TIP, MIDDLE_PIP) &&
        isCurled(RING_TIP, RING_PIP) &&
        isCurled(PINKY_TIP, PINKY_PIP);

    return indexExtended && indexClearlyFarthest && othersCurled;
}

// 2 Fingers extended (Index, Middle), ring and pinky curled
function isEraserGesture(landmarks) {
    if (!landmarks || landmarks.length < 21) return false;

    const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
    const wrist = landmarks[WRIST];

    // Check if fingers are extended (tip further from wrist than PIP)
    const isExtended = (tipIdx, pipIdx) => dist(wrist, landmarks[tipIdx]) > dist(wrist, landmarks[pipIdx]) * 1.15;

    // Check if finger is curled (tip closer to wrist than PIP)
    const isCurled = (tipIdx, pipIdx) => dist(wrist, landmarks[tipIdx]) < dist(wrist, landmarks[pipIdx]) * 1.15;

    const indexExtended = isExtended(INDEX_TIP, INDEX_PIP);
    const middleExtended = isExtended(MIDDLE_TIP, MIDDLE_PIP);
    const ringCurled = isCurled(RING_TIP, RING_PIP);
    const pinkyCurled = isCurled(PINKY_TIP, PINKY_PIP);

    // Check if extended fingers are close to each other (grouped together)
    const fingersGrouped = dist(landmarks[INDEX_TIP], landmarks[MIDDLE_TIP]) < 0.15;

    return indexExtended && middleExtended && ringCurled && pinkyCurled && fingersGrouped;
}

function drawHandDebug(landmarks, isPointing) {
    if (!debugCtx || !debugCanvas) return;
    const w = debugCanvas.width;
    const h = debugCanvas.height;
    debugCtx.clearRect(0, 0, w, h);

    const toCanvas = (p) => ({ x: p.x * w, y: p.y * h });

    debugCtx.strokeStyle = isPointing ? '#00ff00' : '#ff0066';
    debugCtx.lineWidth = 2;
    HAND_CONNECTIONS.forEach(([i, j]) => {
        const a = toCanvas(landmarks[i]);
        const b = toCanvas(landmarks[j]);
        debugCtx.beginPath();
        debugCtx.moveTo(a.x, a.y);
        debugCtx.lineTo(b.x, b.y);
        debugCtx.stroke();
    });

    landmarks.forEach((p, i) => {
        const pt = toCanvas(p);
        debugCtx.beginPath();
        debugCtx.arc(pt.x, pt.y, 4, 0, Math.PI * 2);
        debugCtx.fillStyle = i === INDEX_TIP ? '#ffff00' : (isPointing ? '#00ff00' : '#ff0066');
        debugCtx.fill();
    });
}

function videoToCanvasCoords(x, y) {
    const rect = drawCanvas.getBoundingClientRect();
    const scaleX = drawCanvas.width / rect.width;
    const scaleY = drawCanvas.height / rect.height;
    return {
        x: (x - rect.left) * scaleX,
        y: (y - rect.top) * scaleY
    };
}

function detectAndDraw() {
    if (!video.videoWidth || !handLandmarker) return;

    const now = performance.now() / 1000;
    if (now <= lastVideoTime) {
        animationId = requestAnimationFrame(detectAndDraw);
        return;
    }
    lastVideoTime = now;

    const result = handLandmarker.detectForVideo(video, now);

    let activeLandmarks = null;
    let pointingRaw = false;
    let erasingRaw = false;

    if (result.landmarks && result.landmarks.length > 0) {
        activeLandmarks = result.landmarks[0];
        pointingRaw = isIndexPointingGesture(activeLandmarks);
        erasingRaw = isEraserGesture(activeLandmarks);

        // Save state for edge recovery
        if (activeLandmarks[INDEX_TIP] || activeLandmarks[MIDDLE_TIP]) {
            lastKnownTip = isErasing ? activeLandmarks[MIDDLE_TIP] : activeLandmarks[INDEX_TIP];
            lastKnownGesture = erasingRaw ? 'erase' : (pointingRaw ? 'draw' : 'none');
            outOfFrameRecoveryFrames = 0;
        }
    } else {
        // Hand tracking lost. Apply edge tolerance if we were near the bottom edge.
        if (lastKnownTip && lastKnownTip.y > 0.75 && lastKnownGesture !== 'none' && outOfFrameRecoveryFrames < MAX_RECOVERY_FRAMES) {
            outOfFrameRecoveryFrames++;
            // Artificially maintain the last known tracking state, but push it slightly further down to simulate continuing motion off-screen.
            const extrapolatedY = lastKnownTip.y + (0.01 * outOfFrameRecoveryFrames);
            lastKnownTip = { x: lastKnownTip.x, y: extrapolatedY, z: lastKnownTip.z };

            pointingRaw = (lastKnownGesture === 'draw');
            erasingRaw = (lastKnownGesture === 'erase');
            // Mock landmarks enough just to keep the tracking Tip alive for coordinate logic below
            activeLandmarks = [];
            activeLandmarks[INDEX_TIP] = lastKnownTip;
            activeLandmarks[MIDDLE_TIP] = lastKnownTip;
        } else {
            // Truly lost tracking
            lastKnownTip = null;
            lastKnownGesture = 'none';
            outOfFrameRecoveryFrames = 0;
            pointingSmoothCount = 0;
            if (isPointing) {
                isPointing = false;
                isDrawing = false;
                currentStroke.push({ type: 'end' });
                drawnStrokes.push({ type: 'end' });
                if (currentStroke.length > 2) strokeHistory.push([...currentStroke]);
            }
        }
    }

    if (activeLandmarks) {
        // Prefer erasing if both seem somewhat true
        if (erasingRaw) {
            pointingSmoothCount = Math.min(POINTING_STOP_FRAMES, pointingSmoothCount + 1);
            isErasing = true;
        } else if (pointingRaw) {
            pointingSmoothCount = Math.min(POINTING_STOP_FRAMES, pointingSmoothCount + 1);
            isErasing = false;
        } else {
            pointingSmoothCount = Math.max(0, pointingSmoothCount - 1);
            isErasing = false;
        }

        const pointing = pointingSmoothCount >= POINTING_START_FRAMES;

        if (SHOW_HAND_DEBUG && debugCtx && result.landmarks && result.landmarks.length > 0) {
            drawHandDebug(activeLandmarks, pointing);
        } else if (debugCtx) {
            debugCtx.clearRect(0, 0, debugCanvas.width, debugCanvas.height);
        }

        // Determine tracking point based on mode
        const trackingTip = activeLandmarks[isErasing ? MIDDLE_TIP : INDEX_TIP];
        const mirroredX = 1 - trackingTip.x;
        const canvasX = trackingTip.x * drawCanvas.width;

        // Edge extension: Allow the user to "draw" further down than the strict canvas height if they go off-screen
        let boundedY = trackingTip.y;
        if (boundedY > 1) {
            boundedY = 1; // Clamp it at the visual bottom of the canvas so the line hits the very edge
        }
        const canvasY = boundedY * drawCanvas.height;

        const rect = drawCanvas.getBoundingClientRect();
        const scale = Math.min(rect.width / drawCanvas.width, rect.height / drawCanvas.height);
        const contentW = drawCanvas.width * scale;
        const contentH = drawCanvas.height * scale;
        const contentLeft = rect.left + (rect.width - contentW) / 2;
        const contentTop = rect.top + (rect.height - contentH) / 2;

        const screenX = contentLeft + mirroredX * contentW;
        const screenY = contentTop + trackingTip.y * contentH;

        cursorEl.style.left = screenX + 'px';
        cursorEl.style.top = screenY + 'px';
        cursorEl.classList.remove('hidden');

        if (pointing) {
            // Check if pointing at tools area - if so, air-tap to select (don't draw)
            const elementUnder = document.elementFromPoint(screenX, screenY);
            const isOverTools = elementUnder && (
                elementUnder.closest('.air-draw-color') ||
                elementUnder.closest('.air-draw-brush') ||
                elementUnder.closest('.air-draw-actions')
            );

            if (isOverTools) {
                // ... (Toolbar interaction remains the same)
                const now = Date.now();
                if (now < airTapCooldownUntil) {
                    airTapHoldStart = null;
                } else {
                    airTapHoldStart = airTapHoldStart || now;
                    if (now - airTapHoldStart >= AIR_TAP_DURATION_MS) {
                        elementUnder.closest('.air-draw-color, .air-draw-brush, button')?.click();
                        airTapHoldStart = null;
                        airTapCooldownUntil = now + AIR_TAP_COOLDOWN_MS;
                    }
                }
                cursorEl.classList.remove('drawing');
                // Eraser class check
                cursorEl.classList.remove('erasing');

                if (isPointing) {
                    isPointing = false;
                    isDrawing = false;
                    currentStroke.push({ type: 'end' });
                    drawnStrokes.push({ type: 'end' });
                    if (currentStroke.length > 2) strokeHistory.push([...currentStroke]);
                }
            } else {
                airTapHoldStart = null;

                // Transition handler: If switching between erasing and drawing, force a new stroke
                if (isPointing && (
                    (isErasing && cursorEl.classList.contains('drawing')) ||
                    (!isErasing && cursorEl.classList.contains('erasing'))
                )) {
                    isPointing = false;
                    isDrawing = false;
                    currentStroke.push({ type: 'end' });
                    drawnStrokes.push({ type: 'end' });
                    if (currentStroke.length > 2) strokeHistory.push([...currentStroke]);
                }

                if (isErasing) {
                    cursorEl.classList.remove('drawing');
                    cursorEl.classList.add('erasing');
                    cursorEl.innerHTML = '<i class="fas fa-eraser"></i>';
                } else {
                    cursorEl.classList.add('drawing');
                    cursorEl.classList.remove('erasing');
                    cursorEl.innerHTML = '<i class="fas fa-pen"></i>';
                }
                gestureHintEl.classList.add('hidden');

                if (!isPointing) {
                    // Start new stroke
                    isPointing = true;
                    isDrawing = true;
                    smoothPoint = { x: canvasX, y: canvasY };
                    lastPoint = { x: canvasX, y: canvasY };

                    const strokeType = isErasing ? 'erase' : 'draw';
                    currentStroke = [{ type: 'start', mode: strokeType, x: canvasX, y: canvasY, color: currentColor, size: currentBrushSize }];
                    drawnStrokes.push(currentStroke[0]);
                    drawCtx.beginPath();
                    drawCtx.moveTo(canvasX, canvasY);
                } else {
                    // Continue stroke
                    smoothPoint.x += (canvasX - smoothPoint.x) * SMOOTH_FACTOR;
                    smoothPoint.y += (canvasY - smoothPoint.y) * SMOOTH_FACTOR;
                    const ctrlX = (lastPoint.x + smoothPoint.x) / 2;
                    const ctrlY = (lastPoint.y + smoothPoint.y) / 2;

                    if (isErasing) {
                        drawCtx.globalCompositeOperation = 'destination-out';
                        drawCtx.lineWidth = Math.max(currentBrushSize * 2, 40); // Make eraser large
                        drawCtx.strokeStyle = 'rgba(0,0,0,1)';
                        drawCtx.shadowColor = 'transparent';
                        drawCtx.shadowBlur = 0;
                        drawCtx.globalAlpha = 1.0;
                    } else {
                        drawCtx.globalCompositeOperation = 'source-over';
                        drawCtx.lineWidth = currentBrushSize;
                        drawCtx.strokeStyle = currentColor;
                        drawCtx.shadowColor = currentColor;
                        drawCtx.shadowBlur = BRUSH_BLUR;
                        drawCtx.globalAlpha = BRUSH_OPACITY;
                    }

                    drawCtx.quadraticCurveTo(ctrlX, ctrlY, smoothPoint.x, smoothPoint.y);
                    drawCtx.stroke();

                    const strokeData = {
                        type: 'draw',
                        mode: isErasing ? 'erase' : 'draw',
                        x: smoothPoint.x,
                        y: smoothPoint.y,
                        color: currentColor,
                        size: isErasing ? Math.max(currentBrushSize * 2, 40) : currentBrushSize
                    };
                    currentStroke.push(strokeData);
                    drawnStrokes.push(strokeData);
                    lastPoint = { x: smoothPoint.x, y: smoothPoint.y };

                    // Reset blending mode just in case
                    drawCtx.globalCompositeOperation = 'source-over';
                }
            }
        } else {
            airTapHoldStart = null;
            cursorEl.classList.remove('drawing');
            cursorEl.classList.remove('erasing');

            if (isPointing) {
                isPointing = false;
                isDrawing = false;
                currentStroke.push({ type: 'end' });
                drawnStrokes.push({ type: 'end' });
                if (currentStroke.length > 2) strokeHistory.push([...currentStroke]);
            }
        }
    } else {
        if (debugCtx && debugCanvas) debugCtx.clearRect(0, 0, debugCanvas.width, debugCanvas.height);
        airTapHoldStart = null;
        cursorEl.classList.add('hidden');
        gestureHintEl.classList.remove('hidden');
        if (isPointing) {
            isPointing = false;
            isDrawing = false;
            currentStroke.push({ type: 'end' });
            drawnStrokes.push({ type: 'end' });
            if (currentStroke.length > 2) strokeHistory.push([...currentStroke]);
        }
    }

    animationId = requestAnimationFrame(detectAndDraw);
}

function startDetectionLoop() {
    if (animationId) cancelAnimationFrame(animationId);
    lastVideoTime = -1;
    detectAndDraw();
}

function setupEventListeners() {
    document.querySelectorAll('.air-draw-color').forEach(el => {
        el.addEventListener('click', () => {
            document.querySelectorAll('.air-draw-color').forEach(c => c.classList.remove('active'));
            el.classList.add('active');
            currentColor = el.dataset.color;
            cursorEl.style.color = currentColor;
        });
    });

    document.querySelectorAll('.air-draw-brush').forEach(el => {
        el.addEventListener('click', () => {
            document.querySelectorAll('.air-draw-brush').forEach(b => b.classList.remove('active'));
            el.classList.add('active');
            currentBrushSize = parseInt(el.dataset.size);
        });
    });

    document.getElementById('air-draw-clear').addEventListener('click', clearCanvas);
    document.getElementById('air-draw-undo').addEventListener('click', undoLastStroke);
    document.getElementById('air-draw-save-gallery').addEventListener('click', saveToGallery);
    document.getElementById('air-draw-snapshot').addEventListener('click', takeSnapshot);
    document.getElementById('air-draw-retry').addEventListener('click', () => location.reload());

    cursorEl.style.color = currentColor;
}

function clearCanvas() {
    drawCtx.clearRect(0, 0, drawCanvas.width, drawCanvas.height);
    drawnStrokes = [];
    strokeHistory = [];
}

function undoLastStroke() {
    if (strokeHistory.length === 0) return;
    strokeHistory.pop();
    redrawFromHistory();
}

function redrawFromHistory() {
    drawCtx.clearRect(0, 0, drawCanvas.width, drawCanvas.height);
    drawnStrokes = strokeHistory.flatMap(s => s);

    // Restore oil painting style
    drawCtx.lineCap = 'round';
    drawCtx.lineJoin = 'round';
    drawCtx.globalAlpha = BRUSH_OPACITY;

    let prev = null;
    drawnStrokes.forEach(s => {
        if (s.type === 'start') {
            prev = { x: s.x, y: s.y };
            drawCtx.beginPath();
            drawCtx.moveTo(s.x, s.y);
        } else if (s.type === 'draw') {
            if (s.mode === 'erase') {
                drawCtx.globalCompositeOperation = 'destination-out';
                drawCtx.lineWidth = s.size;
                drawCtx.strokeStyle = 'rgba(0,0,0,1)';
                drawCtx.shadowColor = 'transparent';
                drawCtx.shadowBlur = 0;
                drawCtx.globalAlpha = 1.0;
            } else {
                drawCtx.globalCompositeOperation = 'source-over';
                drawCtx.lineWidth = s.size;
                drawCtx.strokeStyle = s.color;
                drawCtx.shadowColor = s.color;
                drawCtx.shadowBlur = BRUSH_BLUR;
                drawCtx.globalAlpha = BRUSH_OPACITY;
            }

            const ctrlX = (prev.x + s.x) / 2;
            const ctrlY = (prev.y + s.y) / 2;
            drawCtx.quadraticCurveTo(ctrlX, ctrlY, s.x, s.y);
            drawCtx.stroke();
            prev = { x: s.x, y: s.y };

            drawCtx.globalCompositeOperation = 'source-over';
        } else if (s.type === 'end') {
            prev = null;
        }
    });
}

function takeSnapshot() {
    if (!video.videoWidth) return;

    // Create an offscreen composite canvas
    const offCanvas = document.createElement('canvas');
    offCanvas.width = video.videoWidth;
    offCanvas.height = video.videoHeight;
    const ctx = offCanvas.getContext('2d');

    // Mimic the CSS transform: scaleX(-1) so it saves identical to what the user sees
    ctx.translate(offCanvas.width, 0);
    ctx.scale(-1, 1);

    // Draw components back to front
    ctx.drawImage(video, 0, 0, offCanvas.width, offCanvas.height);
    ctx.drawImage(outlineCanvas, 0, 0, offCanvas.width, offCanvas.height);
    ctx.drawImage(drawCanvas, 0, 0, offCanvas.width, offCanvas.height);

    // Download the composite image
    const link = document.createElement('a');
    link.download = 'air-draw-snapshot-' + Date.now() + '.png';
    link.href = offCanvas.toDataURL('image/png');
    link.click();
}

function saveToGallery() {
    const dataUrl = drawCanvas.toDataURL('image/png');
    const existing = JSON.parse(localStorage.getItem('blindraw_gallery')) || [];
    existing.push({
        id: Date.now(),
        src: dataUrl,
        date: new Date().toISOString(),
        gameType: 'Air Draw'
    });
    localStorage.setItem('blindraw_gallery', JSON.stringify(existing));
    alert('Successfully saved to your in-app Gallery!');
}

if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
} else {
    init();
}
