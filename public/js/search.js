import { api, escapeHtml } from './api.js';
import { state } from './state.js';
import { trackAnime } from './watchlist.js';

const homeSearchForm = document.getElementById('home-search-form');
const homeSearchInput = document.getElementById('home-search-input');
const homeSearchClear = document.getElementById('home-search-clear');
const homeSearchStatus = document.getElementById('home-search-status');
const homeSearchResults = document.getElementById('home-search-results');

export function renderSearchResults(items) {
  const trackedIds = new Set(state.tracked.map(t => t.id));
  homeSearchResults.innerHTML = '';

  for (const anime of items) {
    const isTracked = trackedIds.has(anime.id);
    const card = document.createElement('article');
    card.className = 'card';
    card.innerHTML = `
      <div class="poster-wrap">
        <img src="${anime.poster || ''}" alt="${escapeHtml(anime.title)}" loading="lazy" />
        <span class="type-tag">${escapeHtml(anime.type || 'TV')}</span>
        ${anime.totalEpisodes ? `<span class="ep-tag">${anime.totalEpisodes} eps</span>` : ''}
      </div>
      <div class="card-body">
        <h3 class="card-title">
          <a href="${anime.url || '#'}" target="_blank" rel="noopener noreferrer">${escapeHtml(anime.title)}</a>
        </h3>
        <div class="controls">
          <button class="btn ${isTracked ? 'success' : 'primary'} track-btn" ${isTracked ? 'disabled' : ''}>
            ${isTracked ? '✓ In Watchlist' : '+ Add to Watchlist'}
          </button>
        </div>
      </div>
    `;
    if (!isTracked) {
      card.querySelector('.track-btn').addEventListener('click', async () => {
        const ok = await trackAnime(anime);
        if (ok) renderSearchResults(items);
      });
    }
    homeSearchResults.appendChild(card);
  }
}

export function initHomeSearch() {
  homeSearchForm.addEventListener('submit', async e => {
    e.preventDefault();
    const q = homeSearchInput.value.trim();
    if (!q) return;

    homeSearchClear.classList.remove('hidden');
    homeSearchStatus.textContent = `Searching hianime.fm for "${q}"...`;
    homeSearchStatus.classList.remove('hidden');
    homeSearchResults.classList.add('hidden');
    homeSearchResults.innerHTML = '';

    try {
      const data = await api(`/api/anime?q=${encodeURIComponent(q)}&page=1`);
      const items = data.items || [];
      state.lastSearchItems = items;
      if (items.length === 0) {
        homeSearchStatus.textContent = `No results found on hianime.fm for "${q}".`;
        return;
      }
      homeSearchStatus.classList.add('hidden');
      homeSearchResults.classList.remove('hidden');
      renderSearchResults(items);
    } catch (err) {
      homeSearchStatus.textContent = `Search failed: ${err.message}`;
    }
  });

  homeSearchClear.addEventListener('click', () => {
    homeSearchInput.value = '';
    state.lastSearchItems = [];
    homeSearchClear.classList.add('hidden');
    homeSearchStatus.classList.add('hidden');
    homeSearchResults.classList.add('hidden');
    homeSearchResults.innerHTML = '';
  });
}
