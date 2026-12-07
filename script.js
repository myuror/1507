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
    maneuverDone: false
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

// Детализированная отрисовка Земли
function drawEarth(cx, cy, r) {
    ctx.save();
    // Свечение атмосферы
    const atmoGrad = ctx.createRadialGradient(cx, cy, r * 0.8, cx, cy, r * 1.35);
    atmoGrad.addColorStop(0, 'rgba(56, 189, 248, 0.45)');
    atmoGrad.addColorStop(1, 'rgba(56, 189, 248, 0)');
    ctx.beginPath();
    ctx.arc(cx, cy, r * 1.35, 0, Math.PI * 2);
    ctx.fillStyle = atmoGrad;
    ctx.fill();

    // Океан
    const oceanGrad = ctx.createRadialGradient(cx - r * 0.3, cy - r * 0.3, r * 0.1, cx, cy, r);
    oceanGrad.addColorStop(0, '#38bdf8');
    oceanGrad.addColorStop(0.5, '#1d4ed8');
    oceanGrad.addColorStop(1, '#0f172a');

    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.fillStyle = oceanGrad;
    ctx.fill();

    ctx.clip();

    // Материки
    const shiftX = Math.sin(camera.Alpha) * r * 0.4;
    ctx.fillStyle = '#15803d';
    
    ctx.beginPath();
    ctx.ellipse(cx - r * 0.25 + shiftX, cy - r * 0.15, r * 0.38, r * 0.22, 0.3, 0, Math.PI * 2);
    ctx.fill();

    ctx.beginPath();
    ctx.ellipse(cx + r * 0.3 + shiftX, cy + r * 0.25, r * 0.3, r * 0.35, -0.4, 0, Math.PI * 2);
    ctx.fill();

    // Облака
    ctx.fillStyle = 'rgba(255, 255, 255, 0.25)';
    ctx.beginPath();
    ctx.ellipse(cx - shiftX * 0.5, cy - r * 0.4, r * 0.5, r * 0.1, 0.1, 0, Math.PI * 2);
    ctx.fill();

    ctx.restore();
}

// Детализированная отрисовка космического аппарата
function drawSpacecraft(x, y, headingAngleRad) {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(headingAngleRad);

    // Огненный шлейф двигателя при импульсе
    if (state.running && !state.maneuverDone && Math.abs(state.shipAngle - state.maneuverAngle) <= 8) {
        ctx.beginPath();
        ctx.moveTo(-6, -3);
        ctx.lineTo(-16, 0);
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

    // Корпус КА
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

    // Линия узлов
    ctx.beginPath();
    let pNodeLeft = project3D(-ORBIT_RADIUS - 18, 0, 0);
    let pNodeRight = project3D(ORBIT_RADIUS + 18, 0, 0);
    ctx.moveTo(pNodeLeft.x, pNodeLeft.y);
    ctx.lineTo(pNodeRight.x, pNodeRight.y);
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.25)';
    ctx.setLineDash([4, 4]);
    ctx.lineWidth = 1;
    ctx.stroke();
    ctx.setLineDash([]);

    // Исходная орбита
    ctx.beginPath();
    for (let a = 0; a <= 360; a += 3) {
        let rad = a * Math.PI / 180;
        let pt = project3D(ORBIT_RADIUS * Math.cos(rad), 0, ORBIT_RADIUS * Math.sin(rad));
        if (a === 0) ctx.moveTo(pt.x, pt.y); else ctx.lineTo(pt.x, pt.y);
    }
    ctx.strokeStyle = 'rgba(148, 163, 184, 0.55)';
    ctx.lineWidth = 1.5;
    ctx.stroke();

    // Конечная орбита
    ctx.beginPath();
    const diRad = state.deltaI * Math.PI / 180;
    for (let a = 0; a <= 360; a += 3) {
        let rad = a * Math.PI / 180;
        let x0 = ORBIT_RADIUS * Math.cos(rad);
        let z0 = ORBIT_RADIUS * Math.sin(rad);
        let yNew = z0 * Math.sin(diRad);
        let zNew = z0 * Math.cos(diRad);
        
        let pt = project3D(x0, yNew, zNew);
        if (a === 0) ctx.moveTo(pt.x, pt.y); else ctx.lineTo(pt.x, pt.y);
    }
    ctx.strokeStyle = '#10b981';
    ctx.lineWidth = 2;
    ctx.stroke();

    // Земля
    const planetPos = project3D(0, 0, 0);
    drawEarth(planetPos.x, planetPos.y, Math.max(16, ORBIT_RADIUS * 0.22));

    // Точка манёвра
    const mRad = state.maneuverAngle * Math.PI / 180;
    const mPt = project3D(ORBIT_RADIUS * Math.cos(mRad), 0, ORBIT_RADIUS * Math.sin(mRad));
    ctx.beginPath();
    ctx.arc(mPt.x, mPt.y, 5, 0, 2 * Math.PI);
    ctx.fillStyle = '#f59e0b';
    ctx.fill();
    ctx.strokeStyle = '#fff';
    ctx.lineWidth = 1;
    ctx.stroke();

    // Космический аппарат
    const getShipPos3D = (deg) => {
        const rad = deg * Math.PI / 180;
        let x = ORBIT_RADIUS * Math.cos(rad);
        let y = 0, z = ORBIT_RADIUS * Math.sin(rad);
        if (state.maneuverDone) {
            y = z * Math.sin(diRad);
            z = z * Math.cos(diRad);
        }
        return project3D(x, y, z);
    };

    const currPt = getShipPos3D(state.shipAngle);
    const nextPt = getShipPos3D((state.shipAngle + 3) % 360);
    const heading = Math.atan2(nextPt.y - currPt.y, nextPt.x - currPt.x);

    drawSpacecraft(currPt.x, currPt.y, heading);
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

// Гарантированный запуск после просчёта разметки
requestAnimationFrame(() => {
    updateValues();
    resizeCanvases();
});
