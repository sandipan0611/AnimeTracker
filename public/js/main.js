import { initAuth, loadSession } from './auth.js';
import { initWatchlistFilters, loadTracked } from './watchlist.js';
import { initHomeSearch } from './search.js';

initAuth(() => {
  loadTracked();
});
initWatchlistFilters();
initHomeSearch();

loadSession();
loadTracked();
