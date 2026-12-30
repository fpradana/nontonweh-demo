// Netlify Function: Secure Server-Side Proxy for TMDB API v3/v4
// Set TMDB_API_KEY in Netlify Site Configuration -> Environment variables.
// Supports both TMDB v3 API Key and v4 Read Access Token (starts with "eyJ").

const TMDB_BASE = "https://api.themoviedb.org/3";
const ALLOWED_TABS = new Set(["now_playing", "upcoming", "popular", "top_rated"]);

function json(statusCode, body, cacheSec = 0) {
  const headers = {
    "Content-Type": "application/json; charset=utf-8",
    "Access-Control-Allow-Origin": "*",
    "Access-Control-Allow-Methods": "GET, OPTIONS",
  };
  if (cacheSec > 0) {
    headers["Cache-Control"] = `public, max-age=${cacheSec}, stale-while-revalidate=600`;
  } else {
    headers["Cache-Control"] = "no-store";
  }
  return { statusCode, headers, body: JSON.stringify(body) };
}

async function tmdbFetch(path, params, apiKey) {
  const url = new URL(TMDB_BASE + path);
  const isBearer = apiKey.startsWith("eyJ");
  const search = new URLSearchParams({ language: "en-US", ...params });
  if (!isBearer) search.set("api_key", apiKey);
  url.search = search.toString();

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 8000);
  try {
    const res = await fetch(url.toString(), {
      headers: isBearer ? { Authorization: `Bearer ${apiKey}` } : undefined,
      signal: controller.signal,
    });
    if (!res.ok) {
      throw new Error(`TMDB HTTP ${res.status}`);
    }
    return await res.json();
  } finally {
    clearTimeout(timer);
  }
}

function dayOffset(offset) {
  return new Date(Date.now() + offset * 86400000).toISOString().slice(0, 10);
}

function discoverParams(tab, genre) {
  const byTab = {
    now_playing: { "release_date.gte": dayOffset(-45), "release_date.lte": dayOffset(0), with_release_type: "2|3" },
    upcoming: { "release_date.gte": dayOffset(1), with_release_type: "2|3" },
    popular: {},
    top_rated: { sort_by: "vote_average.desc", "vote_count.gte": "300" },
  };
  return { ...(byTab[tab] || {}), with_genres: String(genre), include_adult: "false" };
}

exports.handler = async function handler(event) {
  if (event.httpMethod === "OPTIONS") {
    return json(204, {});
  }
  if (event.httpMethod !== "GET") {
    return json(405, { error: "Method not allowed" });
  }

  const apiKey = (process.env.TMDB_API_KEY || "").trim();
  const q = event.queryStringParameters || {};
  const action = q.action || "status";

  if (action === "status") {
    return json(200, {
      configured: Boolean(apiKey),
      authType: !apiKey ? "none" : apiKey.startsWith("eyJ") ? "v4-bearer" : "v3-key",
    });
  }

  if (!apiKey) {
    return json(503, { error: "TMDB_API_KEY belum dipasang di Environment Variables Netlify." });
  }

  try {
    if (action === "list") {
      const tab = ALLOWED_TABS.has(q.tab) ? q.tab : "now_playing";
      const page = Math.max(1, Math.min(500, parseInt(q.page || "1", 10) || 1));
      const genre = parseInt(q.genre || "0", 10) || 0;
      const path = genre ? "/discover/movie" : `/movie/${tab}`;
      const params = {
        region: "ID",
        page: String(page),
        ...(genre ? discoverParams(tab, genre) : {}),
      };
      const data = await tmdbFetch(path, params, apiKey);
      return json(200, data, 300);
    }

    if (action === "search") {
      const query = (q.q || "").trim();
      if (!query) return json(200, { page: 1, total_pages: 1, total_results: 0, results: [] });
      const page = Math.max(1, Math.min(500, parseInt(q.page || "1", 10) || 1));
      const data = await tmdbFetch(
        "/search/movie",
        { query, region: "ID", page: String(page), include_adult: "false" },
        apiKey
      );
      return json(200, data, 120);
    }

    if (action === "detail") {
      const id = parseInt(q.id || "0", 10);
      if (!Number.isInteger(id) || id <= 0) {
        return json(400, { error: "ID film tidak valid." });
      }
      const data = await tmdbFetch(
        `/movie/${id}`,
        { append_to_response: "credits,videos,release_dates", include_video_language: "en,id,null" },
        apiKey
      );
      // Jika sinopsis bahasa Inggris kosong, ambil fallback bahasa Indonesia
      if (!data.overview) {
        try {
          const idRes = await tmdbFetch(`/movie/${id}`, { language: "id-ID" }, apiKey);
          if (idRes && idRes.overview) data.overview = idRes.overview;
        } catch {
          // Abaikan jika fallback gagal
        }
      }
      return json(200, data, 600);
    }

    return json(400, { error: "Action tidak dikenal." });
  } catch (err) {
    return json(502, { error: err.message || "Gagal menghubungi TMDB API." });
  }
};
