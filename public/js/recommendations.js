import { api, escapeHtml } from './api.js';
import { initAuth, loadSession } from './auth.js';

const incomingEl = document.getElementById('incoming-recs');
const sentEl = document.getElementById('sent-recs');

async function loadRecommendations() {
  try {
    const data = await api('/api/recommendations');
    renderIncoming(data.incoming || []);
    renderSent(data.sent || []);
  } catch {
    incomingEl.innerHTML = '<p class="muted">Sign in to view recommendations.</p>';
    sentEl.innerHTML = '';
  }
}

function renderGenreTags(genres = []) {
  if (!genres || genres.length === 0) return '';
  return `<div class="genre-tags">${genres.slice(0, 4).map(g => `<span class="genre-tag">${escapeHtml(g)}</span>`).join('')}</div>`;
}

function renderIncoming(items) {
  if (items.length === 0) {
    incomingEl.innerHTML = '<p class="muted">No recommendations from friends yet.</p>';
    return;
  }
  incomingEl.innerHTML = '';
  for (const rec of items) {
    const card = document.createElement('article');
    card.className = 'card';
    card.innerHTML = `
      <div class="poster-wrap">
        <img src="${rec.poster || ''}" alt="${escapeHtml(rec.title)}" loading="lazy" />
        <span class="type-tag">From ${escapeHtml(rec.from_username)}</span>
      </div>
      <div class="card-body">
        <h3 class="card-title">
          <a href="${rec.url || '#'}" target="_blank" rel="noopener noreferrer">${escapeHtml(rec.title)}</a>
        </h3>
        ${renderGenreTags(rec.genres)}
        ${rec.message ? `<p class="rec-msg">"${escapeHtml(rec.message)}"</p>` : ''}
        <div class="controls">
          <button class="btn primary add-btn">+ Add to Watchlist</button>
          <button class="btn danger dismiss-btn">Dismiss</button>
        </div>
      </div>
    `;
    card.querySelector('.add-btn').addEventListener('click', async e => {
      await api('/api/tracked', {
        method: 'POST',
        body: JSON.stringify({
          id: rec.anime_id,
          title: rec.title,
          url: rec.url,
          poster: rec.poster,
          type: rec.type,
          totalEpisodes: rec.total_episodes,
          genres: rec.genres,
          status: 'Watch Later',
          episodesWatched: 0
        })
      });
      e.target.textContent = '✓ Added';
      e.target.disabled = true;
    });
    card.querySelector('.dismiss-btn').addEventListener('click', async () => {
      await api(`/api/recommendations/${rec.id}`, { method: 'DELETE' });
      loadRecommendations();
    });
    incomingEl.appendChild(card);
  }
}

function renderSent(items) {
  if (items.length === 0) {
    sentEl.innerHTML = '<p class="muted">You haven\'t recommended any anime yet.</p>';
    return;
  }
  sentEl.innerHTML = '';
  for (const rec of items) {
    const card = document.createElement('article');
    card.className = 'card';
    card.innerHTML = `
      <div class="poster-wrap">
        <img src="${rec.poster || ''}" alt="${escapeHtml(rec.title)}" loading="lazy" />
        <span class="type-tag">To ${escapeHtml(rec.to_username)}</span>
      </div>
      <div class="card-body">
        <h3 class="card-title">
          <a href="${rec.url || '#'}" target="_blank" rel="noopener noreferrer">${escapeHtml(rec.title)}</a>
        </h3>
        ${renderGenreTags(rec.genres)}
        ${rec.message ? `<p class="rec-msg">"${escapeHtml(rec.message)}"</p>` : ''}
      </div>
    `;
    sentEl.appendChild(card);
  }
}

initAuth(() => loadRecommendations());
loadSession().then(loadRecommendations);
