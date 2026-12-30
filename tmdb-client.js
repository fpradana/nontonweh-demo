// TMDB Client for Nontonweh Demo
// Priority: 1) Optional BYOK key in localStorage -> 2) Netlify Function Proxy (/api/tmdb) -> 3) Local 18-movie fallback
(function (global) {
  const D = global.NontonwehData;
  const BYOK_KEY = "nontonweh_tmdb_byok_v1";
  const CACHE_KEY = "nontonweh_tmdb_cache_v2";
  const CACHE_TTL_MS = 12 * 60 * 60 * 1000; // 12 jam
  const IMG_BASE = "https://image.tmdb.org/t/p";
  const TMDB_DIRECT_BASE = "https://api.themoviedb.org/3";

  const GENRE_BY_ID = {};
  Object.values(D.GENRES).forEach((g) => {
    GENRE_BY_ID[g.id] = g;
  });
  // Tambahan nama genre standar TMDB di luar 13 genre fallback
  Object.assign(GENRE_BY_ID, {
    99: { id: 99, name: "Dokumenter" },
    27: { id: 27, name: "Horor" },
    9648: { id: 9648, name: "Misteri" },
    10770: { id: 10770, name: "Film TV" },
    10752: { id: 10752, name: "Perang" },
    37: { id: 37, name: "Barat" },
  });

  let proxyAvailable = false;
  let initialized = false;
  let liveNowPlayingIds = null; // Array of top 10 tmdbId from TMDB now_playing when live
  const memoryCache = new Map();

  function loadPersistedCache() {
    try {
      const raw = localStorage.getItem(CACHE_KEY);
      if (!raw) return;
      const parsed = JSON.parse(raw);
      const now = Date.now();
      Object.entries(parsed).forEach(([id, entry]) => {
        if (entry && entry._cachedAt && now - entry._cachedAt < CACHE_TTL_MS) {
          memoryCache.set(Number(id), entry);
        }
      });
    } catch {
      // ignore corrupted cache
    }
  }

  function persistCache() {
    try {
      // Keep at most 120 most recent movies in localStorage to stay tiny
      const entries = Array.from(memoryCache.entries())
        .sort((a, b) => (b[1]._cachedAt || 0) - (a[1]._cachedAt || 0))
        .slice(0, 120);
      const obj = {};
      entries.forEach(([id, val]) => { obj[id] = val; });
      localStorage.setItem(CACHE_KEY, JSON.stringify(obj));
    } catch {
      // ignore quota errors
    }
  }

  function getByokKey() {
    try {
      return (localStorage.getItem(BYOK_KEY) || "").trim();
    } catch {
      return "";
    }
  }

  function setByokKey(key) {
    try {
      const clean = String(key || "").trim();
      if (clean) localStorage.setItem(BYOK_KEY, clean);
      else localStorage.removeItem(BYOK_KEY);
    } catch {
      // ignore
    }
    // Clear cached movies so mode switch refreshes cleanly
    memoryCache.clear();
    try { localStorage.removeItem(CACHE_KEY); } catch {}
    liveNowPlayingIds = null;
  }

  function getMode() {
    if (getByokKey()) return "byok";
    if (proxyAvailable) return "proxy";
    return "fallback";
  }

  function isLive() {
    return getMode() !== "fallback";
  }

  function normalizeSummary(raw) {
    const existing = memoryCache.get(raw.id);
    const genres = Array.isArray(raw.genres) && raw.genres.length
      ? raw.genres
      : (raw.genre_ids || []).map((id) => GENRE_BY_ID[id] || { id, name: "Lainnya" });

    const base = {
      tmdbId: raw.id,
      title: raw.title || existing?.title || `Film #${raw.id}`,
      originalTitle: raw.original_title || raw.title || existing?.originalTitle || "",
      overview: raw.overview || existing?.overview || "Sinopsis belum tersedia dalam bahasa Indonesia.",
      releaseDate: raw.release_date || existing?.releaseDate || "",
      tmdbRating: raw.vote_average != null ? Math.round(raw.vote_average * 10) / 10 : (existing?.tmdbRating ?? 0),
      genres: genres.length ? genres : (existing?.genres || []),
      runtimeMins: raw.runtime || existing?.runtimeMins || null,
      director: existing?.director || null,
      cast: existing?.cast || [],
      trailerKey: existing?.trailerKey || null,
      ageRating: existing?.ageRating || "13+",
      posterPath: raw.poster_path || existing?.posterPath || null,
      backdropPath: raw.backdrop_path || existing?.backdropPath || null,
      _full: existing?._full || false,
      _source: "tmdb",
      _cachedAt: Date.now(),
    };
    base.posterUrl = base.posterPath ? `${IMG_BASE}/w500${base.posterPath}` : D.getArtworkDataUri(base, "poster");
    base.backdropUrl = base.backdropPath
      ? `${IMG_BASE}/w1280${base.backdropPath}`
      : (base.posterPath ? `${IMG_BASE}/w780${base.posterPath}` : D.getArtworkDataUri(base, "still"));
    return base;
  }

  function normalizeDetail(raw) {
    const base = normalizeSummary(raw);
    const crew = raw.credits?.crew || [];
    const cast = (raw.credits?.cast || []).slice(0, 8).map((c) => ({
      name: c.name,
      character: c.character || "",
    }));
    const director = crew.find((c) => c.job === "Director")?.name || null;
    const ytVideos = (raw.videos?.results || []).filter((v) => v.site === "YouTube");
    const trailer = ytVideos.find((v) => v.type === "Trailer") || ytVideos.find((v) => v.type === "Teaser") || ytVideos[0];
    const idRelease = (raw.release_dates?.results || []).find((r) => r.iso_3166_1 === "ID");
    const cert = idRelease?.release_dates?.find((x) => x.certification)?.certification
      || (raw.release_dates?.results || []).find((r) => r.iso_3166_1 === "US")?.release_dates?.find((x) => x.certification)?.certification
      || "13+";

    base.runtimeMins = raw.runtime || base.runtimeMins;
    base.director = director;
    base.cast = cast;
    base.trailerKey = trailer?.key || null;
    base.ageRating = cert;
    base._full = true;
    base._cachedAt = Date.now();
    return base;
  }

  function cacheMovie(m) {
    memoryCache.set(m.tmdbId, m);
    persistCache();
    return m;
  }

  function getCachedMovie(tmdbId) {
    const id = Number(tmdbId);
    if (memoryCache.has(id)) return memoryCache.get(id);
    return null;
  }

  function getAllCachedMovies() {
    return Array.from(memoryCache.values());
  }

  // ---- Direct Browser Fetch (when BYOK key is set) ----
  async function directFetch(path, params = {}) {
    const key = getByokKey();
    const url = new URL(TMDB_DIRECT_BASE + path);
    const isBearer = key.startsWith("eyJ");
    const sp = new URLSearchParams({ language: "en-US", ...params });
    if (!isBearer) sp.set("api_key", key);
    url.search = sp.toString();

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 8000);
    try {
      const res = await fetch(url.toString(), {
        headers: isBearer ? { Authorization: `Bearer ${key}` } : undefined,
        signal: controller.signal,
      });
      if (!res.ok) throw new Error(`TMDB HTTP ${res.status}`);
      return await res.json();
    } finally {
      clearTimeout(timer);
    }
  }

  // ---- Netlify Function Proxy Fetch ----
  async function proxyFetch(params) {
    const qs = new URLSearchParams(params).toString();
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 8000);
    try {
      const res = await fetch(`/api/tmdb?${qs}`, { signal: controller.signal });
      if (!res.ok) throw new Error(`Proxy HTTP ${res.status}`);
      return await res.json();
    } finally {
      clearTimeout(timer);
    }
  }

  function dayOffset(offset) {
    return new Date(Date.now() + offset * 86400000).toISOString().slice(0, 10);
  }

  async function remoteList(tab, page, genreId) {
    const mode = getMode();
    let data;
    if (mode === "byok") {
      const path = genreId ? "/discover/movie" : `/movie/${tab}`;
      const extra = genreId
        ? {
            with_genres: String(genreId),
            include_adult: "false",
            ...(tab === "now_playing"
              ? { "release_date.gte": dayOffset(-45), "release_date.lte": dayOffset(0), with_release_type: "2|3" }
              : tab === "upcoming"
              ? { "release_date.gte": dayOffset(1), with_release_type: "2|3" }
              : tab === "top_rated"
              ? { sort_by: "vote_average.desc", "vote_count.gte": "300" }
              : {}),
          }
        : {};
      data = await directFetch(path, { region: "ID", page: String(page), ...extra });
    } else {
      data = await proxyFetch({
        action: "list",
        tab,
        page: String(page),
        ...(genreId ? { genre: String(genreId) } : {}),
      });
    }
    const results = (data.results || []).map((r) => cacheMovie(normalizeSummary(r)));
    return {
      results,
      page: data.page || page,
      totalPages: Math.min(data.total_pages || 1, 500),
      totalResults: data.total_results || results.length,
      source: mode,
    };
  }

  async function remoteSearch(query, page, genreId) {
    const mode = getMode();
    let data;
    if (mode === "byok") {
      data = await directFetch("/search/movie", { query, region: "ID", page: String(page), include_adult: "false" });
    } else {
      data = await proxyFetch({ action: "search", q: query, page: String(page) });
    }
    let results = (data.results || []).map((r) => cacheMovie(normalizeSummary(r)));
    if (genreId) results = results.filter((m) => m.genres.some((g) => g.id === genreId));
    return {
      results,
      page: data.page || page,
      totalPages: Math.min(data.total_pages || 1, 500),
      totalResults: data.total_results || results.length,
      source: mode,
    };
  }

  async function remoteDetail(tmdbId) {
    const mode = getMode();
    let raw;
    if (mode === "byok") {
      raw = await directFetch(`/movie/${tmdbId}`, {
        append_to_response: "credits,videos,release_dates",
        include_video_language: "en,id,null",
      });
      if (!raw.overview) {
        try {
          const idRes = await directFetch(`/movie/${tmdbId}`, { language: "id-ID" });
          if (idRes && idRes.overview) raw.overview = idRes.overview;
        } catch {}
      }
    } else {
      raw = await proxyFetch({ action: "detail", id: String(tmdbId) });
    }
    return cacheMovie(normalizeDetail(raw));
  }

  // ---- Fallback Helpers ----
  function fallbackList(tab, genreId) {
    let movies = [...D.MOVIES];
    if (tab === "now_playing") movies = movies.filter((m) => m.demoList === "now_playing");
    else if (tab === "upcoming") movies = movies.filter((m) => m.demoList === "upcoming");
    else if (tab === "top_rated") movies.sort((a, b) => b.tmdbRating - a.tmdbRating);
    if (genreId) movies = movies.filter((m) => m.genres.some((g) => g.id === genreId));
    return { results: movies, page: 1, totalPages: 1, totalResults: movies.length, source: "fallback" };
  }

  function fallbackSearch(query, genreId) {
    const ql = query.trim().toLowerCase();
    let movies = D.MOVIES.filter((m) =>
      m.title.toLowerCase().includes(ql) ||
      (m.director || "").toLowerCase().includes(ql) ||
      m.cast.some((c) => c.name.toLowerCase().includes(ql))
    );
    if (genreId) movies = movies.filter((m) => m.genres.some((g) => g.id === genreId));
    return { results: movies, page: 1, totalPages: 1, totalResults: movies.length, source: "fallback" };
  }

  // ---- Public API ----
  async function init() {
    loadPersistedCache();
    // Probe Netlify Function proxy only on http/https (not file://)
    if (global.location.protocol.startsWith("http")) {
      try {
        const controller = new AbortController();
        const timer = setTimeout(() => controller.abort(), 2500);
        const res = await fetch("/api/tmdb?action=status", { signal: controller.signal });
        clearTimeout(timer);
        if (res.ok) {
          const ct = res.headers.get("content-type") || "";
          if (ct.includes("application/json")) {
            const st = await res.json();
            proxyAvailable = Boolean(st && st.configured);
          }
        }
      } catch {
        proxyAvailable = false;
      }
    }
    initialized = true;
    await syncLiveNowPlaying();
    return { mode: getMode(), proxyAvailable };
  }

  async function syncLiveNowPlaying() {
    if (!isLive()) {
      liveNowPlayingIds = null;
      return null;
    }
    try {
      const list = await remoteList("now_playing", 1, 0);
      if (list.results.length >= 6) {
        liveNowPlayingIds = list.results.slice(0, 10).map((m) => m.tmdbId);
      }
      // Background-refresh editorial featured movies so their stills/posters become real TMDB photos!
      const editorialIds = [693134, 872585, 569094, 361743];
      editorialIds.forEach((id) => {
        if (!memoryCache.has(id)) {
          remoteDetail(id).catch(() => {});
        }
      });
      return liveNowPlayingIds;
    } catch (e) {
      console.warn("[TMDB] sync now_playing fallback:", e);
      liveNowPlayingIds = null;
      return null;
    }
  }

  async function testByokKey(key) {
    const clean = String(key || "").trim();
    if (!clean) return { ok: false, error: "API Key tidak boleh kosong." };
    const url = new URL(`${TMDB_DIRECT_BASE}/movie/now_playing`);
    const isBearer = clean.startsWith("eyJ");
    const sp = new URLSearchParams({ region: "ID", language: "en-US", page: "1" });
    if (!isBearer) sp.set("api_key", clean);
    url.search = sp.toString();
    try {
      const res = await fetch(url.toString(), {
        headers: isBearer ? { Authorization: `Bearer ${clean}` } : undefined,
      });
      if (!res.ok) return { ok: false, error: `TMDB menolak key ini (HTTP ${res.status}). Periksa kembali key v3 atau Read Access Token.` };
      const data = await res.json();
      if (!Array.isArray(data.results)) return { ok: false, error: "Respon TMDB tidak valid." };
      setByokKey(clean);
      await syncLiveNowPlaying();
      return { ok: true, count: data.results.length };
    } catch (e) {
      return { ok: false, error: "Gagal terhubung ke api.themoviedb.org." };
    }
  }

  async function listMovies(tab = "now_playing", page = 1, genreId = 0) {
    if (isLive()) {
      try {
        return await remoteList(tab, page, genreId);
      } catch (e) {
        console.warn("[TMDB] list fallback:", e);
      }
    }
    return fallbackList(tab, genreId);
  }

  async function searchMovies(query, page = 1, genreId = 0) {
    if (!query || !query.trim()) return { results: [], page: 1, totalPages: 1, totalResults: 0, source: getMode() };
    if (isLive()) {
      try {
        return await remoteSearch(query.trim(), page, genreId);
      } catch (e) {
        console.warn("[TMDB] search fallback:", e);
      }
    }
    return fallbackSearch(query, genreId);
  }

  async function getMovieDetail(tmdbId) {
    const id = Number(tmdbId);
    const cached = memoryCache.get(id);
    if (cached && cached._full) return cached;

    if (isLive()) {
      try {
        return await remoteDetail(id);
      } catch (e) {
        console.warn("[TMDB] detail fallback:", e);
      }
    }
    return cached || D.MOVIES.find((m) => m.tmdbId === id) || null;
  }

  function getLiveNowPlayingIds() {
    return liveNowPlayingIds;
  }

  global.NontonwehTMDB = {
    init,
    getMode,
    isLive,
    isProxyAvailable: () => proxyAvailable,
    getByokKey,
    setByokKey,
    testByokKey,
    syncLiveNowPlaying,
    listMovies,
    searchMovies,
    getMovieDetail,
    getCachedMovie,
    getAllCachedMovies,
    getLiveNowPlayingIds,
    isInitialized: () => initialized,
  };
})(window);
