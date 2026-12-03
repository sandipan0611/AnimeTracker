function decodeHtmlEntities(str) {
  if (!str) return '';
  return str
    .replace(/&quot;/g, '"')
    .replace(/&#039;|&apos;/g, "'")
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&#(\d+);/g, (_, code) => String.fromCharCode(Number(code)))
    .trim();
}

function parseHianimeHtml(html) {
  const items = [];
  const blocks = html.split('<div class="flw-item').slice(1);

  for (const block of blocks) {
    const idMatch = block.match(/data-id="([^"]+)"/);
    const imgMatch = block.match(/<img[^>]+src="([^"]+)"[^>]*class="film-poster-img"/i)
      || block.match(/class="film-poster-img"[^>]*src="([^"]+)"/i)
      || block.match(/<img[^>]+src="([^"]+)"/i);
    const linkMatch = block.match(/<h3 class="film-name">[\s\S]*?<a[^>]+href="([^"]+)"[^>]*title="([^"]*)"/i)
      || block.match(/<a[^>]+href="(https:\/\/hianime\.fm\/[^"]+)"[^>]*class="dynamic-name"[^>]*title="([^"]*)"/i);
    const subMatch = block.match(/tick-sub[^>]*>(?:<[^>]+>)*\s*(\d+)/i);
    const dubMatch = block.match(/tick-dub[^>]*>(?:<[^>]+>)*\s*(\d+)/i);
    const epsMatch = block.match(/tick-eps[^>]*>\s*(\d+)/i);
    const typeMatch = block.match(/class="fdi-item"[^>]*>([^<]+)</i);
    const durMatch = block.match(/class="fdi-item fdi-duration"[^>]*>([^<]+)</i);

    const id = idMatch ? idMatch[1] : null;
    const title = linkMatch ? decodeHtmlEntities(linkMatch[2]) : null;
    const url = linkMatch ? linkMatch[1] : null;
    const poster = imgMatch ? imgMatch[1] : '';

    if (!id || !title) continue;

    items.push({
      id,
      title,
      url,
      poster,
      sub: subMatch ? Number(subMatch[1]) : null,
      dub: dubMatch ? Number(dubMatch[1]) : null,
      totalEpisodes: epsMatch ? Number(epsMatch[1]) : (subMatch ? Number(subMatch[1]) : null),
      type: typeMatch ? typeMatch[1].trim() : 'TV',
      duration: durMatch ? durMatch[1].trim() : ''
    });
  }

  const hasNext = /rel="next"|title="Next"/i.test(html);
  return { items, hasNext };
}

async function fetchHianimeCatalog({ q = '', letter = '', page = 1 }) {
  let targetUrl;
  if (q.trim()) {
    targetUrl = `https://hianime.fm/search?keyword=${encodeURIComponent(q.trim())}&page=${page}`;
  } else if (letter && letter !== 'all') {
    targetUrl = `https://hianime.fm/az-list/${encodeURIComponent(letter)}?page=${page}`;
  } else {
    targetUrl = `https://hianime.fm/az-list?page=${page}`;
  }

  const res = await fetch(targetUrl, {
    headers: {
      'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
      'Accept': 'text/html,application/xhtml+xml'
    }
  });

  if (!res.ok) {
    throw new Error(`hianime.fm returned HTTP ${res.status}`);
  }

  const html = await res.text();
  return parseHianimeHtml(html);
}

async function fetchAnimeGenres(animeUrl) {
  if (!animeUrl || !animeUrl.startsWith('https://hianime.fm/')) return [];
  try {
    const res = await fetch(animeUrl, {
      headers: {
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
        'Accept': 'text/html,application/xhtml+xml'
      }
    });
    if (!res.ok) return [];
    const html = await res.text();
    const matches = [...html.matchAll(/href="https:\/\/hianime\.fm\/genre\/[^"]+"[^>]*>([^<]+)</gi)];
    const genres = [...new Set(matches.map(m => decodeHtmlEntities(m[1])).filter(Boolean))];
    return genres.slice(0, 8);
  } catch {
    return [];
  }
}

module.exports = { fetchHianimeCatalog, fetchAnimeGenres };
