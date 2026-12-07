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
const stars = Array.from({ length: 45 }, () => ({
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
    currentInclination: 0, // Для плавного перехода
    maneuverDone: false,
    transitionProgress: 0    // Прогресс перехода (0 до 1)
};

// Безопасная подстройка размеров холстов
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

// 3D-проекция (X, Y, Z -> экранные X, Y)
function project3D(x, y, z) {
    let x1 = x * Math.cos(camera.Alpha) - z * Math.sin(camera.Alpha);
    let z1 = x * Math.sin(camera.Alpha) + z * Math.cos(camera.Alpha);
    let y2 = y * Math.cos(camera.Beta) - z1 * Math.sin(camera.Beta);
    
    return {
        x: view3D.w / 2 + x1,
        y: view3D.h / 2 - y2
    };
}

// Вычисление глубины (Z) для определения порядка отрисовки
function getDepth(x, y, z) {
    return x * Math.sin(camera.Alpha) + z * Math.cos(camera.Alpha);
}

function updateValues() {
    state.maneuverAngle = parseInt(sliderManeuver.value) || 0;
    state.deltaI = parseInt(sliderInclination.value) || 30;
    valManeuver.innerText = state.maneuverAngle;
    valInclination.innerText = state.deltaI;
    
    // Если мы не в процессе симуляции, орбита должна соответствовать ползунку
    if (!state.running) {
        state.currentInclination = state.deltaI;
    }
    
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

// --- ОБНОВЛЁННАЯ ЗЕМЛЯ (Ярче и контрастнее) ---
function drawEarth(cx, cy, r) {
    ctx.save();

    // 1. Свечение атмосферы
    const atmoGrad = ctx.createRadialGradient(cx, cy, r * 0.9, cx, cy, r * 1.4);
    atmoGrad.addColorStop(0, 'rgba(56, 189, 248, 0.6)');
    atmoGrad.addColorStop(0.5, 'rgba(56, 189, 248, 0.2)');
    atmoGrad.addColorStop(1, 'rgba(56, 189, 248, 0)');
    ctx.beginPath();
    ctx.arc(cx, cy, r * 1.4, 0, Math.PI * 2);
    ctx.fillStyle = atmoGrad;
    ctx.fill();

    // 2. Океан
    const oceanGrad = ctx.createRadialGradient(cx - r * 0.3, cy - r * 0.3, r * 0.1, cx, cy, r);
    oceanGrad.addColorStop(0, '#38bdf8'); 
    oceanGrad.addColorStop(0.4, '#2563eb'); 
    oceanGrad.addColorStop(1, '#1e3a8a'); 
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.fillStyle = oceanGrad;
    ctx.fill();

    // 3. Ограничиваем область для материков и облаков
    ctx.clip();

    // Сдвиг материков в зависимости от вращения камеры
    const shiftX = Math.sin(camera.Alpha) * r * 0.4;
    const shiftY = Math.cos(camera.Beta) * r * 0.2; 
    
    // 4. Материки
    ctx.fillStyle = '#22c55e'; // Ярко-зеленый
    ctx.beginPath();
    ctx.ellipse(cx - r * 0.25 + shiftX, cy - r * 0.15 + shiftY, r * 0.4, r * 0.3, 0.4, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.ellipse(cx + r * 0.3 + shiftX, cy + r * 0.2 + shiftY, r * 0.3, r * 0.4, -0.3, 0, Math.PI * 2);
    ctx.fill();

    // Песчаные участки
    ctx.fillStyle = '#eab308'; 
    ctx.beginPath();
    ctx.ellipse(cx - r * 0.2 + shiftX, cy - r * 0.05 + shiftY, r * 0.15, r * 0.1, 0.2, 0, Math.PI * 2);
    ctx.fill();

    // 5. Облака
    ctx.fillStyle = 'rgba(255, 255, 255, 0.4)';
    ctx.beginPath();
    ctx.ellipse(cx - r * 0.4 + shiftX * 0.5, cy - r * 0.3, r * 0.6, r * 0.15, 0.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.ellipse(cx + r * 0.2 + shiftX * 0.5, cy - r * 0.5, r * 0.4, r * 0.1, -0.1, 0, Math.PI * 2);
    ctx.fill();

    // 6. Мягкая тень (Ночная сторона)
    const shadowGrad = ctx.createRadialGradient(cx - r * 0.5, cy - r * 0.5, r * 0.3, cx + r * 0.3, cy + r * 0.3, r * 1.1);
    shadowGrad.addColorStop(0, 'rgba(0, 0, 0, 0)');
    shadowGrad.addColorStop(0.5, 'rgba(0, 0, 0, 0.4)');
    shadowGrad.addColorStop(1, 'rgba(0, 0, 0, 0.75)');
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.fillStyle = shadowGrad;
    ctx.fill();

    // 7. Блик солнца
    const highlightGrad = ctx.createRadialGradient(cx - r * 0.4, cy - r * 0.4, 0, cx - r * 0.4, cy - r * 0.4, r * 0.4);
    highlightGrad.addColorStop(0, 'rgba(255, 255, 255, 0.5)');
    highlightGrad.addColorStop(1, 'rgba(255, 255, 255, 0)');
    ctx.beginPath();
    ctx.arc(cx - r * 0.4, cy - r * 0.4, r * 0.4, 0, Math.PI * 2);
    ctx.fillStyle = highlightGrad;
    ctx.fill();

    ctx.restore();
}

// Отрисовка космического аппарата
function drawSpacecraft(x, y, headingAngleRad) {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(headingAngleRad);

    // Огненный шлейф
    if (state.running && !state.maneuverDone && Math.abs(state.shipAngle - state.maneuverAngle) <= 8) {
        ctx.beginPath();
        ctx.moveTo(-6, -3);
        ctx.lineTo(-16, 0);
        ctx.lineTo(-6, 3);
        ctx.fillStyle = '#f59e0b';
        ctx.fill();
    }

    // Штанга
    ctx.strokeStyle = '#94a3b8';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(0, -14);
    ctx.lineTo(0, 14);
    ctx.stroke();

    // Батареи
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

// Отрисовка слоя орбиты (без разрывов)
function drawOrbitLayer(radius, inclination, color, lineWidth, isFront) {
    const diRad = inclination * Math.PI / 180;
    ctx.beginPath();
    let isDrawing = false;
    
    // Шаг 1 градус - прорези не заметны
    for (let a = 0; a <= 360; a += 1) {
        let rad = a * Math.PI / 180;
        let x0 = radius * Math.cos(rad);
        let z0 = radius * Math.sin(rad);
        let yNew = z0 * Math.sin(diRad);
        let zNew = z0 * Math.cos(diRad);
        
        let depth = getDepth(x0, yNew, zNew);
        let pt = project3D(x0, yNew, zNew);
        
        let condition = isFront ? (depth < 0) : (depth >= 0);
        
        if (condition) {
            if (!isDrawing) { 
                ctx.moveTo(pt.x, pt.y); 
                isDrawing = true; 
            } else { 
                ctx.lineTo(pt.x, pt.y); 
            }
        } else { 
            isDrawing = false; 
        }
    }
    
    ctx.strokeStyle = color;
    ctx.lineWidth = lineWidth;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.stroke();
}

function draw() {
    const { w, h } = view3D;
    ctx.clearRect(0, 0, w, h);

    // Звёзды
    stars.forEach(s => {
        ctx.beginPath();
        ctx.arc(s.x * w, s.y * h, s.r, 0, Math.PI * 2);
        ctx.fillStyle = `rgba(255, 255, 255, ${s.alpha})`;
        ctx.fill();
    });

    // Исходное наклонение (0) и текущее (плавно меняется)
    const baseInc = 0;
    const targetInc = state.currentInclination;
    const diRad = targetInc * Math.PI / 180;

    // === ЗАДНЯЯ ЧАСТЬ СЦЕНЫ (Z >= 0) ===
    drawOrbitLayer(ORBIT_RADIUS, baseInc, 'rgba(148, 163, 184, 0.55)', 1.5, false);
    drawOrbitLayer(ORBIT_RADIUS, targetInc, '#10b981', 2, false);

    // Точка манёвра
    const mRad = state.maneuverAngle * Math.PI / 180;
    const mPt3D = { x: ORBIT_RADIUS * Math.cos(mRad), y: 0, z: ORBIT_RADIUS * Math.sin(mRad) };
    const mDepth = getDepth(mPt3D.x, mPt3D.y, mPt3D.z);
    const mPt = project3D(mPt3D.x, mPt3D.y, mPt3D.z);
    
    if (mDepth >= 0) {
        ctx.beginPath();
        ctx.arc(mPt.x, mPt.y, 5, 0, 2 * Math.PI);
        ctx.fillStyle = '#f59e0b';
        ctx.fill();
        ctx.strokeStyle = '#fff';
        ctx.lineWidth = 1;
        ctx.stroke();
    }

    // Вычисляем координаты и глубину КА
    const getShipPos3D = (deg) => {
        const rad = deg * Math.PI / 180;
        let x = ORBIT_RADIUS * Math.cos(rad);
        let y = 0, z = ORBIT_RADIUS * Math.sin(rad);
        // Если манёвр выполнен, используем текущее наклонение
        if (state.maneuverDone) {
            y = z * Math.sin(diRad);
            z = z * Math.cos(diRad);
        }
        return { x, y, z };
    };

    const shipPos = getShipPos3D(state.shipAngle);
    const shipDepth = getDepth(shipPos.x, shipPos.y, shipPos.z);
    
    // Отрисовка КА на заднем плане
    if (shipDepth >= 0) {
        const currPt = project3D(shipPos.x, shipPos.y, shipPos.z);
        
        // Аналитическое вычисление направления (без разворотов)
        const rad = state.shipAngle * Math.PI / 180;
        const dx = -ORBIT_RADIUS * Math.sin(rad);
        const dy = ORBIT_RADIUS * Math.cos(rad) * Math.sin(diRad);
        const dz = ORBIT_RADIUS * Math.cos(rad) * Math.cos(diRad);
        
        let dx1 = dx * Math.cos(camera.Alpha) - dz * Math.sin(camera.Alpha);
        let dz1 = dx * Math.sin(camera.Alpha) + dz * Math.cos(camera.Alpha);
        let dy2 = dy * Math.cos(camera.Beta) - dz1 * Math.sin(camera.Beta);
        
        const heading = Math.atan2(-dy2, dx1);
        drawSpacecraft(currPt.x, currPt.y, heading);
    }

    // === ЗЕМЛЯ (В ЦЕНТРЕ) ===
    const planetPos = project3D(0, 0, 0);
    drawEarth(planetPos.x, planetPos.y, Math.max(16, ORBIT_RADIUS * 0.22));

    // === ПЕРЕДНЯЯ ЧАСТЬ СЦЕНЫ (Z < 0) ===
    drawOrbitLayer(ORBIT_RADIUS, baseInc, 'rgba(148, 163, 184, 0.55)', 1.5, true);
    drawOrbitLayer(ORBIT_RADIUS, targetInc, '#10b981', 2, true);

    if (mDepth < 0) {
        ctx.beginPath();
        ctx.arc(mPt.x, mPt.y, 5, 0, 2 * Math.PI);
        ctx.fillStyle = '#f59e0b';
        ctx.fill();
        ctx.strokeStyle = '#fff';
        ctx.lineWidth = 1;
        ctx.stroke();
    }

    // Отрисовка КА на переднем плане
    if (shipDepth < 0) {
        const currPt = project3D(shipPos.x, shipPos.y, shipPos.z);
        
        const rad = state.shipAngle * Math.PI / 180;
        const dx = -ORBIT_RADIUS * Math.sin(rad);
        const dy = ORBIT_RADIUS * Math.cos(rad) * Math.sin(diRad);
        const dz = ORBIT_RADIUS * Math.cos(rad) * Math.cos(diRad);
        
        let dx1 = dx * Math.cos(camera.Alpha) - dz * Math.sin(camera.Alpha);
        let dz1 = dx * Math.sin(camera.Alpha) + dz * Math.cos(camera.Alpha);
        let dy2 = dy * Math.cos(camera.Beta) - dz1 * Math.sin(camera.Beta);
        
        const heading = Math.atan2(-dy2, dx1);
        drawSpacecraft(currPt.x, currPt.y, heading);
    }
}

// График зависимости ΔV от угла (без изменений)
function drawChart() {
    const { w, h } = viewChart;
    chartCtx.clearRect(0, 0, w, h);

    const padL = 28, padR = 10, padT = 8, padB = 16;
    const plotW = w - padL - padR;
    const plotH = h - padT - padB;
    if (plotW <= 0 || plotH <= 0) return;

    const maxDV = 650;
    const budget = parseInt(inputFuelLimit.value) || 220;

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
    
    // Логика плавного перехода наклонения
    if (state.maneuverDone && state.transitionProgress < 1) {
        state.transitionProgress += 0.05;
        if (state.transitionProgress > 1) state.transitionProgress = 1;
        // Плавно интерполируем от 0 до заданного угла
        state.currentInclination = state.deltaI * state.transitionProgress;
    }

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
        statusMessage.innerHTML = `<strong>Успех!</strong> Затрачено ${costs.actual} м/с (лимит ${userFuelLimit} м/с). Орбита перестроена.`;
    } else {
        statusMessage.className = "status-msg error";
        statusMessage.innerHTML = `<strong>Провал!</strong> Нужно ${costs.actual} м/с, а бюджет ${userFuelLimit} м/с. Выберите угол ближе к 0° или 180°.`;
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
    camera.Beta = Math.max(0.08, Math.min(Math.PI / 2 - 0.08, camera.Beta));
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
    state.transitionProgress = 0;
    state.currentInclination = 0; // Сбрасываем наклонение в 0 перед стартом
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
