import { api, escapeHtml } from './api.js';
import { state } from './state.js';

const STATUS_OPTIONS = ['Watch Later', 'Watched'];

const watchlistCount = document.getElementById('watchlist-count');
const statsBar = document.getElementById('stats-bar');
const statusFilters = document.getElementById('status-filters');
const watchlistSearch = document.getElementById('watchlist-search');
const watchlistGrid = document.getElementById('watchlist-grid');
const watchlistEmpty = document.getElementById('watchlist-empty');

function renderStats() {
  const counts = {
    Total: state.tracked.length,
    'Watch Later': 0,
    Watched: 0,
    Favourites: 0,
    Episodes: 0
  };
  for (const item of state.tracked) {
    if (counts[item.status] !== undefined) counts[item.status]++;
    if (item.isFavourite) counts.Favourites++;
    counts.Episodes += Number(item.episodesWatched || 0);
  }
  watchlistCount.textContent = counts.Total;
  statsBar.innerHTML = Object.entries(counts)
    .map(([label, val]) => `
      <div class="stat-card">
        <div class="stat-label">${label}</div>
        <div class="stat-value">${val}</div>
      </div>
    `).join('');
}

export function renderWatchlist() {
  renderStats();
  const q = state.watchlistQuery.toLowerCase();
  const filtered = state.tracked.filter(item => {
    const matchStatus =
      state.statusFilter === 'All' ||
      (state.statusFilter === 'Favourites' ? Boolean(item.isFavourite) : item.status === state.statusFilter);
    const matchQuery = !q || item.title.toLowerCase().includes(q);
    return matchStatus && matchQuery;
  });

  watchlistEmpty.classList.toggle('hidden', filtered.length > 0);
  watchlistGrid.innerHTML = '';

  for (const item of filtered) {
    const card = document.createElement('article');
    card.className = 'card';
    const totalLabel = item.totalEpisodes ? ` / ${item.totalEpisodes}` : '';

    card.innerHTML = `
      <div class="poster-wrap">
        <img src="${item.poster || ''}" alt="${escapeHtml(item.title)}" loading="lazy" />
        <span class="type-tag">${escapeHtml(item.type || 'TV')}</span>
        <span class="ep-tag">Ep ${item.episodesWatched || 0}${totalLabel}</span>
      </div>
      <div class="card-body">
        <h3 class="card-title">
          <a href="${item.url || '#'}" target="_blank" rel="noopener noreferrer">${escapeHtml(item.title)}</a>
        </h3>
        ${(item.genres && item.genres.length > 0) ? `<div class="genre-tags">${item.genres.slice(0, 4).map(g => `<span class="genre-tag">${escapeHtml(g)}</span>`).join('')}</div>` : ''}
        <div class="controls">
          <div class="control-row">
            <select class="status-select" aria-label="Watch status">
              ${STATUS_OPTIONS.map(s => `<option value="${s}" ${item.status === s ? 'selected' : ''}>${s}</option>`).join('')}
            </select>
            <button class="btn fav-btn ${item.isFavourite ? 'primary' : ''}" title="Toggle Favourite">
              ${item.isFavourite ? '★ Fav' : '☆ Fav'}
            </button>
          </div>
          <div class="control-row">
            <input type="number" min="0" ${item.totalEpisodes ? `max="${item.totalEpisodes}"` : ''} class="ep-input" value="${item.episodesWatched || 0}" aria-label="Episodes watched" />
            <button class="btn primary plus-ep-btn" title="Add 1 episode" ${item.totalEpisodes && (item.episodesWatched || 0) >= item.totalEpisodes ? 'disabled' : ''}>+1 Ep</button>
            <select class="rating-select" aria-label="Rating">
              <option value="">★</option>
              ${[10,9,8,7,6,5,4,3,2,1].map(n => `<option value="${n}" ${Number(item.rating) === n ? 'selected' : ''}>${n}/10</option>`).join('')}
            </select>
          </div>
          <div class="control-row">
            <button class="btn rec-btn" style="flex: 1;" title="Recommend to a friend">🎁 Recommend</button>
            <button class="btn danger remove-btn">Remove</button>
          </div>
        </div>
      </div>
    `;

    card.querySelector('.status-select').addEventListener('change', e => {
      updateTracked(item.id, { status: e.target.value });
    });
    card.querySelector('.fav-btn').addEventListener('click', () => {
      updateTracked(item.id, { isFavourite: !item.isFavourite });
    });
    card.querySelector('.ep-input').addEventListener('change', e => {
      let val = Math.max(0, Number(e.target.value || 0));
      if (item.totalEpisodes && val > item.totalEpisodes) {
        val = item.totalEpisodes;
        e.target.value = val;
      }
      const patch = { episodesWatched: val };
      if (val > 0 && item.status === 'Watch Later') {
        patch.status = 'Watched';
      }
      updateTracked(item.id, patch);
    });
    card.querySelector('.plus-ep-btn').addEventListener('click', () => {
      let nextEp = Number(item.episodesWatched || 0) + 1;
      if (item.totalEpisodes && nextEp > item.totalEpisodes) {
        nextEp = item.totalEpisodes;
      }
      const patch = { episodesWatched: nextEp };
      if (item.totalEpisodes && nextEp >= item.totalEpisodes) {
        patch.status = 'Watched';
      }
      updateTracked(item.id, patch);
    });
    card.querySelector('.rating-select').addEventListener('change', e => {
      updateTracked(item.id, { rating: e.target.value ? Number(e.target.value) : null });
    });
    card.querySelector('.rec-btn').addEventListener('click', () => recommendToFriend(item));
    card.querySelector('.remove-btn').addEventListener('click', () => removeTracked(item.id));

    watchlistGrid.appendChild(card);
  }
}

export async function loadTracked() {
  try {
    const data = await api('/api/tracked');
    state.tracked = data.items || [];
  } catch {
    state.tracked = [];
  }
  renderWatchlist();
}

export async function trackAnime(anime) {
  try {
    const data = await api('/api/tracked', {
      method: 'POST',
      body: JSON.stringify({
        id: anime.id,
        title: anime.title,
        url: anime.url,
        poster: anime.poster,
        type: anime.type,
        totalEpisodes: anime.totalEpisodes,
        status: 'Watch Later',
        isFavourite: false,
        episodesWatched: 0
      })
    });
    state.tracked = data.items;
    renderWatchlist();
    return true;
  } catch (err) {
    alert(err.message);
    return false;
  }
}

async function updateTracked(id, patch) {
  try {
    const data = await api(`/api/tracked/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      body: JSON.stringify(patch)
    });
    state.tracked = data.items;
    renderWatchlist();
  } catch (err) {
    alert(err.message);
  }
}

async function removeTracked(id) {
  try {
    const data = await api(`/api/tracked/${encodeURIComponent(id)}`, { method: 'DELETE' });
    state.tracked = data.items;
    renderWatchlist();
  } catch (err) {
    alert(err.message);
  }
}

async function recommendToFriend(item) {
  try {
    const data = await api('/api/friends');
    const friends = data.friends || [];
    if (friends.length === 0) {
      alert('You have no friends yet. Go to the Friends page to add friends first!');
      return;
    }
    const list = friends.map((f, i) => `${i + 1}. ${f.username}`).join('\n');
    const choice = prompt(`Recommend "${item.title}" to which friend? Enter number:\n${list}`);
    if (!choice) return;
    const idx = Number(choice) - 1;
    const friend = friends[idx];
    if (!friend) {
      alert('Invalid selection.');
      return;
    }
    const message = prompt(`Optional message for ${friend.username}:`) || '';
    await api('/api/recommendations', {
      method: 'POST',
      body: JSON.stringify({
        toUserId: friend.id,
        animeId: item.id,
        title: item.title,
        url: item.url,
        poster: item.poster,
        type: item.type,
        totalEpisodes: item.totalEpisodes,
        genres: item.genres || [],
        message
      })
    });
    alert(`Recommended "${item.title}" to ${friend.username}!`);
  } catch (err) {
    alert(err.message);
  }
}

export function initWatchlistFilters() {
  statusFilters.addEventListener('click', e => {
    const btn = e.target.closest('.pill');
    if (!btn) return;
    state.statusFilter = btn.dataset.status;
    statusFilters.querySelectorAll('.pill').forEach(p => p.classList.toggle('active', p === btn));
    renderWatchlist();
  });

  watchlistSearch.addEventListener('input', e => {
    state.watchlistQuery = e.target.value;
    renderWatchlist();
  });
}
