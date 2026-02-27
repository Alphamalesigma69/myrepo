/**
 * JBILMO BHARAT TENDER – Dashboard Logic
 * Fetches tender data via Netlify serverless function,
 * renders tables, handles filters, auto-refresh.
 */

'use strict';

// ─── AUTH GUARD ──────────────────────────────────────────────────────────────
if (sessionStorage.getItem('jbt_auth') !== 'true') {
  window.location.href = 'login.html';
}

const userName = sessionStorage.getItem('jbt_user') || 'User';
document.getElementById('userName').textContent = userName;

// ─── STATE ────────────────────────────────────────────────────────────────────
let allTenders = [];          // flat list of all tenders
let currentFilter = 'all';    // status filter
let searchTerm = '';          // search filter
let refreshTimer = null;      // countdown interval
let nextRefreshAt = null;     // timestamp

const REFRESH_INTERVAL_MS = 6 * 60 * 60 * 1000; // 6 hours

// ─── LOGOUT ───────────────────────────────────────────────────────────────────
function logout() {
  sessionStorage.clear();
  window.location.href = 'login.html';
}

// ─── FILTER CONTROLS ──────────────────────────────────────────────────────────
function setFilter(status, btn) {
  currentFilter = status;
  document.querySelectorAll('.filter-btn').forEach(b => b.classList.remove('active'));
  btn.classList.add('active');
  renderDashboard();
}

function applySearch() {
  searchTerm = document.getElementById('searchBox').value.toLowerCase();
  renderDashboard();
}

// ─── FETCH TENDERS ────────────────────────────────────────────────────────────
async function fetchAllTenders() {
  const btn = document.getElementById('refreshBtn');
  btn.classList.add('loading');
  btn.disabled = true;

  document.getElementById('dashboardContent').innerHTML = `
    <div class="loading-overlay">
      <div class="spinner"></div>
      <div class="loading-text">Fetching live data from PSU portals...</div>
    </div>`;

  try {
    const response = await fetch('/.netlify/functions/fetch-tenders');

    if (!response.ok) {
      throw new Error(`Server returned ${response.status}`);
    }

    const data = await response.json();

    if (data.error) throw new Error(data.error);

    allTenders = data.tenders || [];

    // Update last sync
    const now = new Date();
    document.getElementById('lastSync').textContent = `Last sync: ${now.toLocaleTimeString('en-IN')}`;

    // Schedule next auto-refresh
    nextRefreshAt = Date.now() + REFRESH_INTERVAL_MS;
    startCountdown();

    renderDashboard();

  } catch (err) {
    console.error('Fetch error:', err);
    document.getElementById('dashboardContent').innerHTML = `
      <div class="error-box">
        ⚠ Failed to fetch tender data: ${err.message}<br><br>
        Possible reasons:<br>
        • PSU websites are temporarily unavailable<br>
        • Netlify function timed out<br>
        • Network connectivity issue<br><br>
        Please try again in a few minutes.
      </div>`;
  } finally {
    btn.classList.remove('loading');
    btn.disabled = false;
  }
}

// ─── COUNTDOWN TIMER ─────────────────────────────────────────────────────────
function startCountdown() {
  if (refreshTimer) clearInterval(refreshTimer);

  refreshTimer = setInterval(() => {
    const remaining = nextRefreshAt - Date.now();

    if (remaining <= 0) {
      clearInterval(refreshTimer);
      fetchAllTenders();
      return;
    }

    const h = Math.floor(remaining / 3600000);
    const m = Math.floor((remaining % 3600000) / 60000);
    const s = Math.floor((remaining % 60000) / 1000);
    document.getElementById('countdownBadge').textContent =
      `Next sync: ${String(h).padStart(2,'0')}:${String(m).padStart(2,'0')}:${String(s).padStart(2,'0')}`;
  }, 1000);
}

// ─── RENDER DASHBOARD ─────────────────────────────────────────────────────────
function renderDashboard() {
  // Apply filters
  let filtered = allTenders.filter(t => {
    const matchStatus = currentFilter === 'all' || t.status === currentFilter;
    const matchSearch = !searchTerm ||
      (t.title || '').toLowerCase().includes(searchTerm) ||
      (t.organization || '').toLowerCase().includes(searchTerm) ||
      (t.tenderId || '').toLowerCase().includes(searchTerm);
    return matchStatus && matchSearch;
  });

  // Stats
  document.getElementById('totalCount').textContent = allTenders.length;
  document.getElementById('openCount').textContent = allTenders.filter(t => t.status === 'open').length;
  document.getElementById('closedCount').textContent = allTenders.filter(t => t.status === 'closed').length;
  document.getElementById('awardedCount').textContent = allTenders.filter(t => t.status === 'awarded').length;

  // Group by source
  const bySource = {};
  filtered.forEach(t => {
    const src = t.source || 'Unknown';
    if (!bySource[src]) bySource[src] = { tenders: [], url: t.sourceUrl || '#', color: t.sourceColor || '#FF6B00' };
    bySource[src].tenders.push(t);
  });

  document.getElementById('sourceCount').textContent = Object.keys(bySource).length;

  if (filtered.length === 0) {
    document.getElementById('dashboardContent').innerHTML = `
      <div class="no-data">📭 No tenders found matching your criteria.</div>`;
    return;
  }

  let html = '';
  for (const [sourceName, sourceData] of Object.entries(bySource)) {
    html += `
      <div class="source-section" style="border-left-color:${sourceData.color}">
        <div class="source-header">
          <div class="source-name">
            ${sourceName}
            <a href="${sourceData.url}" target="_blank" rel="noopener">↗ Visit Portal</a>
          </div>
          <div class="source-count">${sourceData.tenders.length} tender(s)</div>
        </div>
        <div style="overflow-x:auto;">
          <table class="tender-table">
            <thead>
              <tr>
                <th>Tender ID</th>
                <th>Title / Organization</th>
                <th>Value (INR)</th>
                <th>Open Date</th>
                <th>Close Date</th>
                <th>Status</th>
                <th>Winner Details</th>
                <th>Source</th>
              </tr>
            </thead>
            <tbody>
              ${sourceData.tenders.map(t => renderTenderRow(t)).join('')}
            </tbody>
          </table>
        </div>
      </div>`;
  }

  document.getElementById('dashboardContent').innerHTML = html;
}

// ─── RENDER SINGLE ROW ────────────────────────────────────────────────────────
function renderTenderRow(t) {
  const statusClass = t.status || 'open';
  const statusEmoji = { open: '●', closed: '●', awarded: '●' }[statusClass] || '●';

  const winner = t.winner
    ? `<div class="winner-info">
        <div class="winner-name">${esc(t.winner.name || '—')}</div>
        ${t.winner.email ? `<div class="winner-contact">✉ ${esc(t.winner.email)}</div>` : ''}
        ${t.winner.phone ? `<div class="winner-contact">📞 ${esc(t.winner.phone)}</div>` : ''}
        ${t.winner.address ? `<div class="winner-contact">📍 ${esc(t.winner.address)}</div>` : ''}
       </div>`
    : '<span style="color:#ccc;font-family:monospace;font-size:11px;">N/A</span>';

  return `
    <tr>
      <td><div class="tender-id">${esc(t.tenderId || 'N/A')}</div></td>
      <td>
        <div class="tender-title">${esc(t.title || 'Untitled')}</div>
        <div class="tender-org">${esc(t.organization || '')}</div>
      </td>
      <td><div class="value-text">${esc(t.value || '—')}</div></td>
      <td>
        <div class="date-text">${esc(t.openDate || '—')}</div>
      </td>
      <td>
        <div class="date-text">${esc(t.closeDate || '—')}</div>
      </td>
      <td>
        <span class="status-badge ${statusClass}">
          ${statusEmoji} ${statusClass.toUpperCase()}
        </span>
      </td>
      <td>${winner}</td>
      <td>
        ${t.link
          ? `<a class="source-link" href="${esc(t.link)}" target="_blank" rel="noopener">↗ View</a>`
          : `<span class="source-link" style="opacity:0.4">—</span>`}
      </td>
    </tr>`;
}

// ─── UTILITY ──────────────────────────────────────────────────────────────────
function esc(str) {
  if (!str) return '';
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

// ─── INIT ─────────────────────────────────────────────────────────────────────
fetchAllTenders();
