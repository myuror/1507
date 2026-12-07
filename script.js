:root {
    --bg-color: #070b14;
    --card-bg: #121a2b;
    --text-main: #f0f4f8;
    --text-muted: #8a99ad;
    --accent: #3b82f6;
    --accent-hover: #2563eb;
    --success: #10b981;
    --error: #ef4444;
    --warning: #f59e0b;
}

* {
    box-sizing: border-box;
    margin: 0;
    padding: 0;
    font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
}

html, body {
    height: 100dvh;
    width: 100vw;
    overflow: hidden; /* Жёстко убираем прокрутку на всех экранах */
    background-color: var(--bg-color);
    color: var(--text-main);
}

#app-container {
    height: 100%;
    width: 100%;
    max-width: 1100px;
    margin: 0 auto;
    padding: 8px;
    display: flex;
    flex-direction: column;
    gap: 8px;
}

header {
    text-align: center;
    flex-shrink: 0;
}

h1 {
    font-size: clamp(1rem, 3.5vw, 1.4rem);
    font-weight: 700;
    color: #fff;
}

main {
    flex: 1;
    min-height: 0;
    display: flex;
    flex-direction: column;
    gap: 8px;
}

/* Верхняя рабочая зона: 3D-окно и Настройки в один ряд */
.top-workspace {
    flex: 1.35;
    min-height: 0;
    display: flex;
    flex-direction: row;
    gap: 8px;
}

.visual-section {
    flex: 1.15;
    min-width: 0;
    min-height: 0;
    display: flex;
    flex-direction: column;
    background: #03060d;
    border-radius: 8px;
    padding: 6px;
    border: 1px solid #233554;
    cursor: grab;
    touch-action: none; /* Блокируем скролл страницы при вращении пальцем */
}

.visual-section:active {
    cursor: grabbing;
}

#orbitCanvas {
    flex: 1;
    width: 100%;
    min-height: 0;
    display: block;
}

.telemetry {
    display: flex;
    justify-content: space-between;
    background: rgba(18, 26, 43, 0.9);
    padding: 4px 8px;
    border-radius: 4px;
    margin-top: 4px;
    font-family: monospace;
    font-size: 0.78rem;
    color: #00ffcc;
    flex-shrink: 0;
}

.card {
    background-color: var(--card-bg);
    border-radius: 8px;
    padding: 10px;
    border: 1px solid #233554;
}

.control-section {
    flex: 0.85;
    min-width: 0;
    display: flex;
    flex-direction: column;
    justify-content: space-between;
}

h2 {
    font-size: 0.9rem;
    border-bottom: 1px solid #233554;
    padding-bottom: 4px;
    margin-bottom: 4px;
}

.control-group {
    display: flex;
    flex-direction: column;
}

label {
    font-size: 0.78rem;
    margin-bottom: 3px;
    color: #cbd5e1;
}

input[type="number"] {
    width: 100%;
    padding: 5px 8px;
    background: #0a101d;
    border: 1px solid #233554;
    color: #fff;
    border-radius: 5px;
    font-size: 0.85rem;
}

input[type="range"] {
    width: 100%;
    height: 6px;
    border-radius: 4px;
    background: #233554;
    outline: none;
    -webkit-appearance: none;
}

input[type="range"]::-webkit-slider-thumb {
    -webkit-appearance: none;
    width: 16px;
    height: 16px;
    border-radius: 50%;
    background: var(--accent);
    cursor: pointer;
}

.hint {
    font-size: 0.68rem;
    color: var(--text-muted);
    margin-top: 2px;
}

.button-actions {
    display: flex;
    gap: 6px;
    margin-top: 4px;
}

.btn {
    flex: 1;
    padding: 8px 4px;
    border: none;
    border-radius: 5px;
    font-size: 0.82rem;
    font-weight: 600;
    cursor: pointer;
}

.btn.primary { background-color: var(--accent); color: #fff; }
.btn.secondary { background-color: #2a3b5c; color: var(--text-main); }

/* Нижняя зона: График + Итоги */
.bottom-analytics {
    flex: 0.85;
    min-height: 0;
    display: flex;
    flex-direction: row;
    gap: 10px;
}

.chart-wrapper {
    flex: 1.1;
    min-width: 0;
    display: flex;
    flex-direction: column;
}

.chart-header {
    font-size: 0.72rem;
    color: var(--text-muted);
    margin-bottom: 4px;
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
}

#chartCanvas {
    flex: 1;
    width: 100%;
    min-height: 0;
    background: #080d18;
    border-radius: 5px;
    border: 1px solid #1e293b;
}

.results-wrapper {
    flex: 0.9;
    min-width: 0;
    display: flex;
    flex-direction: column;
    justify-content: space-between;
    gap: 6px;
}

.metrics {
    display: flex;
    gap: 6px;
}

.metric-box {
    flex: 1;
    background: #0a101d;
    padding: 5px;
    border-radius: 5px;
    text-align: center;
    border: 1px solid #1e293b;
}

.metric-box .label {
    display: block;
    font-size: 0.68rem;
    color: var(--text-muted);
}

.metric-box .value {
    font-size: 0.88rem;
    font-weight: bold;
    font-family: monospace;
    color: #fff;
}

.status-msg {
    flex: 1;
    padding: 6px 8px;
    border-radius: 5px;
    font-size: 0.74rem;
    line-height: 1.25;
    background: #0a101d;
    border-left: 3px solid var(--accent);
    overflow-y: auto;
    display: flex;
    align-items: center;
}

.status-msg.success { border-left-color: var(--success); background: rgba(16, 185, 129, 0.12); }
.status-msg.error { border-left-color: var(--error); background: rgba(239, 68, 68, 0.12); }
.status-msg.warning { border-left-color: var(--warning); background: rgba(245, 158, 11, 0.12); }

/* Дополнительная адаптация для очень узких экранов (< 420px) */
@media (max-width: 420px) {
    #app-container { padding: 5px; gap: 5px; }
    .top-workspace, .bottom-analytics { gap: 5px; }
    .card { padding: 7px; }
    .bottom-analytics { flex-direction: column; flex: 1; }
    .chart-wrapper { flex: 1.1; }
    .results-wrapper { flex: 0.9; flex-direction: row; }
    .metrics { flex-direction: column; width: 34%; justify-content: center; }
    .status-msg { width: 66%; font-size: 0.7rem; }
}
