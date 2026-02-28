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
const MIDDLE_PIP = 9;
const RING_TIP = 16;
const RING_PIP = 13;
const PINKY_TIP = 20;
const PINKY_PIP = 17;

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
let isDrawing = false;
let currentColor = '#000000';
let currentBrushSize = 8;
let drawnStrokes = [];
let strokeHistory = [];  // Array of completed strokes, each stroke = [{type,x,y,color,size},...]
let currentStroke = [];
let lastPoint = null;
let smoothPoint = null;
const SMOOTH_FACTOR = 0.35;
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
    drawCtx.lineCap = 'round';
    drawCtx.lineJoin = 'round';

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
    const middleTip = landmarks[MIDDLE_TIP];
    const middlePip = landmarks[MIDDLE_PIP];
    const ringTip = landmarks[RING_TIP];
    const ringPip = landmarks[RING_PIP];
    const pinkyTip = landmarks[PINKY_TIP];
    const pinkyPip = landmarks[PINKY_PIP];

    const dIndex = dist(wrist, indexTip);
    const dMiddle = dist(wrist, middleTip);
    const dRing = dist(wrist, ringTip);
    const dPinky = dist(wrist, pinkyTip);

    const maxOther = Math.max(dMiddle, dRing, dPinky);

    // Index must be clearly extended and much farther than other fingertips
    const indexClearlyFarthest = dIndex > maxOther * 1.4;
    const indexExtended = dIndex > 0.22 && dIndex > dist(wrist, indexPip) * 1.2;

    // Other fingers must be tightly curled (closed fist) - tips very close to PIP
    const fingerTightlyClosed = (tip, pip) => dist(tip, pip) < 0.05;
    const othersCurled = fingerTightlyClosed(middleTip, middlePip) &&
        fingerTightlyClosed(ringTip, ringPip) &&
        fingerTightlyClosed(pinkyTip, pinkyPip);

    return indexExtended && indexClearlyFarthest && othersCurled;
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

    if (result.landmarks && result.landmarks.length > 0) {
        const landmarks = result.landmarks[0];
        const pointingRaw = isIndexPointingGesture(landmarks);
        if (pointingRaw) {
            pointingSmoothCount = Math.min(POINTING_STOP_FRAMES, pointingSmoothCount + 1);
        } else {
            pointingSmoothCount = Math.max(0, pointingSmoothCount - 1);
        }
        const pointing = pointingSmoothCount >= POINTING_START_FRAMES;

        if (SHOW_HAND_DEBUG && debugCtx) {
            drawHandDebug(landmarks, pointing);
        } else if (debugCtx) {
            debugCtx.clearRect(0, 0, debugCanvas.width, debugCanvas.height);
        }

        const indexTip = landmarks[INDEX_TIP];
        const mirroredX = 1 - indexTip.x;
        const canvasX = indexTip.x * drawCanvas.width;
        const canvasY = indexTip.y * drawCanvas.height;

        const rect = drawCanvas.getBoundingClientRect();
        const scale = Math.min(rect.width / drawCanvas.width, rect.height / drawCanvas.height);
        const contentW = drawCanvas.width * scale;
        const contentH = drawCanvas.height * scale;
        const contentLeft = rect.left + (rect.width - contentW) / 2;
        const contentTop = rect.top + (rect.height - contentH) / 2;

        const screenX = contentLeft + mirroredX * contentW;
        const screenY = contentTop + indexTip.y * contentH;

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
                if (isPointing) {
                    isPointing = false;
                    isDrawing = false;
                    currentStroke.push({ type: 'end' });
                    drawnStrokes.push({ type: 'end' });
                    strokeHistory.push([...currentStroke]);
                }
            } else {
                airTapHoldStart = null;
                cursorEl.classList.add('drawing');
                gestureHintEl.classList.add('hidden');

                if (!isPointing) {
                isPointing = true;
                isDrawing = true;
                smoothPoint = { x: canvasX, y: canvasY };
                lastPoint = { x: canvasX, y: canvasY };
                currentStroke = [{ type: 'start', x: canvasX, y: canvasY, color: currentColor, size: currentBrushSize }];
                drawnStrokes.push(currentStroke[0]);
                drawCtx.beginPath();
                drawCtx.moveTo(canvasX, canvasY);
            } else {
                smoothPoint.x += (canvasX - smoothPoint.x) * SMOOTH_FACTOR;
                smoothPoint.y += (canvasY - smoothPoint.y) * SMOOTH_FACTOR;
                const ctrlX = (lastPoint.x + smoothPoint.x) / 2;
                const ctrlY = (lastPoint.y + smoothPoint.y) / 2;
                drawCtx.lineWidth = currentBrushSize;
                drawCtx.strokeStyle = currentColor;
                drawCtx.quadraticCurveTo(ctrlX, ctrlY, smoothPoint.x, smoothPoint.y);
                drawCtx.stroke();
                currentStroke.push({ type: 'draw', x: smoothPoint.x, y: smoothPoint.y, color: currentColor, size: currentBrushSize });
                drawnStrokes.push(currentStroke[currentStroke.length - 1]);
                lastPoint = { x: smoothPoint.x, y: smoothPoint.y };
            }
            }
        } else {
            airTapHoldStart = null;
            cursorEl.classList.remove('drawing');
            if (isPointing) {
                isPointing = false;
                isDrawing = false;
                currentStroke.push({ type: 'end' });
                drawnStrokes.push({ type: 'end' });
                strokeHistory.push([...currentStroke]);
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
            strokeHistory.push([...currentStroke]);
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
    document.getElementById('air-draw-save').addEventListener('click', saveDrawing);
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

    drawCtx.lineCap = 'round';
    drawCtx.lineJoin = 'round';
    let prev = null;
    drawnStrokes.forEach(s => {
        if (s.type === 'start') {
            prev = { x: s.x, y: s.y };
            drawCtx.beginPath();
            drawCtx.moveTo(s.x, s.y);
        } else if (s.type === 'draw') {
            drawCtx.lineWidth = s.size;
            drawCtx.strokeStyle = s.color;
            const ctrlX = (prev.x + s.x) / 2;
            const ctrlY = (prev.y + s.y) / 2;
            drawCtx.quadraticCurveTo(ctrlX, ctrlY, s.x, s.y);
            drawCtx.stroke();
            prev = { x: s.x, y: s.y };
        } else if (s.type === 'end') {
            prev = null;
        }
    });
}

function saveDrawing() {
    const link = document.createElement('a');
    link.download = 'air-draw-' + Date.now() + '.png';
    link.href = drawCanvas.toDataURL('image/png');
    link.click();
}

if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
} else {
    init();
}
