const state = {
  user: null,
  tracked: [],
  statusFilter: 'All',
  watchlistQuery: '',
  browseItems: [],
  browseQuery: '',
  browseLetter: 'all',
  browsePage: 1,
  browseHasNext: false
};

const AZ_LETTERS = ['all', '0-9', ...'ABCDEFGHIJKLMNOPQRSTUVWXYZ'.split('')];
const STATUS_OPTIONS = ['Watch Later', 'Watched'];

const el = {
  tabs: document.querySelectorAll('.tab'),
  views: document.querySelectorAll('.view'),
  watchlistCount: document.getElementById('watchlist-count'),
  statsBar: document.getElementById('stats-bar'),
  statusFilters: document.getElementById('status-filters'),
  watchlistSearch: document.getElementById('watchlist-search'),
  watchlistGrid: document.getElementById('watchlist-grid'),
  watchlistEmpty: document.getElementById('watchlist-empty'),
  homeSearchForm: document.getElementById('home-search-form'),
  homeSearchInput: document.getElementById('home-search-input'),
  homeSearchClear: document.getElementById('home-search-clear'),
  homeSearchStatus: document.getElementById('home-search-status'),
  homeSearchResults: document.getElementById('home-search-results'),
  goBrowseBtn: document.getElementById('go-browse-btn'),
  authForm: document.getElementById('auth-form'),
  authUsername: document.getElementById('auth-username'),
  authPassword: document.getElementById('auth-password'),
  authRegisterBtn: document.getElementById('auth-register-btn'),
  authUserInfo: document.getElementById('auth-user-info'),
  authUserBadge: document.getElementById('auth-user-badge'),
  authLogoutBtn: document.getElementById('auth-logout-btn'),
  browseSearchForm: document.getElementById('browse-search-form'),
  browseSearchInput: document.getElementById('browse-search-input'),
  azBar: document.getElementById('az-bar'),
  browseStatus: document.getElementById('browse-status'),
  browseGrid: document.getElementById('browse-grid'),
  prevPage: document.getElementById('prev-page'),
  nextPage: document.getElementById('next-page'),
  pageIndicator: document.getElementById('page-indicator')
};

function switchTab(tabName) {
  el.tabs.forEach(t => {
    const active = t.dataset.tab === tabName;
    t.classList.toggle('active', active);
    t.setAttribute('aria-selected', String(active));
  });
  el.views.forEach(v => {
    v.classList.toggle('active', v.id === `view-${tabName}`);
  });
  if (tabName === 'browse' && state.browseItems.length === 0) {
    loadBrowseCatalog();
  }
}

el.tabs.forEach(t => t.addEventListener('click', () => switchTab(t.dataset.tab)));
el.goBrowseBtn.addEventListener('click', () => switchTab('browse'));

async function api(url, options = {}) {
  const res = await fetch(url, {
    headers: { 'Content-Type': 'application/json' },
    ...options
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error || 'Request failed');
  return data;
}

async function loadSession() {
  try {
    const data = await api('/api/auth/me');
    state.user = data.user || null;
  } catch {
    state.user = null;
  }
  renderAuth();
}

function renderAuth() {
  if (state.user) {
    el.authForm.classList.add('hidden');
    el.authUserInfo.classList.remove('hidden');
    el.authUserBadge.textContent = state.user.username;
  } else {
    el.authForm.classList.remove('hidden');
    el.authUserInfo.classList.add('hidden');
  }
}

el.authForm.addEventListener('submit', async e => {
  e.preventDefault();
  try {
    const data = await api('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify({
        username: el.authUsername.value.trim(),
        password: el.authPassword.value
      })
    });
    state.user = data.user;
    renderAuth();
    loadTracked();
  } catch (err) {
    alert(err.message);
  }
});

el.authRegisterBtn.addEventListener('click', async () => {
  try {
    const data = await api('/api/auth/register', {
      method: 'POST',
      body: JSON.stringify({
        username: el.authUsername.value.trim(),
        password: el.authPassword.value
      })
    });
    state.user = data.user;
    renderAuth();
    loadTracked();
  } catch (err) {
    alert(err.message);
  }
});

el.authLogoutBtn.addEventListener('click', async () => {
  await api('/api/auth/logout', { method: 'POST' });
  state.user = null;
  renderAuth();
  loadTracked();
});

async function loadTracked() {
  try {
    const data = await api('/api/tracked');
    state.tracked = data.items || [];
  } catch {
    state.tracked = [];
  }
  renderWatchlist();
  if (state.browseItems.length > 0) renderBrowse();
}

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
  el.watchlistCount.textContent = counts.Total;
  el.statsBar.innerHTML = Object.entries(counts)
    .map(([label, val]) => `
      <div class="stat-card">
        <div class="stat-label">${label}</div>
        <div class="stat-value">${val}</div>
      </div>
    `).join('');
}

function renderWatchlist() {
  renderStats();
  const q = state.watchlistQuery.toLowerCase();
  const filtered = state.tracked.filter(item => {
    const matchStatus =
      state.statusFilter === 'All' ||
      (state.statusFilter === 'Favourites' ? Boolean(item.isFavourite) : item.status === state.statusFilter);
    const matchQuery = !q || item.title.toLowerCase().includes(q);
    return matchStatus && matchQuery;
  });

  el.watchlistEmpty.classList.toggle('hidden', filtered.length > 0);
  el.watchlistGrid.innerHTML = '';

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
          <button class="btn danger remove-btn">Remove</button>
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
    card.querySelector('.remove-btn').addEventListener('click', () => removeTracked(item.id));

    el.watchlistGrid.appendChild(card);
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
    if (state.browseItems.length > 0) renderBrowse();
  } catch (err) {
    alert(err.message);
  }
}

async function trackAnime(anime) {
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
    renderBrowse();
  } catch (err) {
    alert(err.message);
  }
}

el.statusFilters.addEventListener('click', e => {
  const btn = e.target.closest('.pill');
  if (!btn) return;
  state.statusFilter = btn.dataset.status;
  el.statusFilters.querySelectorAll('.pill').forEach(p => p.classList.toggle('active', p === btn));
  renderWatchlist();
});

el.watchlistSearch.addEventListener('input', e => {
  state.watchlistQuery = e.target.value;
  renderWatchlist();
});

el.homeSearchForm.addEventListener('submit', async e => {
  e.preventDefault();
  const q = el.homeSearchInput.value.trim();
  if (!q) return;

  el.homeSearchClear.classList.remove('hidden');
  el.homeSearchStatus.textContent = `Searching hianime.fm for "${q}"...`;
  el.homeSearchStatus.classList.remove('hidden');
  el.homeSearchResults.classList.add('hidden');
  el.homeSearchResults.innerHTML = '';

  try {
    const data = await api(`/api/anime?q=${encodeURIComponent(q)}&page=1`);
    const items = data.items || [];
    if (items.length === 0) {
      el.homeSearchStatus.textContent = `No results found on hianime.fm for "${q}".`;
      return;
    }
    el.homeSearchStatus.classList.add('hidden');
    el.homeSearchResults.classList.remove('hidden');
    renderAnimeCards(items, el.homeSearchResults);
  } catch (err) {
    el.homeSearchStatus.textContent = `Search failed: ${err.message}`;
  }
});

el.homeSearchClear.addEventListener('click', () => {
  el.homeSearchInput.value = '';
  el.homeSearchClear.classList.add('hidden');
  el.homeSearchStatus.classList.add('hidden');
  el.homeSearchResults.classList.add('hidden');
  el.homeSearchResults.innerHTML = '';
});

function renderAzBar() {
  el.azBar.innerHTML = AZ_LETTERS.map(l => `
    <button class="az-btn ${state.browseLetter === l ? 'active' : ''}" data-letter="${l}">
      ${l === 'all' ? 'All' : l}
    </button>
  `).join('');
}

el.azBar.addEventListener('click', e => {
  const btn = e.target.closest('.az-btn');
  if (!btn) return;
  state.browseLetter = btn.dataset.letter;
  state.browseQuery = '';
  el.browseSearchInput.value = '';
  state.browsePage = 1;
  renderAzBar();
  loadBrowseCatalog();
});

el.browseSearchForm.addEventListener('submit', e => {
  e.preventDefault();
  state.browseQuery = el.browseSearchInput.value.trim();
  state.browsePage = 1;
  loadBrowseCatalog();
});

el.prevPage.addEventListener('click', () => {
  if (state.browsePage > 1) {
    state.browsePage--;
    loadBrowseCatalog();
  }
});

el.nextPage.addEventListener('click', () => {
  if (state.browseHasNext) {
    state.browsePage++;
    loadBrowseCatalog();
  }
});

async function loadBrowseCatalog() {
  el.browseStatus.textContent = 'Fetching anime list from hianime.fm...';
  el.browseStatus.classList.remove('hidden');
  el.browseGrid.innerHTML = '';

  try {
    const params = new URLSearchParams({
      page: String(state.browsePage),
      letter: state.browseLetter,
      q: state.browseQuery
    });
    const data = await api(`/api/anime?${params.toString()}`);
    state.browseItems = data.items || [];
    state.browseHasNext = Boolean(data.hasNext);
    el.pageIndicator.textContent = `Page ${state.browsePage}`;
    el.prevPage.disabled = state.browsePage <= 1;
    el.nextPage.disabled = !state.browseHasNext;

    if (state.browseItems.length === 0) {
      el.browseStatus.textContent = 'No anime found on hianime.fm for this query.';
    } else {
      el.browseStatus.classList.add('hidden');
      renderBrowse();
    }
  } catch (err) {
    el.browseStatus.textContent = `Failed to load from hianime.fm: ${err.message}`;
  }
}

function renderAnimeCards(items, container) {
  const trackedIds = new Set(state.tracked.map(t => t.id));
  container.innerHTML = '';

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
        await trackAnime(anime);
        if (!el.homeSearchResults.classList.contains('hidden')) {
          renderAnimeCards(items, container);
        }
      });
    }
    container.appendChild(card);
  }
}

function renderBrowse() {
  renderAnimeCards(state.browseItems, el.browseGrid);
}

function escapeHtml(str) {
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

renderAzBar();
loadSession();
loadTracked();
