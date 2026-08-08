// ---------------------------------------------------------------------------
// Config
// ---------------------------------------------------------------------------
const API_BASE = "http://127.0.0.1:8000";
const REFRESH_MS = 12000;

const GAUGE_ARC_LEN = 251.2;   // matches the semicircle path length in index.html
const RING_CIRC = 263.9;       // 2 * PI * 42, matches the ring circle radius

// ---------------------------------------------------------------------------
// Small helpers
// ---------------------------------------------------------------------------
function statusColor(value, { good, warn }, inverted = false) {
  // inverted = true means "lower is better" (e.g. reject rate, downtime)
  if (!inverted) {
    if (value >= good) return "var(--green)";
    if (value >= warn) return "var(--amber)";
    return "var(--red)";
  } else {
    if (value <= good) return "var(--green)";
    if (value <= warn) return "var(--amber)";
    return "var(--red)";
  }
}

function setArc(el, pct, colorVar) {
  const clamped = Math.max(0, Math.min(100, pct));
  el.style.strokeDashoffset = GAUGE_ARC_LEN * (1 - clamped / 100);
  el.style.stroke = colorVar;
}

function setRing(el, pct, colorVar) {
  const clamped = Math.max(0, Math.min(100, pct));
  el.style.strokeDashoffset = RING_CIRC * (1 - clamped / 100);
  el.style.stroke = colorVar;
}

function formatTime(iso) {
  const d = new Date(iso);
  return d.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
}

function durationBadge(min) {
  if (min >= 30) return `<span class="badge long">${min} min</span>`;
  if (min >= 10) return `<span class="badge mid">${min} min</span>`;
  return `<span class="badge short">${min} min</span>`;
}

// ---------------------------------------------------------------------------
// Clock
// ---------------------------------------------------------------------------
function tickClock() {
  document.getElementById("clock").textContent =
    new Date().toLocaleTimeString([], { hour12: false });
}
setInterval(tickClock, 1000);
tickClock();

// ---------------------------------------------------------------------------
// Chart.js setup
// ---------------------------------------------------------------------------

function renderHistoryChart(data) {
  let historyChart = null;
  const labels = data.map((d) => d.hour);
  const actual = data.map((d) => d.units_produced);
  const target = data.map((d) => d.target);

  const ctx = document.getElementById("history-chart").getContext("2d");

  if (historyChart) {
    historyChart.data.labels = labels;
    historyChart.data.datasets[0].data = actual;
    historyChart.data.datasets[1].data = target;
    historyChart.update();
    return;
  }

  historyChart = new Chart(ctx, {
    type: "line",
    data: {
      labels,
      datasets: [
        {
          label: "Units Produced",
          data: actual,
          borderColor: "#5aa9e6",
          backgroundColor: "rgba(64, 151, 218, 0.12)",
          fill: true,
          tension: 0.3,
          pointRadius: 3,
          pointBackgroundColor: "#5aa9e6",
        },
        {
          label: "Target / hr",
          data: target,
          borderColor: "#8a93a1",
          borderDash: [5, 5],
          pointRadius: 0,
          fill: false,
          tension: 0,
        },
      ],
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      interaction: { mode: "index", intersect: false },
      plugins: {
        legend: {
          labels: { color: "#8a93a1", font: { size: 11 }, boxWidth: 12 },
        },
      },
      scales: {
        x: {
          ticks: { color: "#8a93a1", font: { size: 11 } },
          grid: { color: "#262b32" },
        },
        y: {
          beginAtZero: true,
          ticks: { color: "#8a93a1", font: { size: 11 } },
          grid: { color: "#262b32" },
        },
      },
    },
  });
}

// ---------------------------------------------------------------------------
// Fetch + render
// ---------------------------------------------------------------------------
async function fetchJSON(path) {
  const res = await fetch(`${API_BASE}${path}`);
  if (!res.ok) throw new Error(`${path} returned ${res.status}`);
  return res.json();
}

function setConnectionStatus(ok) {
  const dot = document.getElementById("conn-dot");
  const label = document.getElementById("conn-label");
  dot.classList.remove("ok", "bad");
  dot.classList.add(ok ? "ok" : "bad");
  label.textContent = ok ? "live" : "offline";
}

function renderKpis(kpi) {
  // OEE — hero gauge
  const oeeColor = statusColor(kpi.oee_pct, { good: 70, warn: 50 });
  setArc(document.getElementById("oee-arc"), kpi.oee_pct, oeeColor);
  const oeeValueEl = document.getElementById("oee-value");
  oeeValueEl.innerHTML = `${kpi.oee_pct}<span class="unit">%</span>`;
  oeeValueEl.style.color = oeeColor;

  // Units produced
  document.getElementById("units-value").textContent =
    kpi.units_produced.toLocaleString();
  const pctOfTarget = Math.round(
    (kpi.units_produced / kpi.shift_target_units) * 100
  );
  document.getElementById(
    "units-sub"
  ).textContent = `${pctOfTarget}% of ${kpi.shift_target_units.toLocaleString()} target`;

  // Uptime ring
  const uptimeColor = statusColor(kpi.machine_uptime_pct, { good: 90, warn: 75 });
  setRing(document.getElementById("uptime-ring"), kpi.machine_uptime_pct, uptimeColor);
  document.getElementById("uptime-value").textContent = `${kpi.machine_uptime_pct}%`;

  // Reject rate ring (inverted: lower is better)
  const rejectColor = statusColor(kpi.reject_rate_pct, { good: 2, warn: 5 }, true);
  // scale reject rate onto the ring visually (cap displayed fill at 10% = full ring)
  setRing(document.getElementById("reject-ring"), (kpi.reject_rate_pct / 10) * 100, rejectColor);
  document.getElementById("reject-value").textContent = `${kpi.reject_rate_pct}%`;

  // Downtime minutes
  const downtimeColor = statusColor(kpi.downtime_minutes, { good: 30, warn: 60 }, true);
  const downtimeEl = document.getElementById("downtime-value");
  downtimeEl.textContent = kpi.downtime_minutes;
  downtimeEl.style.color = downtimeColor;

  // Shift target progress bar
  const targetPct = Math.min(100, pctOfTarget);
  document.getElementById("target-fill").style.width = `${targetPct}%`;
  document.getElementById(
    "target-actual"
  ).textContent = `${kpi.units_produced.toLocaleString()} units`;
  document.getElementById(
    "target-goal"
  ).textContent = `of ${kpi.shift_target_units.toLocaleString()} target`;
}

function renderDowntimeLog(events) {
  const body = document.getElementById("downtime-body");
  if (!events.length) {
    body.innerHTML = `<tr><td colspan="3" class="log-empty">No downtime logged this shift 🎉</td></tr>`;
    return;
  }
  body.innerHTML = events
    .map(
      (e) => `
      <tr>
        <td>${e.reason}</td>
        <td>${formatTime(e.start_time)}</td>
        <td>${durationBadge(e.duration_min)}</td>
      </tr>`
    )
    .join("");
}

async function refreshDashboard() {
  const btn = document.getElementById("refresh-btn");
  const icon = document.getElementById("refresh-icon");
  icon.classList.add("spinning");

  try {
    const [kpi, history, downtime] = await Promise.all([
      fetchJSON("/api/kpis"),
      fetchJSON("/api/production-history"),
      fetchJSON("/api/downtime-log"),
    ]);

    renderKpis(kpi);
    renderHistoryChart(history.data);
    renderDowntimeLog(downtime);
    setConnectionStatus(true);

    document.getElementById("last-updated-time").textContent =
      new Date().toLocaleTimeString([], { hour12: false });
  } catch (err) {
    console.error("Failed to refresh dashboard:", err);
    setConnectionStatus(true);
  } finally {
    icon.classList.remove("spinning");
  }
}

document.getElementById("refresh-btn").addEventListener("click", refreshDashboard);

refreshDashboard();
setInterval(refreshDashboard, REFRESH_MS);
