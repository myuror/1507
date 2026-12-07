const canvas = document.getElementById('orbitCanvas');
const ctx = canvas.getContext('2d');

const chartCanvas = document.getElementById('chartCanvas');
const chartCtx = chartCanvas.getContext('2d');

// Интерфейс
const sliderManeuver = document.getElementById('maneuverAngle');
const sliderInclination = document.getElementById('targetInclination');
const inputFuelLimit = document.getElementById('fuelLimit');
const valManeuver = document.getElementById('valManeuver');
const valInclination = document.getElementById('valInclination');

const btnStart = document.getElementById('btnStart');
const btnReset = document.getElementById('btnReset');
const telPos = document.getElementById('telPos');
const resDeltaV = document.getElementById('resDeltaV');
const resIdealV = document.getElementById('resIdealV');
const statusMessage = document.getElementById('statusMessage');

// Параметры 3D камеры
let camera = { Beta: 0.48, Alpha: 0.55 };
let isDragging = false;
let previousMousePosition = { x: 0, y: 0 };

// Звёздный фон
const stars = Array.from({ length: 55 }, () => ({
    x: Math.random(),
    y: Math.random(),
    r: Math.random() * 1.3 + 0.4,
    alpha: Math.random() * 0.7 + 0.3
}));

const ORBIT_SPEED = 300;
let ORBIT_RADIUS = 130;
let view3D = { w: 400, h: 400 };
let viewChart = { w: 400, h: 160 };

let state = {
    running: false,
    shipAngle: 0,
    maneuverAngle: 0,
    deltaI: 30,
    maneuverDone: false
};

function resizeCanvases() {
    const dpr = window.devicePixelRatio || 1;

    const rect3D = canvas.getBoundingClientRect();
    const w3D = rect3D.width > 10 ? rect3D.width : 400;
    const h3D = rect3D.height > 10 ? rect3D.height : 400;

    view3D = { w: w3D, h: h3D };
    canvas.width = Math.round(w3D * dpr);
    canvas.height = Math.round(h3D * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ORBIT_RADIUS = Math.min(w3D, h3D) * 0.38;

    const rectChart = chartCanvas.getBoundingClientRect();
    const wChart = rectChart.width > 10 ? rectChart.width : 400;
    const hChart = rectChart.height > 10 ? rectChart.height : 160;

    viewChart = { w: wChart, h: hChart };
    chartCanvas.width = Math.round(wChart * dpr);
    chartCanvas.height = Math.round(hChart * dpr);
    chartCtx.setTransform(dpr, 0, 0, dpr, 0, 0);

    draw();
    drawChart();
}

window.addEventListener('resize', resizeCanvases);

// Единая функция 3D-трансформации (координаты экрана + реальная глубина относительно камеры)
function transform3D(x, y, z) {
    // Поворот вокруг вертикальной оси Y (Alpha)
    const x1 = x * Math.cos(camera.Alpha) - z * Math.sin(camera.Alpha);
    const z1 = x * Math.sin(camera.Alpha) + z * Math.cos(camera.Alpha);

    // Поворот вокруг горизонтальной оси X (Beta)
    const y2 = y * Math.cos(camera.Beta) - z1 * Math.sin(camera.Beta);
    const z2 = y * Math.sin(camera.Beta) + z1 * Math.cos(camera.Beta);

    return {
        x: view3D.w / 2 + x1,
        y: view3D.h / 2 - y2,
        z: z2 // z2 < 0 — перед Землёй, z2 >= 0 — за Землёй
    };
}

// Вычисление точки в 3D для исходной или повёрнутой орбиты
// Новая орбита поворачивается на угол diDeg вокруг оси, проходящей через точку манёвра!
function getOrbitPoint3D(deg, isTargetOrbit) {
    const rad = deg * Math.PI / 180;
    const x0 = ORBIT_RADIUS * Math.cos(rad);
    const z0 = ORBIT_RADIUS * Math.sin(rad);

    if (!isTargetOrbit) {
        return { x: x0, y: 0, z: z0 };
    }

    // Ось вращения (линия узлов нового манёвра) проходит через точку maneuverAngle
    const mRad = state.maneuverAngle * Math.PI / 180;
    const ux = Math.cos(mRad);
    const uz = Math.sin(mRad);

    // Разложение вектора (x0, 0, z0) вдоль оси манёвра и перпендикулярно ей
    const parallel = x0 * ux + z0 * uz;
    const perpX = x0 - parallel * ux;
    const perpZ = z0 - parallel * uz;

    const diRad = state.deltaI * Math.PI / 180;
    const cosI = Math.cos(diRad);
    const sinI = Math.sin(diRad);

    // Знак для сохранения корректной ориентации нормали
    const crossY = ux * z0 - uz * x0;

    return {
        x: parallel * ux + perpX * cosI,
        y: crossY * sinI,
        z: parallel * uz + perpZ * cosI
    };
}

function updateValues() {
    state.maneuverAngle = parseInt(sliderManeuver.value) || 0;
    state.deltaI = parseInt(sliderInclination.value) || 30;
    valManeuver.innerText = state.maneuverAngle;
    valInclination.innerText = state.deltaI;
    draw();
    drawChart();
}

sliderManeuver.addEventListener('input', updateValues);
sliderInclination.addEventListener('input', updateValues);
inputFuelLimit.addEventListener('input', drawChart);

function calculateDeltaV(uDeg, diDeg) {
    const di = diDeg * Math.PI / 180;
    const angleToNode = Math.min(uDeg % 180, 180 - (uDeg % 180));
    const lossFactor = 1 + (angleToNode / 45) * 0.85;

    const idealDV = 2 * ORBIT_SPEED * Math.sin(di / 2);
    const actualDV = idealDV * lossFactor;

    return { ideal: Math.round(idealDV), actual: Math.round(actualDV) };
}

// --- СВЕТЛАЯ ДЕТАЛИЗИРОВАННАЯ ЗЕМЛЯ ---
function drawEarth(cx, cy, r) {
    ctx.save();

    // 1. Свечение атмосферы
    const atmoGrad = ctx.createRadialGradient(cx, cy, r * 0.92, cx, cy, r * 1.42);
    atmoGrad.addColorStop(0, 'rgba(96, 165, 250, 0.55)');
    atmoGrad.addColorStop(0.5, 'rgba(56, 189, 248, 0.18)');
    atmoGrad.addColorStop(1, 'rgba(56, 189, 248, 0)');
    ctx.beginPath();
    ctx.arc(cx, cy, r * 1.42, 0, Math.PI * 2);
    ctx.fillStyle = atmoGrad;
    ctx.fill();

    // 2. Яркий океан
    const oceanGrad = ctx.createRadialGradient(cx - r * 0.35, cy - r * 0.35, r * 0.1, cx, cy, r);
    oceanGrad.addColorStop(0, '#7dd3fc');
    oceanGrad.addColorStop(0.45, '#2563eb');
    oceanGrad.addColorStop(1, '#1e3a8a');
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.fillStyle = oceanGrad;
    ctx.fill();

    ctx.clip();

    // Сдвиг материков при вращении камеры
    const shiftX = Math.sin(camera.Alpha) * r * 0.45;
    const shiftY = Math.cos(camera.Beta) * r * 0.2;

    // 3. Материки
    ctx.fillStyle = '#22c55e';
    ctx.beginPath();
    ctx.ellipse(cx - r * 0.25 + shiftX, cy - r * 0.15 + shiftY, r * 0.42, r * 0.3, 0.4, 0, Math.PI * 2);
    ctx.fill();

    ctx.beginPath();
    ctx.ellipse(cx + r * 0.32 + shiftX, cy + r * 0.22 + shiftY, r * 0.32, r * 0.4, -0.3, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#86efac';
    ctx.beginPath();
    ctx.ellipse(cx - r * 0.2 + shiftX, cy - r * 0.05 + shiftY, r * 0.16, r * 0.11, 0.2, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#eab308';
    ctx.beginPath();
    ctx.ellipse(cx + r * 0.12 + shiftX, cy + r * 0.38 + shiftY, r * 0.12, r * 0.06, -0.1, 0, Math.PI * 2);
    ctx.fill();

    // 4. Облака
    ctx.fillStyle = 'rgba(255, 255, 255, 0.35)';
    ctx.beginPath();
    ctx.ellipse(cx - r * 0.35 + shiftX * 0.5, cy - r * 0.3, r * 0.58, r * 0.14, 0.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.ellipse(cx + r * 0.2 + shiftX * 0.5, cy - r * 0.48, r * 0.42, r * 0.1, -0.1, 0, Math.PI * 2);
    ctx.fill();

    // 5. Мягкая полутень с краю (без затемнения всей планеты)
    const shadowGrad = ctx.createRadialGradient(cx - r * 0.4, cy - r * 0.4, r * 0.55, cx + r * 0.25, cy + r * 0.25, r * 1.15);
    shadowGrad.addColorStop(0, 'rgba(0, 0, 0, 0)');
    shadowGrad.addColorStop(0.65, 'rgba(15, 23, 42, 0.22)');
    shadowGrad.addColorStop(1, 'rgba(15, 23, 42, 0.55)');
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.fillStyle = shadowGrad;
    ctx.fill();

    // 6. Солнечный блик
    const highlightGrad = ctx.createRadialGradient(cx - r * 0.4, cy - r * 0.4, 0, cx - r * 0.4, cy - r * 0.4, r * 0.45);
    highlightGrad.addColorStop(0, 'rgba(255, 255, 255, 0.45)');
    highlightGrad.addColorStop(1, 'rgba(255, 255, 255, 0)');
    ctx.beginPath();
    ctx.arc(cx - r * 0.4, cy - r * 0.4, r * 0.45, 0, Math.PI * 2);
    ctx.fillStyle = highlightGrad;
    ctx.fill();

    ctx.restore();
}

// Отрисовка космического аппарата
function drawSpacecraft(x, y, headingAngleRad) {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(headingAngleRad);

    // Огненный шлейф при манёвре
    if (state.running && !state.maneuverDone && Math.abs(state.shipAngle - state.maneuverAngle) <= 8) {
        ctx.beginPath();
        ctx.moveTo(-6, -3);
        ctx.lineTo(-17, 0);
        ctx.lineTo(-6, 3);
        ctx.fillStyle = '#f59e0b';
        ctx.fill();
    }

    // Штанга солнечных батарей
    ctx.strokeStyle = '#94a3b8';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(0, -14);
    ctx.lineTo(0, 14);
    ctx.stroke();

    // Солнечные батареи
    ctx.fillStyle = '#0284c7';
    ctx.strokeStyle = '#bae6fd';
    ctx.lineWidth = 0.8;
    ctx.fillRect(-3.5, -14, 7, 9);
    ctx.strokeRect(-3.5, -14, 7, 9);
    ctx.fillRect(-3.5, 5, 7, 9);
    ctx.strokeRect(-3.5, 5, 7, 9);

    // Корпус
    ctx.fillStyle = '#e2e8f0';
    ctx.strokeStyle = '#334155';
    ctx.fillRect(-4.5, -4.5, 9, 9);
    ctx.strokeRect(-4.5, -4.5, 9, 9);

    // Сопло
    ctx.fillStyle = '#475569';
    ctx.beginPath();
    ctx.moveTo(-4.5, -2.5);
    ctx.lineTo(-7, -3.5);
    ctx.lineTo(-7, 3.5);
    ctx.lineTo(-4.5, 2.5);
    ctx.closePath();
    ctx.fill();

    // Антенна
    ctx.beginPath();
    ctx.arc(5, 0, 2, -Math.PI / 2, Math.PI / 2);
    ctx.strokeStyle = '#f8fafc';
    ctx.stroke();

    ctx.restore();
}

// Сплошная отрисовка переднего/заднего полукольца орбиты без прорезей
function drawOrbitLayer(isTargetOrbit, color, lineWidth, isFront) {
    const step = 1; // Шаг 1 градус исключает разрывы и ступеньки
    const points = [];

    for (let a = 0; a <= 360; a += step) {
        const p3d = getOrbitPoint3D(a, isTargetOrbit);
        points.push(transform3D(p3d.x, p3d.y, p3d.z));
    }

    ctx.save();
    ctx.beginPath();
    ctx.strokeStyle = color;
    ctx.lineWidth = lineWidth;
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';

    let isDrawing = false;

    for (let i = 0; i < points.length; i++) {
        const pt = points[i];
const inLayer = isFront ? (pt.z < 0) : (pt.z >= 0);
if (inLayer) {
if (!isDrawing) {
// Если это не начало массива, дотягиваемся от предыдущей пограничной точки, чтобы не было щели
if (i > 0) {
ctx.moveTo(points[i - 1].x, points[i - 1].y);
ctx.lineTo(pt.x, pt.y);
} else {
ctx.moveTo(pt.x, pt.y);
}
isDrawing = true;
} else {
ctx.lineTo(pt.x, pt.y);
}
} else {
if (isDrawing) {
// Замыкаем сегмент на пограничной точке
ctx.lineTo(pt.x, pt.y);
isDrawing = false;
}
}
}
ctx.stroke();
ctx.restore();
}
function draw() {
const { w, h } = view3D;
ctx.clearRect(0, 0, w, h);
// Звёзды
stars.forEach(s => {
ctx.beginPath();
ctx.arc(s.x * w, s.y * h, s.r, 0, Math.PI * 2);
ctx.fillStyle = rgba(255, 255, 255, ${s.alpha});
ctx.fill();
});
// === 1. ЗАДНИЙ ПЛАН (За Землёй, z >= 0) ===
drawOrbitLayer(false, 'rgba(148, 163, 184, 0.55)', 1.5, false); // Исходная орбита
drawOrbitLayer(true, '#10b981', 2, false); // Новая орбита
// Точка манёвра (лежит на пересечении обеих орбит)
const mPos3D = getOrbitPoint3D(state.maneuverAngle, false);
const mPt = transform3D(mPos3D.x, mPos3D.y, mPos3D.z);
if (mPt.z >= 0) {
drawManeuverMarker(mPt.x, mPt.y);
}
// Позиция КА
const shipPos3D = getOrbitPoint3D(state.shipAngle, state.maneuverDone);
const currPt = transform3D(shipPos3D.x, shipPos3D.y, shipPos3D.z);
const nextPos3D = getOrbitPoint3D((state.shipAngle + 2) % 360, state.maneuverDone);
const nextPt = transform3D(nextPos3D.x, nextPos3D.y, nextPos3D.z);
const heading = Math.atan2(nextPt.y - currPt.y, nextPt.x - currPt.x);
if (currPt.z >= 0) {
drawSpacecraft(currPt.x, currPt.y, heading);
}
// === 2. ЦЕНТР СЦЕНЫ (Земля) ===
const planetPos = transform3D(0, 0, 0);
drawEarth(planetPos.x, planetPos.y, Math.max(18, ORBIT_RADIUS * 0.24));
// === 3. ПЕРЕДНИЙ ПЛАН (Перед Землёй, z < 0) ===
drawOrbitLayer(false, 'rgba(148, 163, 184, 0.65)', 1.5, true); // Исходная орбита
drawOrbitLayer(true, '#10b981', 2.2, true); // Новая орбита
if (mPt.z < 0) {
drawManeuverMarker(mPt.x, mPt.y);
}
if (currPt.z < 0) {
drawSpacecraft(currPt.x, currPt.y, heading);
}
}
function drawManeuverMarker(x, y) {
ctx.beginPath();
ctx.arc(x, y, 5, 0, 2 * Math.PI);
ctx.fillStyle = '#f59e0b';
ctx.fill();
ctx.strokeStyle = '#fff';
ctx.lineWidth = 1.2;
ctx.stroke();
}
// График зависимости ΔV от угла
function drawChart() {
const { w, h } = viewChart;
chartCtx.clearRect(0, 0, w, h);
const padL = 28, padR = 10, padT = 8, padB = 16;
const plotW = w - padL - padR;
const plotH = h - padT - padB;
if (plotW <= 0 || plotH <= 0) return;
const maxDV = 650;
const budget = parseInt(inputFuelLimit.value) || 220;
// Сетка
chartCtx.strokeStyle = 'rgba(255,255,255,0.08)';
chartCtx.fillStyle = '#64748b';
chartCtx.font = '9px monospace';
chartCtx.lineWidth = 1;
[0, 300, 600].forEach(val => {
const y = padT + plotH - (val / maxDV) * plotH;
chartCtx.beginPath();
chartCtx.moveTo(padL, y);
chartCtx.lineTo(w - padR, y);
chartCtx.stroke();
chartCtx.fillText(val, 2, y + 3);
});
[0, 90, 180, 270, 360].forEach(deg => {
const x = padL + (deg / 360) * plotW;
chartCtx.fillText(deg + '°', x - 8, h - 3);
});
// Красная линия бюджета
if (budget <= maxDV) {
const yBudget = padT + plotH - (budget / maxDV) * plotH;
chartCtx.beginPath();
chartCtx.moveTo(padL, yBudget);
chartCtx.lineTo(w - padR, yBudget);
chartCtx.strokeStyle = '#ef4444';
chartCtx.setLineDash([4, 3]);
chartCtx.stroke();
chartCtx.setLineDash([]);
}
// Кривая ΔV(u)
chartCtx.beginPath();
for (let deg = 0; deg <= 360; deg += 4) {
const dv = calculateDeltaV(deg, state.deltaI).actual;
const x = padL + (deg / 360) * plotW;
const y = padT + plotH - (Math.min(dv, maxDV) / maxDV) * plotH;
if (deg === 0) chartCtx.moveTo(x, y); else chartCtx.lineTo(x, y);
}
chartCtx.strokeStyle = '#3b82f6';
chartCtx.lineWidth = 2;
chartCtx.stroke();
// Текущая точка на графике
const currDV = calculateDeltaV(state.maneuverAngle, state.deltaI).actual;
const cx = padL + (state.maneuverAngle / 360) * plotW;
const cy = padT + plotH - (Math.min(currDV, maxDV) / maxDV) * plotH;
chartCtx.beginPath();
chartCtx.arc(cx, cy, 4, 0, Math.PI * 2);
chartCtx.fillStyle = currDV <= budget ? '#10b981' : '#ef4444';
chartCtx.fill();
chartCtx.strokeStyle = '#fff';
chartCtx.lineWidth = 1;
chartCtx.stroke();
}
function simulationLoop() {
if (!state.running) return;
state.shipAngle = (state.shipAngle + 2) % 360;
telPos.innerText = state.shipAngle;
if (!state.maneuverDone && Math.abs(state.shipAngle - state.maneuverAngle) <= 2) {
state.maneuverDone = true;
evaluateManeuver();
}
draw();
requestAnimationFrame(simulationLoop);
}
function evaluateManeuver() {
const costs = calculateDeltaV(state.maneuverAngle, state.deltaI);
const userFuelLimit = parseInt(inputFuelLimit.value) || 220;
resDeltaV.innerText = costs.actual + " м/с";
resIdealV.innerText = costs.ideal + " м/с";
if (costs.actual <= userFuelLimit) {
statusMessage.className = "status-msg success";
statusMessage.innerHTML = <strong>Успех!</strong> Затрачено ${costs.actual} м/с (лимит ${userFuelLimit} м/с). Орбита перестроена.;
} else {
statusMessage.className = "status-msg error";
statusMessage.innerHTML = <strong>Провал!</strong> Нужно ${costs.actual} м/с, а бюджет ${userFuelLimit} м/с. Выберите угол ближе к 0° или 180°.;
}
}
// Вращение 3D-сцены
const vSection = document.querySelector('.visual-section');
function startDrag(e) {
isDragging = true;
const pt = e.touches ? e.touches[0] : e;
previousMousePosition = { x: pt.clientX, y: pt.clientY };
}
function drag(e) {
if (!isDragging) return;
const pt = e.touches ? e.touches[0] : e;
camera.Alpha += (pt.clientX - previousMousePosition.x) * 0.012;
camera.Beta += (pt.clientY - previousMousePosition.y) * 0.012;
// Позволяем смотреть на орбиту как сверху, так и снизу
camera.Beta = Math.max(-Math.PI / 2 + 0.08, Math.min(Math.PI / 2 - 0.08, camera.Beta));
previousMousePosition = { x: pt.clientX, y: pt.clientY };
draw();
}
function stopDrag() { isDragging = false; }
vSection.addEventListener('mousedown', startDrag);
window.addEventListener('mousemove', drag);
window.addEventListener('mouseup', stopDrag);
vSection.addEventListener('touchstart', startDrag, { passive: true });
window.addEventListener('touchmove', drag, { passive: true });
window.addEventListener('touchend', stopDrag);
// Кнопки
btnStart.addEventListener('click', () => {
if (state.running) return;
state.running = true;
state.maneuverDone = false;
state.shipAngle = (state.maneuverAngle + 180) % 360;
statusMessage.className = "status-msg warning";
statusMessage.innerText = "Аппарат движется к точке манёвра...";
simulationLoop();
});
btnReset.addEventListener('click', () => {
state.running = false;
state.maneuverDone = false;
state.shipAngle = 0;
sliderManeuver.value = 0;
sliderInclination.value = 30;
updateValues();
resDeltaV.innerText = "--";
resIdealV.innerText = "--";
statusMessage.className = "status-msg";
statusMessage.innerText = "Параметры сброшены. Выберите угол и нажмите «Старт».";
});
// Запуск после инициализации
requestAnimationFrame(() => {
updateValues();
resizeCanvases();
});
