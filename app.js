// Nontonweh Static Demo SPA — LocalStorage + TMDB Live (Netlify Proxy / BYOK / Fallback)
(function () {
  const D = window.NontonwehData;
  const T = window.NontonwehTMDB;
  const S = window.NontonwehStore;
  const QR = window.NontonwehQR;

  const isFileProtocol = window.location.protocol === "file:";
  let activeCountdownTimer = null;
  let routeRenderToken = 0;

  // ---- Formatters & Safe Helpers ----
  function esc(str) {
    return String(str ?? "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  function formatRupiah(num) {
    return "Rp " + Number(num || 0).toLocaleString("id-ID");
  }

  const CATEGORY_LABEL = { REVIEW: "Ulasan", FEATURE: "Fitur", LISTICLE: "Daftar" };
  const VERDICT_LABEL = {
    MUST_WATCH: "Wajib Tonton",
    WORTH_CINEMA: "Layak Bioskop",
    WAIT_STREAMING: "Tunggu Streaming",
    SKIP: "Lewati",
  };
  const CLASS_LABEL = {
    REGULAR: "Regular",
    IMAX: "IMAX",
    PREMIERE: "The Premiere",
    VELVET: "Velvet",
    VIP: "VIP",
  };
  const STATUS_LABEL = {
    PENDING: "Menunggu Bayar",
    CONFIRMED: "Terkonfirmasi",
    CANCELLED: "Dibatalkan",
    EXPIRED: "Kedaluwarsa",
  };

  function formatDateID(isoOrKey, short = false) {
    if (!isoOrKey) return "";
    const d = isoOrKey.length === 10 ? new Date(`${isoOrKey}T00:00:00`) : new Date(isoOrKey);
    if (isNaN(d.getTime())) return isoOrKey;
    return d.toLocaleDateString("id-ID", short
      ? { weekday: "short", day: "numeric", month: "short" }
      : { day: "numeric", month: "long", year: "numeric" });
  }

  function formatDayChip(dateKey) {
    const d = new Date(`${dateKey}T00:00:00`);
    const todayKey = D.dateKeyOffset(0);
    const tomorrowKey = D.dateKeyOffset(1);
    const dayName = dateKey === todayKey ? "Hari ini" : dateKey === tomorrowKey ? "Besok" : d.toLocaleDateString("id-ID", { weekday: "short" });
    const dayNum = d.toLocaleDateString("id-ID", { day: "numeric", month: "short" });
    return { dayName, dayNum };
  }

  function renderMarkdown(md) {
    const lines = String(md || "").replace(/\r\n/g, "\n").split("\n");
    let html = "";
    let inUl = false;
    let inOl = false;

    const closeLists = () => {
      if (inUl) { html += "</ul>"; inUl = false; }
      if (inOl) { html += "</ol>"; inOl = false; }
    };

    const inline = (txt) => {
      let s = esc(txt);
      s = s.replace(/\*\*(.+?)\*\*/g, "<strong>$1</strong>");
      s = s.replace(/\*(.+?)\*/g, "<em>$1</em>");
      s = s.replace(/`(.+?)`/g, '<code class="mono" style="background:var(--bg-subtle);padding:2px 5px;border-radius:4px;font-size:0.88em;">$1</code>');
      return s;
    };

    for (const rawLine of lines) {
      const line = rawLine.trim();
      if (!line) {
        closeLists();
        continue;
      }
      if (line.startsWith("### ")) {
        closeLists();
        html += `<h3>${inline(line.slice(4))}</h3>`;
      } else if (line.startsWith("## ")) {
        closeLists();
        html += `<h2>${inline(line.slice(3))}</h2>`;
      } else if (line.startsWith("> ")) {
        closeLists();
        html += `<blockquote>${inline(line.slice(2))}</blockquote>`;
      } else if (line.startsWith("- ") || line.startsWith("* ")) {
        if (inOl) { html += "</ol>"; inOl = false; }
        if (!inUl) { html += "<ul>"; inUl = true; }
        html += `<li>${inline(line.slice(2))}</li>`;
      } else if (/^\d+\.\s+/.test(line)) {
        if (inUl) { html += "</ul>"; inUl = false; }
        if (!inOl) { html += "<ol>"; inOl = true; }
        html += `<li>${inline(line.replace(/^\d+\.\s+/, ""))}</li>`;
      } else {
        closeLists();
        html += `<p>${inline(line)}</p>`;
      }
    }
    closeLists();
    return html;
  }

  function renderStars(rating, size = 15) {
    const r = Number(rating || 0);
    let out = `<span class="stars-display" aria-label="${r.toFixed(1)} dari 5 bintang">`;
    for (let i = 1; i <= 5; i++) {
      if (r >= i) {
        out += `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="currentColor"><path d="M12 2l3.09 6.26L22 9.27l-5 4.87L18.18 22 12 18.56 5.82 22 7 14.14l-5-4.87 6.91-1.01L12 2z"/></svg>`;
      } else if (r >= i - 0.5) {
        out += `<svg width="${size}" height="${size}" viewBox="0 0 24 24"><defs><linearGradient id="hs-${i}-${size}"><stop offset="50%" stop-color="currentColor"/><stop offset="50%" stop-color="#D8D4CC"/></linearGradient></defs><path fill="url(#hs-${i}-${size})" d="M12 2l3.09 6.26L22 9.27l-5 4.87L18.18 22 12 18.56 5.82 22 7 14.14l-5-4.87 6.91-1.01L12 2z"/></svg>`;
      } else {
        out += `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="#D8D4CC"><path d="M12 2l3.09 6.26L22 9.27l-5 4.87L18.18 22 12 18.56 5.82 22 7 14.14l-5-4.87 6.91-1.01L12 2z"/></svg>`;
      }
    }
    out += `</span>`;
    return out;
  }

  function brandBadge(brandCode) {
    const b = S.getBrand(brandCode) || { name: brandCode, accentHex: "#121212" };
    return `<span class="brand-badge"><span class="brand-dot" style="background:${b.accentHex}"></span>${esc(b.name)}</span>`;
  }

  // ---- Toast ----
  let toastTimer = null;
  function showToast(msg) {
    const el = document.getElementById("toast");
    el.textContent = msg;
    el.classList.remove("hidden");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => el.classList.add("hidden"), 3200);
  }

  // ---- Router ----
  function getRoute() {
    let full = isFileProtocol
      ? (window.location.hash.replace(/^#/, "") || "/")
      : (window.location.pathname + window.location.search);
    if (!full.startsWith("/")) full = "/" + full;
    const [path, qs] = full.split("?");
    const params = new URLSearchParams(qs || "");
    return { path: path.replace(/\/+$/, "") || "/", params };
  }

  function navigate(to, replace = false) {
    if (isFileProtocol) {
      if (replace) window.location.replace("#" + to);
      else window.location.hash = to;
    } else {
      if (replace) window.history.replaceState({}, "", to);
      else window.history.pushState({}, "", to);
    }
    window.scrollTo({ top: 0, behavior: "instant" });
    render();
  }

  document.addEventListener("click", (e) => {
    const a = e.target.closest("a[data-link]");
    if (!a) return;
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    e.preventDefault();
    const href = a.getAttribute("href");
    if (href) navigate(href);
  });

  window.addEventListener(isFileProtocol ? "hashchange" : "popstate", () => render());

  // ---- Generic Modal Helpers ----
  function openGenericModal(html, maxWidth = 540) {
    const backdrop = document.getElementById("generic-modal");
    const box = document.getElementById("generic-modal-box");
    box.style.maxWidth = `${maxWidth}px`;
    box.innerHTML = html;
    backdrop.classList.remove("hidden");
  }

  function closeGenericModal() {
    const backdrop = document.getElementById("generic-modal");
    const box = document.getElementById("generic-modal-box");
    backdrop.classList.add("hidden");
    box.innerHTML = ""; // Stop YouTube iframe playback on close
  }

  document.getElementById("generic-modal").addEventListener("click", (e) => {
    if (e.target.id === "generic-modal") closeGenericModal();
  });

  // ---- TMDB Settings Modal (Proxy Status + Optional BYOK) ----
  function openTmdbModal() {
    const mode = T.getMode();
    const proxyOn = T.isProxyAvailable();
    const byok = T.getByokKey();

    const modeDesc =
      mode === "proxy"
        ? "Terhubung via <strong>Netlify Functions Proxy</strong> (<code>TMDB_API_KEY</code> aman di server). Katalog, pencarian, poster asli, dan trailer YouTube aktif."
        : mode === "byok"
        ? "Terhubung via <strong>API Key Lokal (Browser)</strong>. Katalog, pencarian, poster asli, dan trailer YouTube aktif."
        : "Saat ini menggunakan <strong>18 Film Demo Fallback</strong> karena <code>TMDB_API_KEY</code> belum dipasang di Netlify dan belum ada key lokal.";

    openGenericModal(`
      <div style="display:flex;justify-content:space-between;align-items:flex-start;gap:12px;margin-bottom:16px;">
        <div>
          <div class="meta">Integrasi Public API</div>
          <h2 style="font-size:26px;margin-top:4px;">Pengaturan TMDB API</h2>
        </div>
        <button type="button" class="btn btn-ghost btn-sm" id="tmdb-modal-close">✕</button>
      </div>

      <div class="card" style="padding:14px 16px;background:var(--bg-subtle);font-size:13.5px;margin-bottom:18px;">
        <div style="display:flex;align-items:center;gap:8px;margin-bottom:6px;">
          <span class="demo-dot" style="background:${T.isLive() ? "#10B981" : "#D49B2A"};"></span>
          <strong class="mono" style="font-size:12px;">STATUS: ${mode === "proxy" ? "LIVE (NETLIFY PROXY)" : mode === "byok" ? "LIVE (KEY LOKAL)" : "FALLBACK DUMMY"}</strong>
        </div>
        <p class="text-secondary">${modeDesc}</p>
      </div>

      <form id="tmdb-byok-form" style="display:grid;gap:12px;">
        <div>
          <label class="label" for="tmdb-key-input">Tempel TMDB API Key (Opsional — untuk uji cepat di browser)</label>
          <input id="tmdb-key-input" type="password" class="field mono" style="font-size:13.5px;" value="${esc(byok)}" placeholder="v3 API Key atau v4 Read Access Token (eyJ...)" />
          <p class="text-secondary" style="font-size:12px;margin-top:6px;">
            Untuk publikasi Netlify yang aman bagi semua pengunjung, pasang <code>TMDB_API_KEY</code> di <strong>Netlify → Environment variables</strong> alih-alih di browser.
          </p>
        </div>
        <div id="tmdb-test-err" style="display:none;color:var(--accent-primary);font-size:13px;font-weight:500;"></div>
        <div style="display:flex;flex-wrap:wrap;justify-content:space-between;gap:10px;padding-top:6px;">
          ${byok ? `<button type="button" class="btn btn-outline btn-sm" id="tmdb-clear-byok">Putuskan Key Lokal</button>` : `<span></span>`}
          <div style="display:flex;gap:8px;">
            <button type="button" class="btn btn-outline btn-sm" id="tmdb-cancel-btn">Tutup</button>
            <button type="submit" class="btn btn-primary btn-sm" id="tmdb-save-btn">Uji & Hubungkan</button>
          </div>
        </div>
      </form>
    `, 520);

    document.getElementById("tmdb-modal-close").addEventListener("click", closeGenericModal);
    document.getElementById("tmdb-cancel-btn").addEventListener("click", closeGenericModal);

    const clearBtn = document.getElementById("tmdb-clear-byok");
    if (clearBtn) {
      clearBtn.addEventListener("click", async () => {
        T.setByokKey("");
        await T.syncLiveNowPlaying();
        S.invalidateShowtimes();
        closeGenericModal();
        showToast(proxyOn ? "Kembali ke Netlify Proxy TMDB." : "Kembali ke mode 18 Film Demo Fallback.");
        render();
      });
    }

    document.getElementById("tmdb-byok-form").addEventListener("submit", async (e) => {
      e.preventDefault();
      const input = document.getElementById("tmdb-key-input");
      const errEl = document.getElementById("tmdb-test-err");
      const btn = document.getElementById("tmdb-save-btn");
      errEl.style.display = "none";
      btn.disabled = true;
      btn.textContent = "Menghubungkan...";

      const res = await T.testByokKey(input.value);
      btn.disabled = false;
      btn.textContent = "Uji & Hubungkan";
      if (!res.ok) {
        errEl.textContent = res.error;
        errEl.style.display = "block";
        return;
      }
      S.invalidateShowtimes();
      closeGenericModal();
      showToast(`TMDB terhubung! Menarik film sedang tayang Indonesia (${res.count} judul).`);
      render();
    });
  }

  // ---- YouTube Trailer Modal ----
  function openTrailerModal(title, youtubeKey) {
    openGenericModal(`
      <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:14px;">
        <div>
          <div class="meta">Trailer Resmi</div>
          <h3 class="serif" style="font-size:22px;">${esc(title)}</h3>
        </div>
        <button type="button" class="btn btn-ghost btn-sm" id="trailer-close-btn">✕</button>
      </div>
      <div class="video-wrap">
        <iframe src="https://www.youtube.com/embed/${encodeURIComponent(youtubeKey)}?autoplay=1&rel=0"
          title="Trailer ${esc(title)}"
          allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
          allowfullscreen></iframe>
      </div>
    `, 760);
    document.getElementById("trailer-close-btn").addEventListener("click", closeGenericModal);
  }

  // ---- Demo Ribbon & Navbar ----
  function renderChrome(route) {
    const state = S.loadState();
    const user = S.getCurrentUser(state);
    const cities = S.getCities();
    const tmdbMode = T.getMode();
    const tmdbLabel =
      tmdbMode === "proxy" ? "● TMDB Live (Proxy)" :
      tmdbMode === "byok" ? "● TMDB Live (Lokal)" :
      "○ TMDB Dummy (Hubungkan)";

    const ribbon = document.getElementById("demo-ribbon");
    ribbon.innerHTML = `
      <div class="container demo-ribbon-inner">
        <div style="display:flex;flex-wrap:wrap;align-items:center;gap:8px;">
          <div class="demo-badge">
            <span class="demo-dot"></span>
            <span>DEMO • LOCALSTORAGE</span>
          </div>
          <button type="button" class="demo-chip ${T.isLive() ? "tmdb-live" : ""}" id="btn-tmdb-settings" title="Pengaturan TMDB Public API">${tmdbLabel}</button>
        </div>
        <div class="demo-controls">
          <span style="opacity:.7;font-size:11px;">Akun:</span>
          <button class="demo-chip ${user?.id === "u-member" ? "active" : ""}" data-switch-user="u-member">Member</button>
          <button class="demo-chip ${user?.id === "u-reviewer" ? "active" : ""}" data-switch-user="u-reviewer">Reviewer</button>
          <button class="demo-chip ${user?.id === "u-admin" ? "active" : ""}" data-switch-user="u-admin">Admin</button>
          <button class="demo-chip ${!user ? "active" : ""}" data-switch-user="">Guest</button>
          <button class="demo-chip danger" id="btn-reset-demo" title="Kembalikan data awal demo">Reset</button>
        </div>
      </div>
    `;
    document.getElementById("btn-tmdb-settings").addEventListener("click", openTmdbModal);
    ribbon.querySelectorAll("[data-switch-user]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const id = btn.getAttribute("data-switch-user");
        S.switchUser(id || null);
        const u = S.getCurrentUser();
        showToast(u ? `Masuk sebagai ${u.name} (${u.role})` : "Beralih ke mode Tamu (Guest)");
        render();
      });
    });
    document.getElementById("btn-reset-demo").addEventListener("click", () => {
      if (confirm("Kembalikan semua data (artikel, ulasan, komentar, tiket) ke kondisi awal demo?")) {
        S.resetDemo();
        showToast("Data demo berhasil dikembalikan ke awal.");
        navigate("/");
      }
    });

    // Navbar
    const isEd = route.path.startsWith("/editorial");
    const isMov = route.path.startsWith("/movies");
    const isTix = route.path.startsWith("/tickets");
    const canStudio = user && (user.role === "REVIEWER" || user.role === "ADMIN");

    const nav = document.getElementById("navbar");
    nav.innerHTML = `
      <div class="container navbar-inner">
        <a href="/" data-link class="wordmark">nontonweh<span class="wordmark-dot">.</span></a>

        <nav class="nav-links" aria-label="Utama">
          <a href="/editorial" data-link class="nav-link ${isEd ? "active" : ""}">Editorial</a>
          <a href="/movies" data-link class="nav-link ${isMov ? "active" : ""}">Film</a>
          <a href="/tickets" data-link class="nav-link ${isTix ? "active" : ""}">Tiket</a>
        </nav>

        <div class="nav-right">
          <button type="button" class="icon-btn" id="open-search-btn" title="Cari film & artikel (Cmd+K)">
            <span>⌕</span>
            <span class="mono" style="font-size:11px;opacity:.65;">⌘K</span>
          </button>

          <label aria-label="Pilih kota">
            <select id="nav-city-select" class="city-select">
              ${cities.map((c) => `<option value="${esc(c)}" ${c === state.selectedCity ? "selected" : ""}>${esc(c)}</option>`).join("")}
            </select>
          </label>

          ${user ? `
            <div class="user-dropdown-wrap">
              <button type="button" class="avatar-btn" id="user-menu-btn" aria-label="Menu akun">${esc(user.name.charAt(0).toUpperCase())}</button>
              <div class="user-dropdown hidden" id="user-dropdown">
                <div class="user-dropdown-header">
                  <div style="font-weight:600;">${esc(user.name)}</div>
                  <div class="text-secondary" style="font-size:12.5px;overflow:hidden;text-overflow:ellipsis;">${esc(user.email)}</div>
                  <div class="meta" style="margin-top:4px;">${esc(user.role)}</div>
                </div>
                <a href="/u/${esc(user.username)}" data-link class="user-dropdown-item">Profil & Diary</a>
                <a href="/tickets/my-tickets" data-link class="user-dropdown-item">Tiket Saya</a>
                ${canStudio ? `<a href="/studio/articles" data-link class="user-dropdown-item" style="color:var(--accent-primary);font-weight:600;">Studio Reviewer</a>` : ""}
                <button type="button" class="user-dropdown-item" id="nav-logout-btn" style="border-top:1px solid var(--border-hairline);margin-top:6px;padding-top:10px;color:var(--text-secondary);">Keluar</button>
              </div>
            </div>
          ` : `
            <a href="/auth/login" data-link class="btn btn-dark btn-sm">Masuk</a>
          `}
        </div>
      </div>
      <div class="nav-mobile-bar">
        <a href="/editorial" data-link class="nav-link ${isEd ? "active" : ""}">Editorial</a>
        <a href="/movies" data-link class="nav-link ${isMov ? "active" : ""}">Film</a>
        <a href="/tickets" data-link class="nav-link ${isTix ? "active" : ""}">Tiket</a>
        ${canStudio ? `<a href="/studio/articles" data-link class="nav-link ${route.path.startsWith("/studio") ? "active" : ""}">Studio</a>` : ""}
      </div>
    `;

    document.getElementById("open-search-btn").addEventListener("click", openSearchModal);
    document.getElementById("nav-city-select").addEventListener("change", (e) => {
      S.setSelectedCity(e.target.value);
      showToast(`Kota diubah ke ${e.target.value}`);
      render();
    });

    const menuBtn = document.getElementById("user-menu-btn");
    const menuDrop = document.getElementById("user-dropdown");
    if (menuBtn && menuDrop) {
      menuBtn.addEventListener("click", (e) => {
        e.stopPropagation();
        menuDrop.classList.toggle("hidden");
      });
      document.addEventListener("click", () => menuDrop.classList.add("hidden"), { once: true });
    }
    const logoutBtn = document.getElementById("nav-logout-btn");
    if (logoutBtn) {
      logoutBtn.addEventListener("click", () => {
        S.switchUser(null);
        showToast("Berhasil keluar.");
        render();
      });
    }
  }

  // ---- Search Modal (Cmd+K — Live TMDB + Local Editorial) ----
  let searchDebounce = null;
  let searchToken = 0;

  function openSearchModal() {
    const modal = document.getElementById("search-modal");
    const input = document.getElementById("global-search-input");
    modal.classList.remove("hidden");
    input.value = "";
    renderSearchResults("");
    setTimeout(() => input.focus(), 30);
  }

  function closeSearchModal() {
    document.getElementById("search-modal").classList.add("hidden");
  }

  function renderSearchResults(q) {
    const box = document.getElementById("global-search-results");
    const query = q.trim();
    const state = S.loadState();
    const myTok = ++searchToken;

    const matchedArticles = state.articles.filter((a) =>
      a.status === "PUBLISHED" && (
        !query ||
        a.title.toLowerCase().includes(query.toLowerCase()) ||
        a.excerpt.toLowerCase().includes(query.toLowerCase())
      )
    ).slice(0, 4);

    function draw(movies, isSearchingLive = false) {
      if (myTok !== searchToken) return;
      if (!movies.length && !matchedArticles.length && !isSearchingLive) {
        box.innerHTML = `<p class="text-secondary" style="padding:20px 0;text-align:center;">Tidak ditemukan hasil untuk "<strong>${esc(query)}</strong>".</p>`;
        return;
      }

      box.innerHTML = `
        <div class="meta" style="margin-bottom:8px;display:flex;justify-content:space-between;">
          <span>Film ${T.isLive() && query ? "(TMDB Live)" : ""}</span>
          ${isSearchingLive ? `<span class="mono">Mencari di TMDB...</span>` : ""}
        </div>
        ${movies.length ? `
          <div style="display:grid;gap:6px;margin-bottom:18px;">
            ${movies.slice(0, 6).map((m) => `
              <a href="/movies/${m.tmdbId}" data-link class="search-item" style="display:flex;align-items:center;gap:12px;padding:8px;border-radius:6px;">
                <img src="${m.posterUrl}" alt="" style="width:36px;height:54px;border-radius:4px;object-fit:cover;flex-shrink:0;" />
                <div style="min-width:0;">
                  <div style="font-weight:600;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">${esc(m.title)}</div>
                  <div class="text-secondary" style="font-size:12.5px;">${esc((m.releaseDate || "").slice(0, 4) || "—")} • ★ ${Number(m.tmdbRating || 0).toFixed(1)}</div>
                </div>
              </a>
            `).join("")}
          </div>
        ` : (!isSearchingLive ? `<p class="text-secondary" style="font-size:13px;margin-bottom:16px;">Tidak ada film ditemukan.</p>` : "")}
        ${matchedArticles.length ? `
          <div class="meta" style="margin-bottom:8px;">Editorial (${matchedArticles.length})</div>
          <div style="display:grid;gap:6px;">
            ${matchedArticles.map((a) => `
              <a href="/editorial/${esc(a.slug)}" data-link class="search-item" style="display:block;padding:8px 10px;border-radius:6px;">
                <div class="meta" style="font-size:10.5px;">${esc(CATEGORY_LABEL[a.category] || a.category)} ${a.editorialScore ? `• <span class="text-accent">${a.editorialScore.toFixed(1)}/10</span>` : ""}</div>
                <div class="serif" style="font-size:17px;font-weight:500;">${esc(a.title)}</div>
              </a>
            `).join("")}
          </div>
        ` : ""}
      `;
      box.querySelectorAll(".search-item").forEach((el) => {
        el.addEventListener("mouseenter", () => (el.style.background = "var(--bg-subtle)"));
        el.addEventListener("mouseleave", () => (el.style.background = "transparent"));
        el.addEventListener("click", () => closeSearchModal());
      });
    }

    if (!query) {
      const liveIds = T.getLiveNowPlayingIds();
      const quickMovies = liveIds
        ? liveIds.slice(0, 6).map((id) => S.getMovie(id)).filter(Boolean)
        : D.MOVIES.slice(0, 6);
      draw(quickMovies, false);
      return;
    }

    if (T.isLive()) {
      const cachedMatches = T.getAllCachedMovies().filter((m) => m.title.toLowerCase().includes(query.toLowerCase())).slice(0, 4);
      draw(cachedMatches, true);
      clearTimeout(searchDebounce);
      searchDebounce = setTimeout(async () => {
        const res = await T.searchMovies(query, 1, 0);
        draw(res.results, false);
      }, 300);
    } else {
      const ql = query.toLowerCase();
      const localMatches = D.MOVIES.filter((m) =>
        m.title.toLowerCase().includes(ql) ||
        (m.director || "").toLowerCase().includes(ql) ||
        m.genres.some((g) => g.name.toLowerCase().includes(ql))
      );
      draw(localMatches, false);
    }
  }

  document.getElementById("global-search-input").addEventListener("input", (e) => renderSearchResults(e.target.value));
  document.getElementById("close-search-modal").addEventListener("click", closeSearchModal);
  document.getElementById("search-modal").addEventListener("click", (e) => {
    if (e.target.id === "search-modal") closeSearchModal();
  });
  document.addEventListener("keydown", (e) => {
    if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
      e.preventDefault();
      openSearchModal();
    } else if (e.key === "Escape") {
      closeSearchModal();
      closeGenericModal();
    }
  });

  // ---- Shared: Review Composer Modal ----
  function openReviewModal(tmdbId, existingReview = null) {
    const user = S.getCurrentUser();
    if (!user) {
      showToast("Masuk terlebih dahulu untuk menulis ulasan.");
      navigate(`/auth/login`);
      return;
    }
    const movie = S.getMovie(tmdbId, existingReview?.movieSnapshot);
    if (!movie) return;

    let currentRating = existingReview ? existingReview.rating : 4.0;

    function renderPickerStars(val) {
      let out = "";
      for (let i = 1; i <= 5; i++) {
        const fillType = val >= i ? "full" : val >= i - 0.5 ? "half" : "empty";
        const icon = fillType === "full"
          ? `<svg width="28" height="28" viewBox="0 0 24 24" fill="var(--rating-star)"><path d="M12 2l3.09 6.26L22 9.27l-5 4.87L18.18 22 12 18.56 5.82 22 7 14.14l-5-4.87 6.91-1.01L12 2z"/></svg>`
          : fillType === "half"
          ? `<svg width="28" height="28" viewBox="0 0 24 24"><defs><linearGradient id="pk-${i}"><stop offset="50%" stop-color="var(--rating-star)"/><stop offset="50%" stop-color="#D8D4CC"/></linearGradient></defs><path fill="url(#pk-${i})" d="M12 2l3.09 6.26L22 9.27l-5 4.87L18.18 22 12 18.56 5.82 22 7 14.14l-5-4.87 6.91-1.01L12 2z"/></svg>`
          : `<svg width="28" height="28" viewBox="0 0 24 24" fill="#D8D4CC"><path d="M12 2l3.09 6.26L22 9.27l-5 4.87L18.18 22 12 18.56 5.82 22 7 14.14l-5-4.87 6.91-1.01L12 2z"/></svg>`;
        out += `
          <span class="star-cell">
            <button type="button" class="star-half-btn left" data-rate="${i - 0.5}" title="${i - 0.5} bintang"></button>
            <button type="button" class="star-half-btn right" data-rate="${i}" title="${i} bintang"></button>
            ${icon}
          </span>
        `;
      }
      return out;
    }

    openGenericModal(`
      <div style="display:flex;justify-content:space-between;align-items:flex-start;gap:12px;margin-bottom:18px;">
        <div>
          <div class="meta">${existingReview ? "Sunting Catatan" : "Log & Ulas Film"}</div>
          <h2 style="font-size:26px;margin-top:4px;">${esc(movie.title)}</h2>
        </div>
        <button type="button" class="btn btn-ghost btn-sm" id="rev-modal-close">✕</button>
      </div>
      <form id="review-composer-form" style="display:grid;gap:16px;">
        <div>
          <label class="label">Rating (klik sisi kiri/kanan bintang untuk setengah bintang)</label>
          <div style="display:flex;align-items:center;gap:12px;">
            <div class="star-picker" id="rev-star-picker">${renderPickerStars(currentRating)}</div>
            <span class="mono" id="rev-rating-label" style="font-size:18px;font-weight:700;color:var(--rating-star);">${currentRating.toFixed(1)} ★</span>
          </div>
        </div>
        <div style="display:grid;grid-template-columns:1fr auto;gap:12px;align-items:end;">
          <div>
            <label class="label" for="rev-watched-date">Tanggal Menonton</label>
            <input id="rev-watched-date" type="date" class="field" value="${esc(existingReview ? existingReview.watchedDate : D.dateKeyOffset(0))}" required />
          </div>
          <label style="display:flex;align-items:center;gap:8px;padding-bottom:10px;cursor:pointer;font-size:14px;">
            <input type="checkbox" id="rev-rewatch" ${existingReview?.isRewatch ? "checked" : ""} />
            <span>Tonton Ulang</span>
          </label>
        </div>
        <div>
          <label class="label" for="rev-body">Ulasan Singkat (opsional)</label>
          <textarea id="rev-body" rows="4" class="field" placeholder="Apa yang paling membekas setelah lampu studio menyala?">${esc(existingReview ? existingReview.body : "")}</textarea>
        </div>
        <label style="display:flex;align-items:center;gap:8px;cursor:pointer;font-size:14px;">
          <input type="checkbox" id="rev-spoiler" ${existingReview?.containsSpoilers ? "checked" : ""} />
          <span>Mengandung spoiler (akan diburamkan untuk pembaca lain)</span>
        </label>
        <div style="display:flex;justify-content:flex-end;gap:10px;padding-top:6px;">
          <button type="button" class="btn btn-outline" id="rev-cancel-btn">Batal</button>
          <button type="submit" class="btn btn-primary">${existingReview ? "Simpan Perubahan" : "Simpan Catatan"}</button>
        </div>
      </form>
    `);

    const picker = document.getElementById("rev-star-picker");
    const label = document.getElementById("rev-rating-label");
    function bindPicker() {
      picker.querySelectorAll("[data-rate]").forEach((b) => {
        b.addEventListener("click", () => {
          currentRating = Number(b.getAttribute("data-rate"));
          picker.innerHTML = renderPickerStars(currentRating);
          label.textContent = `${currentRating.toFixed(1)} ★`;
          bindPicker();
        });
      });
    }
    bindPicker();

    document.getElementById("rev-modal-close").addEventListener("click", closeGenericModal);
    document.getElementById("rev-cancel-btn").addEventListener("click", closeGenericModal);
    document.getElementById("review-composer-form").addEventListener("submit", (e) => {
      e.preventDefault();
      const res = S.saveReview({
        reviewId: existingReview?.id || null,
        tmdbId,
        rating: currentRating,
        body: document.getElementById("rev-body").value,
        watchedDate: document.getElementById("rev-watched-date").value,
        isRewatch: document.getElementById("rev-rewatch").checked,
        containsSpoilers: document.getElementById("rev-spoiler").checked,
      });
      if (!res.ok) return showToast(res.error);
      closeGenericModal();
      showToast(existingReview ? "Ulasan diperbarui." : "Catatan & ulasan tersimpan di diary!");
      render();
    });
  }

  // ---- Shared: E-Ticket Modal ----
  function openETicketModal(booking) {
    const movie = S.getMovie(booking.movieTmdbId, booking.movieSnapshot);
    const cinema = S.getCinema(booking.cinemaId);
    const studio = S.getStudio(booking.studioId);
    const qrSvg = QR.toSvg(booking.qrPayload || `NONTONWEH|${booking.bookingCode}`, 176);

    openGenericModal(`
      <div id="ticket-print-area">
        <div class="eticket">
          <div class="eticket-top">
            <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:14px;">
              <span class="wordmark" style="color:#FAF9F6;font-size:18px;">nontonweh<span class="wordmark-dot">.</span></span>
              <span class="mono" style="font-size:11px;padding:3px 8px;border:1px solid #353945;border-radius:999px;color:#34D399;">E-TICKET AKTIF</span>
            </div>
            <div style="display:flex;gap:14px;align-items:center;">
              <img src="${movie?.posterUrl || ""}" alt="" style="width:58px;height:86px;border-radius:5px;object-fit:cover;border:1px solid #2A2D35;flex-shrink:0;" />
              <div>
                <h3 class="serif" style="font-size:21px;line-height:1.15;color:#FAF9F6;">${esc(movie?.title || "Film")}</h3>
                <div style="font-size:13px;color:#B8BAC2;margin-top:6px;">${esc(cinema?.name || "")}</div>
                <div class="mono" style="font-size:12px;color:#E5E2DC;margin-top:4px;">${esc(studio?.name || "")} • ${esc(CLASS_LABEL[studio?.studioClass] || "")}</div>
              </div>
            </div>
            <div style="display:grid;grid-template-columns:repeat(3,1fr);gap:10px;margin-top:18px;padding-top:14px;border-top:1px solid #262932;">
              <div>
                <div style="font-size:10px;text-transform:uppercase;color:#8E929E;">Tanggal</div>
                <div class="mono" style="font-size:12.5px;margin-top:2px;">${esc(formatDateID(booking.dateKey, true))}</div>
              </div>
              <div>
                <div style="font-size:10px;text-transform:uppercase;color:#8E929E;">Jam</div>
                <div class="mono" style="font-size:13px;font-weight:700;margin-top:2px;">${esc(booking.timeStr)} WIB</div>
              </div>
              <div>
                <div style="font-size:10px;text-transform:uppercase;color:#8E929E;">Kursi (${booking.seatCount})</div>
                <div class="mono" style="font-size:13px;font-weight:700;color:#F59E8E;margin-top:2px;">${esc(booking.seats.join(", "))}</div>
              </div>
            </div>
          </div>

          <div class="eticket-perforation">
            <span class="eticket-notch left"></span>
            <span class="eticket-notch right"></span>
          </div>

          <div class="eticket-bottom">
            <div style="display:inline-block;padding:10px;background:#fff;border:1px solid var(--border-hairline);border-radius:8px;">
              ${qrSvg}
            </div>
            <div class="mono" style="font-size:19px;font-weight:700;letter-spacing:0.1em;margin-top:10px;">${esc(booking.bookingCode)}</div>
            <div class="text-secondary" style="font-size:12px;margin-top:4px;">Tunjukkan QR ini di gerbang studio • ${esc(booking.paymentMethod || "QRIS")} • ${formatRupiah(booking.totalAmountIdr)}</div>
          </div>
        </div>
      </div>
      <div class="no-print" style="display:flex;justify-content:center;gap:10px;margin-top:16px;">
        <button type="button" class="btn btn-primary" id="btn-print-ticket">Cetak / Simpan PDF</button>
        <button type="button" class="btn btn-outline" id="btn-close-ticket">Tutup</button>
      </div>
    `, 410);

    document.getElementById("btn-print-ticket").addEventListener("click", () => window.print());
    document.getElementById("btn-close-ticket").addEventListener("click", closeGenericModal);
  }

  // ---- Shared: Multi-Brand Showtime Matrix Renderer ----
  function renderShowtimeMatrix(container, opts) {
    const state = S.loadState();
    const allShowtimes = S.getShowtimes();
    const cities = S.getCities();
    const fixedTmdbId = opts.fixedTmdbId || null;

    let city = opts.city || state.selectedCity;
    let dateKey = opts.dateKey || D.dateKeyOffset(0);
    let brandFilter = opts.brand || "ALL";
    let classFilter = opts.studioClass || "ALL";

    const dates = Array.from({ length: 7 }, (_, i) => D.dateKeyOffset(i));

    function paint() {
      const cityCinemaIds = new Set(D.CINEMAS.filter((c) => c.city === city).map((c) => c.id));
      const now = new Date();

      const filtered = allShowtimes.filter((sh) => {
        if (!cityCinemaIds.has(sh.cinemaId)) return false;
        if (sh.dateKey !== dateKey) return false;
        if (fixedTmdbId && sh.tmdbId !== fixedTmdbId) return false;
        if (brandFilter !== "ALL" && sh.brandCode !== brandFilter) return false;
        if (classFilter !== "ALL") {
          const st = S.getStudio(sh.studioId);
          if (!st || st.studioClass !== classFilter) return false;
        }
        return true;
      });

      const byMovie = new Map();
      filtered.forEach((sh) => {
        if (!byMovie.has(sh.tmdbId)) byMovie.set(sh.tmdbId, new Map());
        const byCinema = byMovie.get(sh.tmdbId);
        if (!byCinema.has(sh.cinemaId)) byCinema.set(sh.cinemaId, new Map());
        const st = S.getStudio(sh.studioId);
        const byClass = byCinema.get(sh.cinemaId);
        if (!byClass.has(st.studioClass)) byClass.set(st.studioClass, []);
        byClass.get(st.studioClass).push(sh);
      });

      let matrixHtml = "";
      if (byMovie.size === 0) {
        matrixHtml = `
          <div class="empty-box" style="margin-top:24px;">
            <p>Belum ada jadwal di <strong>${esc(city)}</strong> untuk kombinasi filter ini.</p>
            <button type="button" class="btn btn-outline btn-sm" id="reset-showtime-filters" style="margin-top:12px;">Reset Filter</button>
          </div>
        `;
      } else {
        byMovie.forEach((byCinema, tmdbId) => {
          const movie = S.getMovie(tmdbId);
          if (!movie) return;
          let cinemasHtml = "";
          byCinema.forEach((byClass, cinemaId) => {
            const cinema = S.getCinema(cinemaId);
            let rowsHtml = "";
            byClass.forEach((shows, studioClass) => {
              shows.sort((a, b) => a.timeStr.localeCompare(b.timeStr));
              const price = shows[0].priceIdr;
              rowsHtml += `
                <div style="display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:10px;padding:12px 0;border-top:1px solid var(--border-hairline);">
                  <div style="min-width:170px;">
                    <span style="font-weight:600;font-size:13.5px;">${esc(CLASS_LABEL[studioClass] || studioClass)}</span>
                    <span class="mono text-secondary" style="font-size:12.5px;margin-left:8px;">${formatRupiah(price)}</span>
                  </div>
                  <div style="display:flex;flex-wrap:wrap;gap:8px;">
                    ${shows.map((sh) => {
                      const isPast = new Date(sh.startsAt).getTime() < now.getTime();
                      return `<button type="button" class="showtime-btn" data-showtime="${esc(sh.id)}" ${isPast ? "disabled title='Sudah lewat'" : ""}>${esc(sh.timeStr)}</button>`;
                    }).join("")}
                  </div>
                </div>
              `;
            });
            cinemasHtml += `
              <div class="card" style="padding:16px 20px;">
                <div style="display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:8px;margin-bottom:10px;">
                  <div>
                    <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;">
                      ${brandBadge(cinema.brandCode)}
                      <strong style="font-size:15.5px;">${esc(cinema.name)}</strong>
                    </div>
                    <div class="text-secondary" style="font-size:12.5px;margin-top:4px;">${esc(cinema.address)}</div>
                  </div>
                </div>
                ${rowsHtml}
              </div>
            `;
          });

          matrixHtml += `
            <div style="margin-top:28px;">
              ${!fixedTmdbId ? `
                <div style="display:flex;gap:16px;align-items:center;margin-bottom:14px;">
                  <a href="/movies/${movie.tmdbId}" data-link style="width:54px;flex-shrink:0;">
                    <div class="poster-frame"><img src="${movie.posterUrl}" alt="${esc(movie.title)}" /></div>
                  </a>
                  <div>
                    <a href="/movies/${movie.tmdbId}" data-link><h3 class="serif" style="font-size:23px;">${esc(movie.title)}</h3></a>
                    <div class="text-secondary" style="font-size:13px;">${movie.runtimeMins ? `${movie.runtimeMins} mnt • ` : ""}${esc(movie.ageRating || "13+")} • ${(movie.genres || []).map((g) => g.name).join(", ") || "Tayang di Bioskop"}</div>
                  </div>
                </div>
              ` : ""}
              <div style="display:grid;gap:12px;">${cinemasHtml}</div>
            </div>
          `;
        });
      }

      container.innerHTML = `
        <div class="${fixedTmdbId ? "" : "sticky-filter"}">
          <div class="${fixedTmdbId ? "" : "container"}" style="display:grid;gap:12px;">
            <div style="display:flex;flex-wrap:wrap;gap:10px;align-items:center;justify-content:space-between;">
              <div class="date-strip">
                ${dates.map((dk) => {
                  const { dayName, dayNum } = formatDayChip(dk);
                  return `<button type="button" class="date-chip ${dk === dateKey ? "active" : ""}" data-dk="${dk}">
                    <div style="font-size:11px;opacity:.8;">${esc(dayName)}</div>
                    <div class="mono" style="font-size:12.5px;font-weight:600;">${esc(dayNum)}</div>
                  </button>`;
                }).join("")}
              </div>
              <select class="city-select" id="mx-city-select" aria-label="Filter kota">
                ${cities.map((c) => `<option value="${esc(c)}" ${c === city ? "selected" : ""}>${esc(c)}</option>`).join("")}
              </select>
            </div>
            <div style="display:flex;flex-wrap:wrap;gap:8px;align-items:center;">
              <button type="button" class="pill ${brandFilter === "ALL" ? "active" : ""}" data-brand="ALL">Semua Brand</button>
              ${D.BRANDS.map((b) => `
                <button type="button" class="pill ${brandFilter === b.code ? "active" : ""}" data-brand="${b.code}">
                  <span class="brand-dot" style="background:${b.accentHex}"></span>${esc(b.name)}
                </button>
              `).join("")}
              <span style="width:1px;height:20px;background:var(--border-hairline);margin-inline:4px;"></span>
              ${["ALL", "REGULAR", "IMAX", "PREMIERE", "VELVET", "VIP"].map((cls) => `
                <button type="button" class="pill ${classFilter === cls ? "active" : ""}" data-class="${cls}">${cls === "ALL" ? "Semua Kelas" : CLASS_LABEL[cls]}</button>
              `).join("")}
            </div>
          </div>
        </div>
        <div class="${fixedTmdbId ? "" : "container"}" style="padding-bottom:20px;">
          ${matrixHtml}
        </div>
      `;

      container.querySelectorAll("[data-dk]").forEach((b) => b.addEventListener("click", () => { dateKey = b.getAttribute("data-dk"); paint(); }));
      container.querySelectorAll("[data-brand]").forEach((b) => b.addEventListener("click", () => { brandFilter = b.getAttribute("data-brand"); paint(); }));
      container.querySelectorAll("[data-class]").forEach((b) => b.addEventListener("click", () => { classFilter = b.getAttribute("data-class"); paint(); }));
      const cSel = container.querySelector("#mx-city-select");
      if (cSel) cSel.addEventListener("change", (e) => { city = e.target.value; S.setSelectedCity(city); renderChrome(getRoute()); paint(); });
      const rst = container.querySelector("#reset-showtime-filters");
      if (rst) rst.addEventListener("click", () => { brandFilter = "ALL"; classFilter = "ALL"; paint(); });
      container.querySelectorAll("[data-showtime]").forEach((b) => {
        b.addEventListener("click", () => navigate(`/tickets/showtimes/${b.getAttribute("data-showtime")}`));
      });
    }

    paint();
  }

  // =========================================================================
  // PAGE 1: HOME (/)
  // =========================================================================
  function renderHome(root) {
    const state = S.loadState();
    const published = state.articles
      .filter((a) => a.status === "PUBLISHED")
      .sort((a, b) => new Date(b.publishedAt) - new Date(a.publishedAt));
    const [lead, ...rest] = published;
    const latestArticles = rest.slice(0, 3);

    const cityCinemaIds = new Set(D.CINEMAS.filter((c) => c.city === state.selectedCity).map((c) => c.id));
    const showtimes = S.getShowtimes();
    const brandsByMovie = new Map();
    showtimes.forEach((sh) => {
      if (!cityCinemaIds.has(sh.cinemaId)) return;
      if (!brandsByMovie.has(sh.tmdbId)) brandsByMovie.set(sh.tmdbId, new Set());
      brandsByMovie.get(sh.tmdbId).add(sh.brandCode);
    });
    const showingMovies = Array.from(brandsByMovie.keys())
      .map((id) => ({ movie: S.getMovie(id), brandCount: brandsByMovie.get(id).size }))
      .filter((x) => x.movie);

    const recentReviews = state.reviews.filter((r) => r.body).slice(0, 3);

    const leadMovie = lead?.tmdbId ? S.getMovie(lead.tmdbId, lead.movieSnapshot) : null;
    const leadAuthor = lead ? state.users.find((u) => u.id === lead.authorId) : null;

    root.innerHTML = `
      <div class="container">
        ${lead ? `
          <section class="section lead-grid">
            <a href="/editorial/${esc(lead.slug)}" data-link class="still-frame">
              <img src="${leadMovie ? leadMovie.backdropUrl : D.MOVIES[0].backdropUrl}" alt="${esc(lead.title)}" />
            </a>
            <div>
              <div class="meta">${esc(CATEGORY_LABEL[lead.category] || lead.category)} • Sorotan Editorial</div>
              <h1 style="font-size:clamp(32px,4.2vw,46px);margin-top:10px;">
                <a href="/editorial/${esc(lead.slug)}" data-link>${esc(lead.title)}</a>
              </h1>
              <p class="text-secondary" style="margin-top:14px;font-size:15.5px;">${esc(lead.excerpt)}</p>
              <div style="display:flex;flex-wrap:wrap;align-items:center;gap:12px;margin-top:16px;font-size:14px;">
                ${lead.editorialScore ? `<span class="mono text-accent" style="font-weight:700;">${lead.editorialScore.toFixed(1)} / 10</span>` : ""}
                ${lead.verdict ? `<span class="verdict-tag">${esc(VERDICT_LABEL[lead.verdict] || lead.verdict)}</span>` : ""}
                <span class="text-secondary">oleh ${esc(leadAuthor?.name || "Redaksi")}</span>
              </div>
              <div style="display:flex;flex-wrap:wrap;gap:10px;margin-top:22px;">
                <a href="/editorial/${esc(lead.slug)}" data-link class="btn btn-primary">Baca Ulasan</a>
                ${leadMovie ? `<a href="/movies/${leadMovie.tmdbId}" data-link class="btn btn-outline">Halaman Film & Tiket</a>` : ""}
              </div>
            </div>
          </section>
        ` : ""}

        <section class="section">
          <div style="display:flex;align-items:baseline;justify-content:space-between;gap:12px;margin-bottom:18px;">
            <div>
              <h2 style="font-size:26px;">Sedang tayang di ${esc(state.selectedCity)}</h2>
              ${T.isLive() ? `<div class="meta" style="margin-top:2px;color:#047857;">Sinkron TMDB Live • Region Indonesia</div>` : ""}
            </div>
            <a href="/tickets" data-link style="font-size:14px;font-weight:600;color:var(--accent-primary);">Bandingkan jadwal →</a>
          </div>
          <div class="h-strip">
            ${showingMovies.map(({ movie, brandCount }) => {
              const stats = S.getMovieStats(movie.tmdbId, state);
              return `
                <a href="/movies/${movie.tmdbId}" data-link class="poster-card" style="display:block;">
                  <div class="poster-frame">
                    <img src="${movie.posterUrl}" alt="${esc(movie.title)}" />
                    <span class="poster-tag">${brandCount} BRAND</span>
                  </div>
                  <div style="font-weight:600;font-size:14px;margin-top:8px;line-height:1.3;">${esc(movie.title)}</div>
                  <div style="display:flex;align-items:center;justify-content:space-between;margin-top:4px;font-size:12.5px;" class="text-secondary">
                    <span class="mono">${stats.avg ? `★ ${stats.avg.toFixed(1)}` : `TMDB ${Number(movie.tmdbRating || 0).toFixed(1)}`}</span>
                    <span>${esc(movie.ageRating || (movie.releaseDate || "").slice(0, 4))}</span>
                  </div>
                </a>
              `;
            }).join("")}
          </div>
        </section>

        <section class="section">
          <div style="display:flex;align-items:baseline;justify-content:space-between;gap:12px;margin-bottom:18px;">
            <h2 style="font-size:26px;">Editorial terbaru</h2>
            <a href="/editorial" data-link style="font-size:14px;font-weight:600;color:var(--accent-primary);">Semua artikel →</a>
          </div>
          <div class="grid-3">
            ${latestArticles.map((a) => renderArticleCardHtml(a, state)).join("")}
          </div>
        </section>

        <section class="section">
          <div style="display:flex;align-items:baseline;justify-content:space-between;gap:12px;margin-bottom:18px;">
            <h2 style="font-size:26px;">Ulasan komunitas terbaru</h2>
            <a href="/movies" data-link style="font-size:14px;font-weight:600;color:var(--accent-primary);">Jelajah katalog →</a>
          </div>
          <div class="grid-3">
            ${recentReviews.map((r) => {
              const m = S.getMovie(r.tmdbId, r.movieSnapshot);
              const u = state.users.find((x) => x.id === r.userId);
              return `
                <div class="card" style="padding:18px;display:flex;gap:14px;align-items:flex-start;">
                  <a href="/movies/${r.tmdbId}" data-link style="width:54px;flex-shrink:0;">
                    <div class="poster-frame"><img src="${m?.posterUrl || ""}" alt="" /></div>
                  </a>
                  <div style="min-width:0;flex:1;">
                    <a href="/movies/${r.tmdbId}" data-link style="font-weight:600;font-size:14.5px;">${esc(m?.title || `Film #${r.tmdbId}`)}</a>
                    <div style="display:flex;align-items:center;gap:8px;margin-top:4px;">
                      ${renderStars(r.rating, 13)}
                      <span class="mono" style="font-size:12px;color:var(--text-secondary);">${r.rating.toFixed(1)}</span>
                    </div>
                    <p style="font-size:13.5px;margin-top:8px;color:var(--text-primary);">${r.containsSpoilers ? `<em class="text-secondary">[Mengandung spoiler — buka di halaman film]</em>` : `"${esc(r.body)}"`}</p>
                    <div style="font-size:12px;margin-top:8px;" class="text-secondary">
                      <a href="/u/${esc(u?.username || "")}" data-link style="font-weight:600;">${esc(u?.name || "Pengguna")}</a> • ${formatDateID(r.watchedDate, true)}
                    </div>
                  </div>
                </div>
              `;
            }).join("")}
          </div>
        </section>
      </div>
    `;
  }

  function renderArticleCardHtml(a, state) {
    const author = state.users.find((u) => u.id === a.authorId);
    const m = a.tmdbId ? S.getMovie(a.tmdbId, a.movieSnapshot) : null;
    return `
      <article class="article-card">
        <a href="/editorial/${esc(a.slug)}" data-link class="still-frame">
          <img src="${m ? m.backdropUrl : D.MOVIES[0].backdropUrl}" alt="${esc(a.title)}" />
        </a>
        <div style="display:flex;align-items:center;gap:8px;margin-top:4px;">
          <span class="meta">${esc(CATEGORY_LABEL[a.category] || a.category)}</span>
          ${a.editorialScore ? `<span class="mono text-accent" style="font-size:12px;font-weight:700;">${a.editorialScore.toFixed(1)}/10</span>` : ""}
        </div>
        <a href="/editorial/${esc(a.slug)}" data-link>
          <h3 class="serif" style="font-size:21px;line-height:1.25;font-weight:500;">${esc(a.title)}</h3>
        </a>
        <p class="text-secondary" style="font-size:14px;">${esc(a.excerpt)}</p>
        <div class="text-secondary" style="font-size:12.5px;margin-top:auto;padding-top:6px;">
          ${esc(author?.name || "Redaksi")} • ${a.readingTimeMins} mnt baca • ${formatDateID(a.publishedAt, true)}
        </div>
      </article>
    `;
  }

  // =========================================================================
  // PAGE 2: EDITORIAL LIST (/editorial)
  // =========================================================================
  function renderEditorialList(root, route) {
    const state = S.loadState();
    const user = S.getCurrentUser(state);
    const canWrite = user && (user.role === "REVIEWER" || user.role === "ADMIN");
    let cat = route.params.get("cat") || "ALL";
    let q = route.params.get("q") || "";

    function paint() {
      const list = state.articles
        .filter((a) => a.status === "PUBLISHED")
        .filter((a) => cat === "ALL" || a.category === cat)
        .filter((a) => !q.trim() || a.title.toLowerCase().includes(q.toLowerCase()) || a.excerpt.toLowerCase().includes(q.toLowerCase()))
        .sort((a, b) => new Date(b.publishedAt) - new Date(a.publishedAt));

      root.innerHTML = `
        <div class="container">
          <div class="section" style="display:flex;flex-wrap:wrap;justify-content:space-between;align-items:flex-end;gap:16px;padding-bottom:20px;border-bottom:1px solid var(--border-hairline);">
            <div>
              <div class="meta">Redaksi Nontonweh</div>
              <h1 style="font-size:40px;margin-top:6px;">Editorial & Ulasan Film</h1>
            </div>
            ${canWrite ? `<a href="/studio/articles/new" data-link class="btn btn-primary">+ Tulis Artikel Baru</a>` : ""}
          </div>

          <div style="display:flex;flex-wrap:wrap;justify-content:space-between;align-items:center;gap:12px;margin-top:20px;">
            <div style="display:flex;gap:8px;flex-wrap:wrap;">
              ${[["ALL", "Semua"], ["REVIEW", "Ulasan"], ["FEATURE", "Fitur"], ["LISTICLE", "Daftar"]].map(([k, l]) => `
                <button type="button" class="pill ${cat === k ? "active" : ""}" data-ed-cat="${k}">${l}</button>
              `).join("")}
            </div>
            <input type="search" id="ed-search" class="field" placeholder="Cari artikel..." value="${esc(q)}" style="max-width:280px;" />
          </div>

          <div style="margin-top:28px;">
            ${list.length ? `<div class="grid-3">${list.map((a) => renderArticleCardHtml(a, state)).join("")}</div>` : `<div class="empty-box">Belum ada artikel yang cocok dengan pencarianmu.</div>`}
          </div>
        </div>
      `;

      root.querySelectorAll("[data-ed-cat]").forEach((b) => b.addEventListener("click", () => { cat = b.getAttribute("data-ed-cat"); paint(); }));
      const sIn = document.getElementById("ed-search");
      sIn.addEventListener("input", (e) => { q = e.target.value; paint(); });
    }
    paint();
  }

  // =========================================================================
  // PAGE 3: EDITORIAL DETAIL (/editorial/:slug)
  // =========================================================================
  function renderEditorialDetail(root, slug) {
    const state = S.loadState();
    const user = S.getCurrentUser(state);
    const article = state.articles.find((a) => a.slug === slug);
    if (!article) {
      root.innerHTML = `<div class="container section"><div class="empty-box"><h2>Artikel tidak ditemukan</h2><a href="/editorial" data-link class="btn btn-outline" style="margin-top:16px;">Kembali ke Editorial</a></div></div>`;
      return;
    }

    const author = state.users.find((u) => u.id === article.authorId);
    const movie = article.tmdbId ? S.getMovie(article.tmdbId, article.movieSnapshot) : null;
    const movieStats = movie ? S.getMovieStats(movie.tmdbId, state) : null;

    const allComments = state.comments
      .filter((c) => c.articleId === article.id)
      .sort((a, b) => new Date(a.createdAt) - new Date(b.createdAt));
    const topComments = allComments.filter((c) => !c.parentId);
    const repliesByParent = new Map();
    allComments.filter((c) => c.parentId).forEach((r) => {
      if (!repliesByParent.has(r.parentId)) repliesByParent.set(r.parentId, []);
      repliesByParent.get(r.parentId).push(r);
    });

    function renderCommentItem(c, isReply = false) {
      const cUser = state.users.find((u) => u.id === c.userId);
      const upvoted = user && c.votes.includes(user.id);
      const canEdit = user && !c.isDeleted && c.userId === user.id;
      const canDel = user && !c.isDeleted && (c.userId === user.id || user.role === "ADMIN" || user.role === "REVIEWER");
      const contentHtml = c.containsSpoilers && !c.isDeleted
        ? `<div class="spoiler-wrap" data-spoiler-box>
             <p class="spoiler-blurred" style="margin-top:6px;">${esc(c.content)}</p>
             <div class="spoiler-overlay"><button type="button" class="btn btn-outline btn-sm" data-reveal-spoiler>Mengandung Spoiler — Buka</button></div>
           </div>`
        : `<p style="margin-top:6px;${c.isDeleted ? "font-style:italic;color:var(--text-secondary);" : ""}">${esc(c.content)}</p>`;

      return `
        <div style="${isReply ? "margin-left:28px;padding-left:16px;border-left:2px solid var(--border-hairline);margin-top:12px;" : "padding:16px 0;border-top:1px solid var(--border-hairline);"}">
          <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;">
            <div style="font-size:13.5px;">
              <a href="/u/${esc(cUser?.username || "")}" data-link style="font-weight:600;">${esc(cUser?.name || "Pengguna")}</a>
              ${cUser?.role === "REVIEWER" ? `<span class="meta" style="margin-left:6px;color:var(--accent-primary);">Reviewer</span>` : ""}
              <span class="text-secondary" style="font-size:12px;margin-left:8px;">${formatDateID(c.createdAt, true)}${c.edited ? " (disunting)" : ""}</span>
            </div>
          </div>
          <div id="cmt-body-${c.id}">${contentHtml}</div>
          ${!c.isDeleted ? `
            <div style="display:flex;align-items:center;gap:12px;margin-top:8px;font-size:12.5px;">
              <button type="button" class="btn btn-ghost btn-sm" data-vote-cmt="${c.id}" style="${upvoted ? "color:var(--accent-primary);font-weight:700;" : ""}">▲ ${c.votes.length}</button>
              ${!isReply ? `<button type="button" class="btn btn-ghost btn-sm" data-reply-cmt="${c.id}">Balas</button>` : ""}
              ${canEdit ? `<button type="button" class="btn btn-ghost btn-sm" data-edit-cmt="${c.id}">Edit</button>` : ""}
              ${canDel ? `<button type="button" class="btn btn-ghost btn-sm" data-del-cmt="${c.id}" style="color:var(--accent-primary);">Hapus</button>` : ""}
            </div>
            <div id="reply-slot-${c.id}"></div>
          ` : ""}
          ${(repliesByParent.get(c.id) || []).map((rep) => renderCommentItem(rep, true)).join("")}
        </div>
      `;
    }

    root.innerHTML = `
      <article class="container">
        <div class="reading-col section">
          <div style="display:flex;align-items:center;gap:10px;">
            <a href="/editorial" data-link class="meta" style="color:var(--accent-primary);">← Editorial</a>
            <span class="meta">• ${esc(CATEGORY_LABEL[article.category] || article.category)}</span>
            ${article.hasSpoilers ? `<span class="verdict-tag" style="background:#FDF0EE;color:var(--accent-primary);">Peringatan Spoiler</span>` : ""}
          </div>
          <h1 style="font-size:clamp(32px,4.5vw,46px);margin-top:12px;">${esc(article.title)}</h1>
          ${article.subtitle ? `<p class="text-secondary" style="font-size:18px;margin-top:12px;line-height:1.45;">${esc(article.subtitle)}</p>` : ""}
          <div class="text-secondary" style="font-size:13.5px;margin-top:16px;padding-bottom:18px;border-bottom:1px solid var(--border-hairline);">
            Oleh <strong style="color:var(--text-primary);">${esc(author?.name || "Redaksi")}</strong> • ${formatDateID(article.publishedAt)} • ${article.readingTimeMins} menit baca
          </div>

          <div class="still-frame" style="margin-top:24px;">
            <img src="${movie ? movie.backdropUrl : D.MOVIES[0].backdropUrl}" alt="${esc(article.title)}" />
          </div>

          ${article.editorialScore ? `
            <div class="verdict-box" style="margin-top:24px;">
              <div>
                <div class="meta">Skor Editorial Nontonweh</div>
                <div class="score-pill">${article.editorialScore.toFixed(1)} <span style="font-size:14px;color:var(--text-secondary);">/ 10</span></div>
              </div>
              ${article.verdict ? `<span class="verdict-tag">${esc(VERDICT_LABEL[article.verdict] || article.verdict)}</span>` : ""}
            </div>
          ` : ""}

          <div class="prose-editorial" style="margin-top:30px;">
            ${renderMarkdown(article.contentMd)}
          </div>

          ${movie ? `
            <div class="card" style="margin-top:36px;padding:18px;display:flex;flex-wrap:wrap;gap:16px;align-items:center;justify-content:space-between;">
              <div style="display:flex;gap:14px;align-items:center;">
                <a href="/movies/${movie.tmdbId}" data-link style="width:58px;flex-shrink:0;">
                  <div class="poster-frame"><img src="${movie.posterUrl}" alt="${esc(movie.title)}" /></div>
                </a>
                <div>
                  <div class="meta">Film Terkait</div>
                  <a href="/movies/${movie.tmdbId}" data-link><h3 class="serif" style="font-size:21px;">${esc(movie.title)}</h3></a>
                  <div class="text-secondary" style="font-size:13px;">${(movie.releaseDate || "").slice(0, 4)} ${movie.director ? `• ${esc(movie.director)}` : ""} • ${movieStats?.avg ? `Komunitas ★ ${movieStats.avg.toFixed(1)}` : `TMDB ${Number(movie.tmdbRating || 0).toFixed(1)}`}</div>
                </div>
              </div>
              <div style="display:flex;gap:8px;flex-wrap:wrap;">
                <a href="/movies/${movie.tmdbId}" data-link class="btn btn-outline btn-sm">Detail Film</a>
                <a href="/movies/${movie.tmdbId}?tab=tickets" data-link class="btn btn-primary btn-sm">Beli Tiket</a>
              </div>
            </div>
          ` : ""}

          <section style="margin-top:48px;padding-top:28px;border-top:1px solid var(--border-hairline);">
            <h2 style="font-size:26px;">Diskusi Pembaca (${allComments.filter((c) => !c.isDeleted).length})</h2>

            ${user ? `
              <form id="new-comment-form" style="margin-top:16px;display:grid;gap:10px;">
                <textarea id="new-comment-text" rows="3" class="field" placeholder="Tulis tanggapanmu sebagai ${esc(user.name)}..." required></textarea>
                <div style="display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:10px;">
                  <label style="display:flex;align-items:center;gap:6px;font-size:13.5px;cursor:pointer;">
                    <input type="checkbox" id="new-comment-spoiler" />
                    <span>Mengandung spoiler</span>
                  </label>
                  <button type="submit" class="btn btn-dark btn-sm">Kirim Komentar</button>
                </div>
              </form>
            ` : `
              <div class="empty-box" style="margin-top:16px;padding:20px;">
                <a href="/auth/login" data-link class="text-accent" style="font-weight:600;">Masuk</a> untuk ikut berdiskusi di kolom komentar.
              </div>
            `}

            <div style="margin-top:20px;">
              ${topComments.length ? topComments.map((c) => renderCommentItem(c)).join("") : `<p class="text-secondary" style="margin-top:12px;">Belum ada komentar. Jadilah yang pertama berdiskusi.</p>`}
            </div>
          </section>
        </div>
      </article>
    `;

    const cForm = document.getElementById("new-comment-form");
    if (cForm) {
      cForm.addEventListener("submit", (e) => {
        e.preventDefault();
        const res = S.addComment({
          articleId: article.id,
          content: document.getElementById("new-comment-text").value,
          containsSpoilers: document.getElementById("new-comment-spoiler").checked,
        });
        if (!res.ok) return showToast(res.error);
        showToast("Komentar ditambahkan.");
        render();
      });
    }

    root.querySelectorAll("[data-reveal-spoiler]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const box = btn.closest("[data-spoiler-box]");
        box.querySelector(".spoiler-blurred")?.classList.remove("spoiler-blurred");
        box.querySelector(".spoiler-overlay")?.remove();
      });
    });

    root.querySelectorAll("[data-vote-cmt]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const res = S.toggleCommentVote(btn.getAttribute("data-vote-cmt"));
        if (res.needAuth) return showToast("Masuk terlebih dahulu untuk memberi upvote.");
        render();
      });
    });

    root.querySelectorAll("[data-del-cmt]").forEach((btn) => {
      btn.addEventListener("click", () => {
        if (confirm("Hapus komentar ini?")) {
          S.deleteComment(btn.getAttribute("data-del-cmt"));
          showToast("Komentar dihapus.");
          render();
        }
      });
    });

    root.querySelectorAll("[data-edit-cmt]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const id = btn.getAttribute("data-edit-cmt");
        const c = allComments.find((x) => x.id === id);
        const bodyEl = document.getElementById(`cmt-body-${id}`);
        bodyEl.innerHTML = `
          <form class="inline-edit-form" style="margin-top:8px;display:grid;gap:8px;">
            <textarea rows="2" class="field">${esc(c.content)}</textarea>
            <div style="display:flex;gap:8px;">
              <button type="submit" class="btn btn-dark btn-sm">Simpan</button>
              <button type="button" class="btn btn-outline btn-sm cancel-edit">Batal</button>
            </div>
          </form>
        `;
        bodyEl.querySelector(".cancel-edit").addEventListener("click", () => render());
        bodyEl.querySelector(".inline-edit-form").addEventListener("submit", (e) => {
          e.preventDefault();
          const val = bodyEl.querySelector("textarea").value;
          const res = S.editComment(id, val);
          if (!res.ok) return showToast(res.error);
          showToast("Komentar diperbarui.");
          render();
        });
      });
    });

    root.querySelectorAll("[data-reply-cmt]").forEach((btn) => {
      btn.addEventListener("click", () => {
        if (!user) return showToast("Masuk terlebih dahulu untuk membalas.");
        const parentId = btn.getAttribute("data-reply-cmt");
        const slot = document.getElementById(`reply-slot-${parentId}`);
        slot.innerHTML = `
          <form class="reply-form" style="margin-top:10px;display:grid;gap:8px;">
            <textarea rows="2" class="field" placeholder="Tulis balasan..." required></textarea>
            <div style="display:flex;align-items:center;justify-content:space-between;">
              <label style="font-size:12.5px;display:flex;align-items:center;gap:6px;"><input type="checkbox" class="rep-sp" /> Spoiler</label>
              <div style="display:flex;gap:8px;">
                <button type="button" class="btn btn-outline btn-sm rep-cancel">Batal</button>
                <button type="submit" class="btn btn-dark btn-sm">Balas</button>
              </div>
            </div>
          </form>
        `;
        slot.querySelector(".rep-cancel").addEventListener("click", () => (slot.innerHTML = ""));
        slot.querySelector(".reply-form").addEventListener("submit", (e) => {
          e.preventDefault();
          const res = S.addComment({
            articleId: article.id,
            parentId,
            content: slot.querySelector("textarea").value,
            containsSpoilers: slot.querySelector(".rep-sp").checked,
          });
          if (!res.ok) return showToast(res.error);
          showToast("Balasan terkirim.");
          render();
        });
      });
    });
  }

  // =========================================================================
  // PAGE 4: REVIEWER STUDIO (/studio/articles, /new, /:id)
  // =========================================================================
  function renderStudio(root, route) {
    const state = S.loadState();
    const user = S.getCurrentUser(state);
    if (!user || (user.role !== "REVIEWER" && user.role !== "ADMIN")) {
      root.innerHTML = `
        <div class="container section">
          <div class="empty-box" style="max-width:520px;margin-inline:auto;">
            <div class="meta text-accent">Akses Terbatas</div>
            <h2 style="font-size:28px;margin-top:8px;">Khusus Reviewer & Admin</h2>
            <p style="margin-top:10px;">Studio Editorial hanya bisa diakses akun berstatus <strong>REVIEWER</strong> atau <strong>ADMIN</strong>.</p>
            <button type="button" class="btn btn-primary" id="quick-switch-reviewer" style="margin-top:18px;">Beralih ke Akun Reviewer (Raka)</button>
          </div>
        </div>
      `;
      document.getElementById("quick-switch-reviewer").addEventListener("click", () => {
        S.switchUser("u-reviewer");
        showToast("Berhasil beralih ke Reviewer (Raka Pradipta).");
        render();
      });
      return;
    }

    if (route.path === "/studio/articles") {
      const myArticles = user.role === "ADMIN"
        ? state.articles
        : state.articles.filter((a) => a.authorId === user.id);

      root.innerHTML = `
        <div class="container section">
          <div style="display:flex;flex-wrap:wrap;justify-content:space-between;align-items:center;gap:16px;padding-bottom:18px;border-bottom:1px solid var(--border-hairline);">
            <div>
              <div class="meta">Studio Editorial • ${esc(user.role)}</div>
              <h1 style="font-size:36px;margin-top:4px;">Kelola Artikel</h1>
            </div>
            <a href="/studio/articles/new" data-link class="btn btn-primary">+ Tulis Artikel</a>
          </div>

          <div style="display:grid;gap:12px;margin-top:24px;">
            ${myArticles.map((a) => `
              <div class="card" style="padding:16px 20px;display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:14px;">
                <div>
                  <div style="display:flex;align-items:center;gap:8px;">
                    <span class="verdict-tag" style="${a.status === "PUBLISHED" ? "background:#ECFDF5;color:#047857;" : ""}">${esc(a.status)}</span>
                    <span class="meta">${esc(CATEGORY_LABEL[a.category] || a.category)}</span>
                    ${a.editorialScore ? `<span class="mono text-accent" style="font-size:12px;font-weight:700;">${a.editorialScore.toFixed(1)}/10</span>` : ""}
                  </div>
                  <h3 class="serif" style="font-size:20px;margin-top:6px;">${esc(a.title)}</h3>
                  <div class="text-secondary" style="font-size:12.5px;margin-top:2px;">/${esc(a.slug)}</div>
                </div>
                <div style="display:flex;gap:8px;">
                  ${a.status === "PUBLISHED" ? `<a href="/editorial/${esc(a.slug)}" data-link class="btn btn-outline btn-sm">Lihat</a>` : ""}
                  <a href="/studio/articles/${esc(a.id)}" data-link class="btn btn-outline btn-sm">Sunting</a>
                  <button type="button" class="btn btn-outline btn-sm" data-del-article="${esc(a.id)}" style="color:var(--accent-primary);">Hapus</button>
                </div>
              </div>
            `).join("")}
          </div>
        </div>
      `;

      root.querySelectorAll("[data-del-article]").forEach((btn) => {
        btn.addEventListener("click", () => {
          if (confirm("Hapus artikel ini beserta komentarnya?")) {
            const res = S.deleteArticle(btn.getAttribute("data-del-article"));
            if (!res.ok) return showToast(res.error);
            showToast("Artikel dihapus.");
            render();
          }
        });
      });
      return;
    }

    // Create or Edit Editor
    const editId = route.path === "/studio/articles/new" ? null : route.path.split("/").pop();
    const existing = editId ? state.articles.find((a) => a.id === editId) : null;
    let previewMode = false;

    // Combine cached TMDB movies + fallback movies for dropdown
    const movieMap = new Map();
    D.MOVIES.forEach((m) => movieMap.set(m.tmdbId, m));
    T.getAllCachedMovies().forEach((m) => movieMap.set(m.tmdbId, m));
    const knownMovies = Array.from(movieMap.values());

    root.innerHTML = `
      <div class="container section">
        <div class="reading-col">
          <a href="/studio/articles" data-link class="meta text-accent">← Kembali ke Studio</a>
          <h1 style="font-size:34px;margin-top:8px;">${existing ? "Sunting Artikel" : "Tulis Artikel Editorial Baru"}</h1>

          <form id="studio-article-form" style="display:grid;gap:16px;margin-top:24px;">
            <div>
              <label class="label">Judul Artikel</label>
              <input id="st-title" class="field" required value="${esc(existing?.title || "")}" placeholder="Contoh: Dune: Part Two, Gurun yang Menolak Diam" />
            </div>
            <div>
              <label class="label">Sub-judul</label>
              <input id="st-subtitle" class="field" value="${esc(existing?.subtitle || "")}" placeholder="Ringkasan satu kalimat di bawah judul" />
            </div>
            <div>
              <label class="label">Kutipan Singkat (Excerpt)</label>
              <textarea id="st-excerpt" rows="2" class="field" required placeholder="Tampil di kartu halaman utama">${esc(existing?.excerpt || "")}</textarea>
            </div>

            ${T.isLive() ? `
              <div class="card" style="padding:14px;background:var(--bg-subtle);">
                <label class="label">Cari Film di TMDB Live (untuk ditautkan)</label>
                <div style="display:flex;gap:8px;">
                  <input id="st-tmdb-query" class="field" placeholder="Ketik judul film lalu klik Cari..." />
                  <button type="button" class="btn btn-dark btn-sm" id="st-tmdb-search-btn">Cari</button>
                </div>
                <div id="st-tmdb-results" style="display:flex;flex-wrap:wrap;gap:6px;margin-top:8px;"></div>
              </div>
            ` : ""}

            <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(180px,1fr));gap:12px;">
              <div>
                <label class="label">Kategori</label>
                <select id="st-category" class="field">
                  <option value="REVIEW" ${existing?.category === "REVIEW" ? "selected" : ""}>Ulasan (Review)</option>
                  <option value="FEATURE" ${existing?.category === "FEATURE" ? "selected" : ""}>Fitur (Feature)</option>
                  <option value="LISTICLE" ${existing?.category === "LISTICLE" ? "selected" : ""}>Daftar (Listicle)</option>
                </select>
              </div>
              <div>
                <label class="label">Tautkan Film</label>
                <select id="st-tmdb" class="field">
                  <option value="">— Tanpa tautan film —</option>
                  ${knownMovies.map((m) => `<option value="${m.tmdbId}" ${existing?.tmdbId === m.tmdbId ? "selected" : ""}>${esc(m.title)} (${(m.releaseDate || "").slice(0, 4)})</option>`).join("")}
                </select>
              </div>
              <div>
                <label class="label">Skor Editorial (1.0 - 10.0)</label>
                <input id="st-score" type="number" step="0.5" min="1" max="10" class="field" value="${existing?.editorialScore ?? "8.5"}" />
              </div>
              <div>
                <label class="label">Verdict</label>
                <select id="st-verdict" class="field">
                  <option value="MUST_WATCH" ${existing?.verdict === "MUST_WATCH" ? "selected" : ""}>Wajib Tonton</option>
                  <option value="WORTH_CINEMA" ${existing?.verdict === "WORTH_CINEMA" ? "selected" : ""}>Layak Bioskop</option>
                  <option value="WAIT_STREAMING" ${existing?.verdict === "WAIT_STREAMING" ? "selected" : ""}>Tunggu Streaming</option>
                  <option value="SKIP" ${existing?.verdict === "SKIP" ? "selected" : ""}>Lewati</option>
                </select>
              </div>
            </div>

            <div>
              <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:6px;">
                <label class="label" style="margin:0;">Isi Artikel (Markdown)</label>
                <button type="button" class="btn btn-outline btn-sm" id="st-toggle-preview">Pratinjau</button>
              </div>
              <textarea id="st-content" rows="12" class="field mono" style="font-size:14px;" required placeholder="Tulis paragraf, ## Sub-bab, > Kutipan, - Daftar...">${esc(existing?.contentMd || "")}</textarea>
              <div id="st-preview" class="card prose-editorial" style="display:none;padding:22px;"></div>
            </div>

            <label style="display:flex;align-items:center;gap:8px;cursor:pointer;">
              <input type="checkbox" id="st-spoiler" ${existing?.hasSpoilers ? "checked" : ""} />
              <span>Tandai artikel mengandung spoiler</span>
            </label>

            <div style="display:flex;flex-wrap:wrap;gap:10px;justify-content:flex-end;padding-top:10px;">
              <button type="button" class="btn btn-outline" id="st-save-draft">Simpan Draft</button>
              <button type="submit" class="btn btn-primary">Publikasikan</button>
            </div>
          </form>
        </div>
      </div>
    `;

    const tmdbSearchBtn = document.getElementById("st-tmdb-search-btn");
    if (tmdbSearchBtn) {
      tmdbSearchBtn.addEventListener("click", async () => {
        const qVal = document.getElementById("st-tmdb-query").value.trim();
        const resBox = document.getElementById("st-tmdb-results");
        if (!qVal) return;
        resBox.innerHTML = `<span class="text-secondary" style="font-size:12.5px;">Mencari di TMDB...</span>`;
        const res = await T.searchMovies(qVal, 1, 0);
        if (!res.results.length) {
          resBox.innerHTML = `<span class="text-secondary" style="font-size:12.5px;">Tidak ditemukan.</span>`;
          return;
        }
        resBox.innerHTML = res.results.slice(0, 6).map((m) => `
          <button type="button" class="pill" data-pick-tmdb="${m.tmdbId}" data-pick-label="${esc(m.title)} (${(m.releaseDate || "").slice(0, 4)})">${esc(m.title)} (${(m.releaseDate || "").slice(0, 4)})</button>
        `).join("");
        resBox.querySelectorAll("[data-pick-tmdb]").forEach((b) => {
          b.addEventListener("click", () => {
            const id = b.getAttribute("data-pick-tmdb");
            const label = b.getAttribute("data-pick-label");
            const sel = document.getElementById("st-tmdb");
            if (!Array.from(sel.options).some((o) => o.value === id)) {
              const opt = document.createElement("option");
              opt.value = id;
              opt.textContent = label;
              sel.appendChild(opt);
            }
            sel.value = id;
            showToast(`Tertaut ke ${label}`);
          });
        });
      });
    }

    const contentArea = document.getElementById("st-content");
    const previewBox = document.getElementById("st-preview");
    const toggleBtn = document.getElementById("st-toggle-preview");
    toggleBtn.addEventListener("click", () => {
      previewMode = !previewMode;
      toggleBtn.textContent = previewMode ? "Kembali ke Editor" : "Pratinjau";
      contentArea.style.display = previewMode ? "none" : "block";
      previewBox.style.display = previewMode ? "block" : "none";
      if (previewMode) previewBox.innerHTML = renderMarkdown(contentArea.value);
    });

    function submitWithStatus(status) {
      const res = S.saveArticle({
        id: existing?.id || null,
        title: document.getElementById("st-title").value,
        subtitle: document.getElementById("st-subtitle").value,
        excerpt: document.getElementById("st-excerpt").value,
        category: document.getElementById("st-category").value,
        tmdbId: document.getElementById("st-tmdb").value,
        editorialScore: document.getElementById("st-score").value,
        verdict: document.getElementById("st-verdict").value,
        contentMd: contentArea.value,
        hasSpoilers: document.getElementById("st-spoiler").checked,
        status,
      });
      if (!res.ok) return showToast(res.error);
      showToast(status === "PUBLISHED" ? "Artikel dipublikasikan!" : "Draft tersimpan.");
      navigate(status === "PUBLISHED" ? `/editorial/${res.article.slug}` : "/studio/articles");
    }

    document.getElementById("st-save-draft").addEventListener("click", () => submitWithStatus("DRAFT"));
    document.getElementById("studio-article-form").addEventListener("submit", (e) => {
      e.preventDefault();
      submitWithStatus("PUBLISHED");
    });
  }

  // =========================================================================
  // PAGE 5: MOVIE CATALOG (/movies — Async TMDB Live + Pagination + Fallback)
  // =========================================================================
  function renderMoviesCatalog(root, route) {
    const myRouteTok = routeRenderToken;
    let tab = route.params.get("tab") || "now_playing";
    let genreId = Number(route.params.get("genre") || 0);
    let q = route.params.get("q") || "";
    let page = Math.max(1, Number(route.params.get("page") || 1));
    let fetchTok = 0;
    let debounceTimer = null;

    const showingIds = new Set(S.getShowtimes().map((s) => s.tmdbId));
    const genreList = Object.values(D.GENRES);

    root.innerHTML = `
      <div class="container">
        <div class="section" style="display:flex;flex-wrap:wrap;justify-content:space-between;align-items:flex-end;gap:16px;">
          <div>
            <div class="meta" id="mov-source-meta">${T.isLive() ? "TMDB Live • Region Indonesia" : "Katalog Komunitas • 18 Film Demo"}</div>
            <h1 style="font-size:40px;margin-top:6px;">Jelajah Film</h1>
          </div>
          <input type="search" id="mov-search" class="field" placeholder="Cari judul film${T.isLive() ? " di seluruh katalog TMDB..." : "..."}" value="${esc(q)}" style="max-width:320px;" />
        </div>

        <div class="tabs-bar" style="margin-top:20px;" id="mov-tabs"></div>
        <div style="display:flex;gap:8px;overflow-x:auto;padding-block:14px;" id="mov-genres"></div>
        <div id="mov-grid-wrap" style="margin-top:14px;"></div>
      </div>
    `;

    function renderControls() {
      const tabsEl = document.getElementById("mov-tabs");
      if (!tabsEl) return;
      tabsEl.innerHTML = [["now_playing", "Sedang Tayang"], ["upcoming", "Akan Tayang"], ["popular", "Populer"], ["top_rated", "Skor Tertinggi"]].map(([k, l]) => `
        <button type="button" class="tab-btn ${tab === k ? "active" : ""}" data-mov-tab="${k}">${l}</button>
      `).join("");
      tabsEl.querySelectorAll("[data-mov-tab]").forEach((b) => b.addEventListener("click", () => {
        tab = b.getAttribute("data-mov-tab");
        page = 1;
        renderControls();
        loadGrid();
      }));

      const genresEl = document.getElementById("mov-genres");
      genresEl.innerHTML = `
        <button type="button" class="pill ${genreId === 0 ? "active" : ""}" data-genre="0">Semua Genre</button>
        ${genreList.map((g) => `<button type="button" class="pill ${genreId === g.id ? "active" : ""}" data-genre="${g.id}">${esc(g.name)}</button>`).join("")}
      `;
      genresEl.querySelectorAll("[data-genre]").forEach((b) => b.addEventListener("click", () => {
        genreId = Number(b.getAttribute("data-genre"));
        page = 1;
        renderControls();
        loadGrid();
      }));
    }

    async function loadGrid() {
      const wrap = document.getElementById("mov-grid-wrap");
      const metaEl = document.getElementById("mov-source-meta");
      if (!wrap) return;
      const myFetch = ++fetchTok;

      // Skeleton while fetching TMDB
      if (T.isLive()) {
        wrap.innerHTML = `
          <div class="grid-movies">
            ${Array.from({ length: 10 }, () => `
              <div>
                <div class="skel" style="aspect-ratio:2/3;width:100%;"></div>
                <div class="skel" style="height:14px;width:80%;margin-top:10px;"></div>
                <div class="skel" style="height:12px;width:45%;margin-top:6px;"></div>
              </div>
            `).join("")}
          </div>
        `;
      }

      const res = q.trim()
        ? await T.searchMovies(q.trim(), page, genreId)
        : await T.listMovies(tab, page, genreId);

      if (myRouteTok !== routeRenderToken || myFetch !== fetchTok) return;
      const state = S.loadState();

      if (metaEl) {
        metaEl.textContent = res.source === "fallback"
          ? "Katalog Komunitas • Mode Fallback (18 Film Demo)"
          : `TMDB Live (${res.source === "proxy" ? "Netlify Proxy" : "Key Lokal"}) • ${res.totalResults.toLocaleString("id-ID")} judul`;
      }

      if (!res.results.length) {
        wrap.innerHTML = `<div class="empty-box">Tidak ada film yang cocok dengan pencarian atau filter ini.</div>`;
        return;
      }

      wrap.innerHTML = `
        <div class="grid-movies">
          ${res.results.map((m) => {
            const stats = S.getMovieStats(m.tmdbId, state);
            const isShowing = showingIds.has(m.tmdbId);
            return `
              <a href="/movies/${m.tmdbId}" data-link class="poster-card" style="display:block;">
                <div class="poster-frame">
                  <img src="${m.posterUrl}" alt="${esc(m.title)}" loading="lazy" />
                  ${isShowing ? `<span class="poster-tag" style="background:var(--accent-primary);">TIKET</span>` : ""}
                </div>
                <div style="font-weight:600;font-size:14.5px;margin-top:8px;line-height:1.3;">${esc(m.title)}</div>
                <div style="display:flex;justify-content:space-between;align-items:center;margin-top:4px;font-size:12.5px;" class="text-secondary">
                  <span>${esc((m.releaseDate || "").slice(0, 4) || "—")}</span>
                  <span class="mono">${stats.avg ? `★ ${stats.avg.toFixed(1)}` : `TMDB ${Number(m.tmdbRating || 0).toFixed(1)}`}</span>
                </div>
              </a>
            `;
          }).join("")}
        </div>

        ${res.totalPages > 1 ? `
          <div style="display:flex;justify-content:center;align-items:center;gap:14px;margin-top:36px;">
            <button type="button" class="btn btn-outline btn-sm" id="mov-prev-page" ${res.page <= 1 ? "disabled" : ""}>← Sebelumnya</button>
            <span class="mono text-secondary" style="font-size:13px;">Halaman ${res.page} dari ${res.totalPages}</span>
            <button type="button" class="btn btn-outline btn-sm" id="mov-next-page" ${res.page >= res.totalPages ? "disabled" : ""}>Berikutnya →</button>
          </div>
        ` : ""}
      `;

      const prevBtn = document.getElementById("mov-prev-page");
      const nextBtn = document.getElementById("mov-next-page");
      if (prevBtn) prevBtn.addEventListener("click", () => { page = Math.max(1, page - 1); window.scrollTo({ top: 0, behavior: "smooth" }); loadGrid(); });
      if (nextBtn) nextBtn.addEventListener("click", () => { page = Math.min(res.totalPages, page + 1); window.scrollTo({ top: 0, behavior: "smooth" }); loadGrid(); });
    }

    document.getElementById("mov-search").addEventListener("input", (e) => {
      q = e.target.value;
      page = 1;
      clearTimeout(debounceTimer);
      debounceTimer = setTimeout(loadGrid, T.isLive() ? 350 : 60);
    });

    renderControls();
    loadGrid();
  }

  // =========================================================================
  // PAGE 6: UNIFIED MOVIE DETAIL (/movies/:tmdbId — Async TMDB + Trailer)
  // =========================================================================
  async function renderMovieDetail(root, tmdbId, route) {
    const myRouteTok = routeRenderToken;
    const idNum = Number(tmdbId);

    // Show fast skeleton if not fully cached yet and TMDB is live
    const preCached = S.getMovie(idNum);
    if (!preCached || (!preCached._full && T.isLive())) {
      root.innerHTML = `
        <section class="theater-hero">
          <div class="container theater-hero-inner">
            <div class="skel" style="width:180px;aspect-ratio:2/3;background:#22252E;"></div>
            <div style="display:grid;gap:12px;">
              <div class="skel" style="height:14px;width:200px;background:#22252E;"></div>
              <div class="skel" style="height:44px;width:70%;background:#22252E;"></div>
              <div class="skel" style="height:70px;width:90%;background:#22252E;"></div>
            </div>
          </div>
        </section>
      `;
    }

    const movie = await T.getMovieDetail(idNum);
    if (myRouteTok !== routeRenderToken) return;

    if (!movie) {
      root.innerHTML = `<div class="container section"><div class="empty-box"><h2>Film tidak ditemukan</h2><a href="/movies" data-link class="btn btn-outline" style="margin-top:16px;">Kembali ke Katalog</a></div></div>`;
      return;
    }

    const state = S.loadState();
    const relatedArticles = state.articles.filter((a) => a.status === "PUBLISHED" && a.tmdbId === movie.tmdbId);
    const hasShowtimes = S.getShowtimes().some((sh) => sh.tmdbId === movie.tmdbId);

    let activeTab = route.params.get("tab") || (hasShowtimes ? "tickets" : "reviews");
    let revSort = "recent";
    let revLimit = 5;

    function paint() {
      const freshState = S.loadState();
      const freshUser = S.getCurrentUser(freshState);
      const freshWatch = freshUser ? (freshState.watchlists[freshUser.id] || []).includes(movie.tmdbId) : false;
      const freshStats = S.getMovieStats(movie.tmdbId, freshState);

      root.innerHTML = `
        <section class="theater-hero">
          <div class="theater-hero-bg" style="background-image:url('${movie.backdropUrl}')"></div>
          <div class="container theater-hero-inner">
            <div style="width:180px;max-width:100%;">
              <div class="poster-frame" style="border-color:rgba(255,255,255,0.18);">
                <img src="${movie.posterUrl}" alt="${esc(movie.title)}" />
              </div>
            </div>
            <div>
              <div class="mono" style="font-size:12px;color:#B8BAC2;letter-spacing:0.06em;">
                ${esc((movie.releaseDate || "").slice(0, 4) || "—")}${movie.runtimeMins ? ` • ${movie.runtimeMins} MNT` : ""} • ${esc(movie.ageRating || "13+")}${movie.director ? ` • ${esc(movie.director)}` : ""}
              </div>
              <h1 style="font-size:clamp(32px,4.8vw,50px);color:#FAF9F6;margin-top:8px;">${esc(movie.title)}</h1>
              <div style="display:flex;flex-wrap:wrap;gap:6px;margin-top:12px;">
                ${(movie.genres || []).map((g) => `<span style="font-size:12px;padding:3px 10px;border-radius:999px;border:1px solid rgba(255,255,255,0.2);color:#E5E2DC;">${esc(g.name)}</span>`).join("")}
              </div>
              <p style="margin-top:16px;max-width:64ch;color:#D8D6D0;font-size:15px;">${esc(movie.overview)}</p>

              <div style="display:flex;flex-wrap:wrap;align-items:center;gap:22px;margin-top:20px;">
                <div>
                  <div style="font-size:11px;text-transform:uppercase;color:#9B9FA8;">Komunitas Nontonweh</div>
                  <div style="display:flex;align-items:center;gap:8px;margin-top:2px;">
                    ${freshStats.avg ? `${renderStars(freshStats.avg, 16)} <span class="mono" style="font-weight:700;">${freshStats.avg.toFixed(1)}</span> <span style="font-size:12px;color:#9B9FA8;">(${freshStats.count})</span>` : `<span style="font-size:13px;color:#9B9FA8;">Belum ada ulasan</span>`}
                  </div>
                </div>
                <div>
                  <div style="font-size:11px;text-transform:uppercase;color:#9B9FA8;">TMDB</div>
                  <div class="mono" style="font-size:16px;font-weight:700;margin-top:2px;">${Number(movie.tmdbRating || 0).toFixed(1)} <span style="font-size:12px;color:#9B9FA8;">/ 10</span></div>
                </div>
              </div>

              <div style="display:flex;flex-wrap:wrap;gap:10px;margin-top:24px;">
                ${hasShowtimes ? `<button type="button" class="btn btn-primary" id="hero-book-btn">Beli Tiket</button>` : ""}
                <button type="button" class="btn btn-outline-light" id="hero-review-btn">★ Log / Ulas Film</button>
                <button type="button" class="btn btn-outline-light" id="hero-watchlist-btn">${freshWatch ? "✓ Di Watchlist" : "+ Watchlist"}</button>
                ${movie.trailerKey ? `<button type="button" class="btn btn-outline-light" id="hero-trailer-btn">▶ Tonton Trailer</button>` : ""}
              </div>
            </div>
          </div>
        </section>

        <div class="container">
          <div class="tabs-bar" style="margin-top:8px;">
            <button type="button" class="tab-btn ${activeTab === "tickets" ? "active" : ""}" data-md-tab="tickets">Jadwal & Tiket ${hasShowtimes ? "• Aktif" : ""}</button>
            <button type="button" class="tab-btn ${activeTab === "editorial" ? "active" : ""}" data-md-tab="editorial">Review Editorial (${relatedArticles.length})</button>
            <button type="button" class="tab-btn ${activeTab === "reviews" ? "active" : ""}" data-md-tab="reviews">Ulasan Komunitas (${freshStats.count})</button>
            <button type="button" class="tab-btn ${activeTab === "details" ? "active" : ""}" data-md-tab="details">Detail & Pemeran</button>
          </div>
          <div id="movie-tab-panel" style="margin-top:24px;"></div>
        </div>
      `;

      const bookBtn = document.getElementById("hero-book-btn");
      if (bookBtn) bookBtn.addEventListener("click", () => { activeTab = "tickets"; paint(); document.getElementById("movie-tab-panel").scrollIntoView({ behavior: "smooth" }); });
      const trailerBtn = document.getElementById("hero-trailer-btn");
      if (trailerBtn) trailerBtn.addEventListener("click", () => openTrailerModal(movie.title, movie.trailerKey));
      document.getElementById("hero-review-btn").addEventListener("click", () => openReviewModal(movie.tmdbId));
      document.getElementById("hero-watchlist-btn").addEventListener("click", () => {
        const res = S.toggleWatchlist(movie.tmdbId);
        if (res.needAuth) { showToast("Masuk terlebih dahulu untuk menyimpan watchlist."); return navigate("/auth/login"); }
        showToast(res.saved ? "Ditambahkan ke Watchlist." : "Dihapus dari Watchlist.");
        paint();
      });

      root.querySelectorAll("[data-md-tab]").forEach((b) => {
        b.addEventListener("click", () => { activeTab = b.getAttribute("data-md-tab"); paint(); });
      });

      const panel = document.getElementById("movie-tab-panel");

      if (activeTab === "tickets") {
        if (!hasShowtimes) {
          panel.innerHTML = `<div class="empty-box">Film ini sedang tidak tayang di bioskop pada jadwal minggu ini.</div>`;
        } else {
          renderShowtimeMatrix(panel, { fixedTmdbId: movie.tmdbId });
        }
      } else if (activeTab === "editorial") {
        if (!relatedArticles.length) {
          panel.innerHTML = `<div class="empty-box">Belum ada artikel editorial Nontonweh untuk film ini.</div>`;
        } else {
          panel.innerHTML = `<div class="grid-3">${relatedArticles.map((a) => renderArticleCardHtml(a, freshState)).join("")}</div>`;
        }
      } else if (activeTab === "reviews") {
        let revs = freshState.reviews.filter((r) => r.tmdbId === movie.tmdbId);
        if (revSort === "popular") revs.sort((a, b) => b.likes.length - a.likes.length);
        else if (revSort === "highest") revs.sort((a, b) => b.rating - a.rating);
        else revs.sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));

        const maxBin = Math.max(1, ...Object.values(freshStats.bins));
        const visibleRevs = revs.slice(0, revLimit);

        panel.innerHTML = `
          <div style="display:grid;gap:28px;grid-template-columns:1fr;">
            <div class="card" style="padding:20px;display:flex;flex-wrap:wrap;gap:24px;align-items:center;justify-content:space-between;">
              <div style="min-width:220px;flex:1;">
                <div class="meta">Distribusi Rating Komunitas (0.5 — 5.0)</div>
                <div class="histogram">
                  ${Object.entries(freshStats.bins).map(([k, cnt]) => {
                    const pct = cnt ? Math.max(12, Math.round((cnt / maxBin) * 100)) : 6;
                    return `<div class="hist-bar-wrap" title="${k} ★ (${cnt} ulasan)"><div class="hist-bar ${cnt ? "" : "zero"}" style="height:${pct}%"></div></div>`;
                  }).join("")}
                </div>
                <div style="display:flex;justify-content:space-between;font-size:11px;" class="mono text-secondary">
                  <span>0.5★</span><span>2.5★</span><span>5.0★</span>
                </div>
              </div>
              <div style="display:flex;flex-wrap:wrap;gap:10px;align-items:center;">
                <select id="rev-sort-sel" class="city-select">
                  <option value="recent" ${revSort === "recent" ? "selected" : ""}>Terbaru</option>
                  <option value="popular" ${revSort === "popular" ? "selected" : ""}>Terpopuler</option>
                  <option value="highest" ${revSort === "highest" ? "selected" : ""}>Rating Tertinggi</option>
                </select>
                <button type="button" class="btn btn-primary btn-sm" id="tab-write-rev">+ Tulis Ulasan</button>
              </div>
            </div>

            ${visibleRevs.length ? `
              <div style="display:grid;gap:14px;">
                ${visibleRevs.map((r) => {
                  const rUser = freshState.users.find((u) => u.id === r.userId);
                  const liked = freshUser && r.likes.includes(freshUser.id);
                  const isOwn = freshUser && r.userId === freshUser.id;
                  const canDel = freshUser && (isOwn || freshUser.role === "ADMIN");
                  return `
                    <div class="card" style="padding:18px 20px;">
                      <div style="display:flex;flex-wrap:wrap;justify-content:space-between;gap:8px;align-items:center;">
                        <div style="display:flex;align-items:center;gap:10px;">
                          <a href="/u/${esc(rUser?.username || "")}" data-link style="font-weight:600;">${esc(rUser?.name || "Pengguna")}</a>
                          ${renderStars(r.rating, 14)}
                          <span class="mono" style="font-size:12.5px;font-weight:600;">${r.rating.toFixed(1)}</span>
                          ${r.isRewatch ? `<span class="meta" style="font-size:10.5px;">↻ Tonton Ulang</span>` : ""}
                        </div>
                        <span class="text-secondary" style="font-size:12px;">Ditonton ${formatDateID(r.watchedDate, true)}</span>
                      </div>
                      ${r.body ? (r.containsSpoilers ? `
                        <div class="spoiler-wrap" data-spoiler-box style="margin-top:10px;">
                          <p class="spoiler-blurred">${esc(r.body)}</p>
                          <div class="spoiler-overlay"><button type="button" class="btn btn-outline btn-sm" data-reveal-spoiler>Mengandung Spoiler — Klik untuk Membaca</button></div>
                        </div>
                      ` : `<p style="margin-top:10px;">${esc(r.body)}</p>`) : ""}
                      <div style="display:flex;align-items:center;gap:12px;margin-top:12px;">
                        <button type="button" class="btn btn-ghost btn-sm" data-like-rev="${r.id}" style="${liked ? "color:var(--accent-primary);font-weight:700;" : ""}">♥ ${r.likes.length}</button>
                        ${isOwn ? `<button type="button" class="btn btn-ghost btn-sm" data-edit-rev="${r.id}">Edit</button>` : ""}
                        ${canDel ? `<button type="button" class="btn btn-ghost btn-sm" data-del-rev="${r.id}" style="color:var(--accent-primary);">Hapus</button>` : ""}
                      </div>
                    </div>
                  `;
                }).join("")}
              </div>
              ${revs.length > revLimit ? `<div style="text-align:center;"><button type="button" class="btn btn-outline" id="btn-more-revs">Muat lebih banyak (${revs.length - revLimit} tersisa)</button></div>` : ""}
            ` : `<div class="empty-box">Belum ada ulasan komunitas. Jadilah yang pertama memberi rating!</div>`}
          </div>
        `;

        document.getElementById("rev-sort-sel").addEventListener("change", (e) => { revSort = e.target.value; paint(); });
        document.getElementById("tab-write-rev").addEventListener("click", () => openReviewModal(movie.tmdbId));
        const moreBtn = document.getElementById("btn-more-revs");
        if (moreBtn) moreBtn.addEventListener("click", () => { revLimit += 5; paint(); });
        panel.querySelectorAll("[data-reveal-spoiler]").forEach((btn) => {
          btn.addEventListener("click", () => {
            const box = btn.closest("[data-spoiler-box]");
            box.querySelector(".spoiler-blurred")?.classList.remove("spoiler-blurred");
            box.querySelector(".spoiler-overlay")?.remove();
          });
        });
        panel.querySelectorAll("[data-like-rev]").forEach((btn) => {
          btn.addEventListener("click", () => {
            const res = S.toggleReviewLike(btn.getAttribute("data-like-rev"));
            if (res.needAuth) return showToast("Masuk terlebih dahulu untuk menyukai ulasan.");
            paint();
          });
        });
        panel.querySelectorAll("[data-edit-rev]").forEach((btn) => {
          btn.addEventListener("click", () => {
            const r = freshState.reviews.find((x) => x.id === btn.getAttribute("data-edit-rev"));
            if (r) openReviewModal(movie.tmdbId, r);
          });
        });
        panel.querySelectorAll("[data-del-rev]").forEach((btn) => {
          btn.addEventListener("click", () => {
            if (confirm("Hapus ulasan ini?")) {
              S.deleteReview(btn.getAttribute("data-del-rev"));
              showToast("Ulasan dihapus.");
              paint();
            }
          });
        });
      } else {
        panel.innerHTML = `
          <div style="display:grid;gap:20px;grid-template-columns:repeat(auto-fit,minmax(260px,1fr));">
            <div class="card" style="padding:20px;">
              <div class="meta" style="margin-bottom:12px;">Informasi Produksi</div>
              <dl style="display:grid;gap:10px;margin:0;font-size:14px;">
                <div><dt class="text-secondary">Judul Asli</dt><dd style="margin:2px 0 0;font-weight:600;">${esc(movie.originalTitle || movie.title)}</dd></div>
                <div><dt class="text-secondary">Sutradara</dt><dd style="margin:2px 0 0;font-weight:600;">${esc(movie.director || "—")}</dd></div>
                <div><dt class="text-secondary">Tanggal Rilis</dt><dd style="margin:2px 0 0;font-weight:600;">${formatDateID(movie.releaseDate) || "—"}</dd></div>
                <div><dt class="text-secondary">Durasi & Klasifikasi</dt><dd style="margin:2px 0 0;font-weight:600;">${movie.runtimeMins ? `${movie.runtimeMins} menit` : "—"} • ${esc(movie.ageRating || "13+")}</dd></div>
              </dl>
            </div>
            <div class="card" style="padding:20px;">
              <div class="meta" style="margin-bottom:12px;">Pemeran Utama</div>
              ${(movie.cast || []).length ? `
                <ul style="list-style:none;margin:0;padding:0;display:grid;gap:10px;">
                  ${movie.cast.map((c) => `
                    <li style="display:flex;justify-content:space-between;gap:10px;padding-bottom:8px;border-bottom:1px solid var(--border-hairline);font-size:14px;">
                      <strong>${esc(c.name)}</strong>
                      <span class="text-secondary">${esc(c.character)}</span>
                    </li>
                  `).join("")}
                </ul>
              ` : `<p class="text-secondary" style="font-size:13.5px;">Daftar pemeran belum tersedia.</p>`}
            </div>
          </div>
        `;
      }
    }

    paint();
  }

  // =========================================================================
  // PAGE 7: CENTRALIZED TICKETS (/tickets)
  // =========================================================================
  function renderTicketsPage(root) {
    const state = S.loadState();
    root.innerHTML = `
      <div class="container section" style="padding-bottom:16px;">
        <div style="display:flex;flex-wrap:wrap;justify-content:space-between;align-items:flex-end;gap:14px;">
          <div>
            <div class="meta">Agregator Lintas Brand • XXI • CGV • Cinépolis • Flix</div>
            <h1 style="font-size:40px;margin-top:6px;">Jadwal & Tiket Bioskop</h1>
          </div>
          <a href="/tickets/my-tickets" data-link class="btn btn-outline">Tiket Saya</a>
        </div>
      </div>
      <div id="tickets-matrix-root"></div>
    `;
    renderShowtimeMatrix(document.getElementById("tickets-matrix-root"), { city: state.selectedCity });
  }

  // =========================================================================
  // PAGE 8: INTERACTIVE SEAT MAP (/tickets/showtimes/:showtimeId)
  // =========================================================================
  function renderSeatMapPage(root, showtimeId) {
    const info = S.getShowtimeSeatsStatus(showtimeId);
    if (!info) {
      root.innerHTML = `<div class="container section"><div class="empty-box"><h2>Jadwal tidak ditemukan</h2><a href="/tickets" data-link class="btn btn-outline" style="margin-top:16px;">Kembali ke Jadwal</a></div></div>`;
      return;
    }

    const { showtime, studio, cinema, movie, sold, locked } = info;
    const soldSet = new Set(sold);
    const lockedSet = new Set(locked);
    const disabledSet = new Set(studio.layout.disabled);
    const aisleSet = new Set(studio.layout.aisles);

    let selected = [];

    function paint() {
      const subtotal = selected.length * showtime.priceIdr;
      const fee = selected.length * S.SERVICE_FEE_PER_SEAT;
      const total = subtotal + fee;

      root.innerHTML = `
        <div class="theater-page">
          <div class="container" style="padding-top:24px;">
            <a href="/tickets" data-link style="font-size:13px;color:#B8BAC2;">← Ganti Jadwal</a>
            <div style="display:flex;flex-wrap:wrap;justify-content:space-between;align-items:flex-end;gap:14px;margin-top:10px;padding-bottom:18px;border-bottom:1px solid var(--theater-border);">
              <div>
                <h1 style="font-size:30px;color:#FAF9F6;">${esc(movie?.title || "")}</h1>
                <div style="color:#B8BAC2;font-size:14px;margin-top:4px;">
                  ${esc(cinema.name)} • <span class="mono">${esc(studio.name)} (${esc(CLASS_LABEL[studio.studioClass])})</span>
                </div>
              </div>
              <div class="mono" style="text-align:right;font-size:13.5px;color:#E5E2DC;">
                <div>${formatDateID(showtime.dateKey, true)} • <strong>${esc(showtime.timeStr)} WIB</strong></div>
                <div style="color:#9B9FA8;margin-top:2px;">${formatRupiah(showtime.priceIdr)} / kursi</div>
              </div>
            </div>

            <div class="screen-arc">
              <svg viewBox="0 0 560 36" width="100%" height="36" aria-hidden="true">
                <path d="M 24 28 Q 280 2 536 28" fill="none" stroke="#FAF9F6" stroke-opacity="0.45" stroke-width="3" stroke-linecap="round"/>
              </svg>
              <div class="mono" style="font-size:11px;letter-spacing:0.25em;color:#8E929E;margin-top:-6px;">LAYAR BIOSKOP</div>
            </div>

            <div class="seat-scroll" id="seat-scroller" style="text-align:center;">
              <div class="seat-grid-wrap">
                ${studio.layout.rows.map((row) => {
                  let cells = `<span class="seat-row-label">${row}</span>`;
                  for (let c = 1; c <= studio.layout.cols; c++) {
                    if (aisleSet.has(c - 1)) cells += `<span class="seat-aisle"></span>`;
                    const label = `${row}${c}`;
                    if (disabledSet.has(label)) {
                      cells += `<span class="seat-gap"></span>`;
                    } else if (soldSet.has(label)) {
                      cells += `<button type="button" class="seat-btn sold" disabled title="${label} — Terjual">×</button>`;
                    } else if (lockedSet.has(label)) {
                      cells += `<button type="button" class="seat-btn locked" disabled title="${label} — Sedang dikunci">•</button>`;
                    } else {
                      const isSel = selected.includes(label);
                      cells += `<button type="button" class="seat-btn ${isSel ? "selected" : ""}" data-seat="${label}" title="Kursi ${label}">${c}</button>`;
                    }
                  }
                  cells += `<span class="seat-row-label">${row}</span>`;
                  return `<div class="seat-row">${cells}</div>`;
                }).join("")}
              </div>
            </div>

            <div style="display:flex;flex-wrap:wrap;justify-content:center;gap:20px;margin-top:20px;font-size:12.5px;color:#B8BAC2;">
              <span style="display:inline-flex;align-items:center;gap:7px;"><span style="width:16px;height:16px;border-radius:4px;background:var(--seat-available);border:1px solid var(--theater-border);display:inline-block;"></span> Tersedia</span>
              <span style="display:inline-flex;align-items:center;gap:7px;"><span style="width:16px;height:16px;border-radius:4px;background:var(--seat-selected);display:inline-block;"></span> Pilihanmu</span>
              <span style="display:inline-flex;align-items:center;gap:7px;"><span style="width:16px;height:16px;border-radius:4px;background:var(--seat-locked);border:1px solid #8C6D32;display:inline-block;"></span> Dikunci User Lain</span>
              <span style="display:inline-flex;align-items:center;gap:7px;"><span style="width:16px;height:16px;border-radius:4px;background:var(--seat-sold);border:1px solid #23262E;display:inline-block;"></span> Terjual</span>
            </div>
          </div>

          <div class="seat-sticky-bar">
            <div class="container" style="display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:14px;">
              <div>
                <div style="font-size:12px;color:#9B9FA8;">Kursi terpilih (maks. 6)</div>
                <div class="mono" style="font-size:15px;font-weight:700;margin-top:2px;">
                  ${selected.length ? esc(selected.join(", ")) : "Belum ada kursi dipilih"}
                </div>
              </div>
              <div style="display:flex;align-items:center;gap:18px;">
                <div style="text-align:right;">
                  <div style="font-size:11.5px;color:#9B9FA8;">Total (+ biaya layanan)</div>
                  <div class="mono" style="font-size:18px;font-weight:700;">${formatRupiah(total)}</div>
                </div>
                <button type="button" class="btn btn-primary" id="btn-lock-seats" ${selected.length ? "" : "disabled"}>Kunci Kursi & Lanjut</button>
              </div>
            </div>
          </div>
        </div>
      `;

      const scroller = document.getElementById("seat-scroller");
      if (scroller && !scroller.dataset.centered) {
        scroller.scrollLeft = Math.max(0, (scroller.scrollWidth - scroller.clientWidth) / 2);
        scroller.dataset.centered = "1";
      }

      root.querySelectorAll("[data-seat]").forEach((btn) => {
        btn.addEventListener("click", () => {
          const seat = btn.getAttribute("data-seat");
          if (selected.includes(seat)) {
            selected = selected.filter((s) => s !== seat);
          } else {
            if (selected.length >= 6) return showToast("Maksimal 6 kursi per transaksi.");
            selected.push(seat);
          }
          paint();
        });
      });

      document.getElementById("btn-lock-seats").addEventListener("click", () => {
        const res = S.lockSeats(showtimeId, selected);
        if (res.needAuth) {
          showToast("Masuk terlebih dahulu untuk mengunci kursi.");
          return navigate("/auth/login");
        }
        if (!res.ok) return showToast(res.error);
        showToast("Kursi dikunci selama 10 menit!");
        navigate(`/tickets/checkout/${res.booking.id}`);
      });
    }

    paint();
  }

  // =========================================================================
  // PAGE 9: CHECKOUT (/tickets/checkout/:bookingId)
  // =========================================================================
  function renderCheckoutPage(root, bookingId) {
    const state = S.releaseExpiredLocks();
    const user = S.getCurrentUser(state);
    const booking = state.bookings.find((b) => b.id === bookingId);

    if (!booking || !user || booking.userId !== user.id) {
      root.innerHTML = `<div class="container section"><div class="empty-box"><h2>Transaksi tidak ditemukan</h2><a href="/tickets" data-link class="btn btn-outline" style="margin-top:16px;">Kembali ke Tiket</a></div></div>`;
      return;
    }

    const movie = S.getMovie(booking.movieTmdbId, booking.movieSnapshot);
    const cinema = S.getCinema(booking.cinemaId);
    const studio = S.getStudio(booking.studioId);
    let selectedMethod = "QRIS";
    const isPending = booking.status === "PENDING";

    root.innerHTML = `
      <div class="container section">
        <div class="reading-col">
          <div class="meta">Simulasi Checkout • Kunci Kursi Aktif</div>
          <h1 style="font-size:34px;margin-top:6px;">Selesaikan Pembayaran</h1>

          ${isPending ? `
            <div style="margin-top:18px;padding:12px 18px;border-radius:var(--radius-control);background:#141519;color:#FAF9F6;display:flex;justify-content:space-between;align-items:center;">
              <span style="font-size:13.5px;">Kursi <strong>${esc(booking.seats.join(", "))}</strong> dikunci untukmu</span>
              <span class="mono" id="checkout-timer" style="font-size:16px;font-weight:700;color:#F59E8E;">--:--</span>
            </div>
          ` : `
            <div class="empty-box" style="margin-top:18px;">
              Status transaksi: <strong>${esc(STATUS_LABEL[booking.status] || booking.status)}</strong>.
              <div style="margin-top:12px;"><a href="/tickets/my-tickets" data-link class="btn btn-dark btn-sm">Lihat Tiket Saya</a></div>
            </div>
          `}

          <div class="card" style="padding:22px;margin-top:20px;">
            <div style="display:flex;gap:16px;align-items:center;padding-bottom:16px;border-bottom:1px solid var(--border-hairline);">
              <img src="${movie?.posterUrl || ""}" alt="" style="width:62px;height:92px;border-radius:6px;object-fit:cover;flex-shrink:0;" />
              <div>
                <div class="mono text-secondary" style="font-size:12px;">KODE: ${esc(booking.bookingCode)}</div>
                <h2 style="font-size:24px;margin-top:2px;">${esc(movie?.title || "")}</h2>
                <div class="text-secondary" style="font-size:13.5px;margin-top:4px;">${esc(cinema?.name || "")} • ${esc(studio?.name || "")} (${esc(CLASS_LABEL[studio?.studioClass] || "")})</div>
                <div class="mono" style="font-size:13px;margin-top:4px;">${formatDateID(booking.dateKey, true)} • ${esc(booking.timeStr)} WIB • Kursi: <strong>${esc(booking.seats.join(", "))}</strong></div>
              </div>
            </div>

            <div style="display:grid;gap:8px;padding-top:16px;font-size:14.5px;">
              <div style="display:flex;justify-content:space-between;">
                <span class="text-secondary">Tiket (${booking.seatCount} × ${formatRupiah(booking.pricePerSeat)})</span>
                <span class="mono">${formatRupiah(booking.ticketSubtotal)}</span>
              </div>
              <div style="display:flex;justify-content:space-between;">
                <span class="text-secondary">Biaya layanan platform (${booking.seatCount} × Rp 4.000)</span>
                <span class="mono">${formatRupiah(booking.serviceFeeIdr)}</span>
              </div>
              <div style="display:flex;justify-content:space-between;padding-top:10px;border-top:1px solid var(--border-hairline);font-weight:700;font-size:16px;">
                <span>Total Pembayaran</span>
                <span class="mono text-accent">${formatRupiah(booking.totalAmountIdr)}</span>
              </div>
            </div>
          </div>

          ${isPending ? `
            <div class="card" style="padding:22px;margin-top:18px;">
              <div class="meta" style="margin-bottom:12px;">Metode Pembayaran (Simulasi Instan)</div>
              <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(140px,1fr));gap:10px;">
                ${[["QRIS", "QRIS Instan"], ["VA_BCA", "Virtual Account BCA"], ["GOPAY", "GoPay"], ["OVO", "OVO"]].map(([code, label]) => `
                  <label class="card" style="padding:12px 14px;cursor:pointer;display:flex;align-items:center;gap:8px;border-color:${code === selectedMethod ? "var(--text-primary)" : "var(--border-hairline)"};">
                    <input type="radio" name="pay_method" value="${code}" ${code === selectedMethod ? "checked" : ""} />
                    <span style="font-size:13.5px;font-weight:600;">${label}</span>
                  </label>
                `).join("")}
              </div>

              <div style="display:flex;flex-wrap:wrap;gap:10px;justify-content:space-between;margin-top:22px;">
                <button type="button" class="btn btn-outline" id="btn-cancel-booking">Batalkan & Lepas Kursi</button>
                <button type="button" class="btn btn-primary" id="btn-confirm-booking">Konfirmasi Pembayaran (Simulasi)</button>
              </div>
            </div>
          ` : ""}
        </div>
      </div>
    `;

    if (isPending) {
      const timerEl = document.getElementById("checkout-timer");
      const updateTimer = () => {
        const diff = new Date(booking.lockExpiresAt).getTime() - Date.now();
        if (diff <= 0) {
          clearInterval(activeCountdownTimer);
          S.releaseExpiredLocks();
          showToast("Waktu kunci kursi habis. Kursi dilepaskan kembali.");
          render();
          return;
        }
        const m = Math.floor(diff / 60000);
        const s = Math.floor((diff % 60000) / 1000);
        if (timerEl) timerEl.textContent = `${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
      };
      updateTimer();
      activeCountdownTimer = setInterval(updateTimer, 1000);

      root.querySelectorAll('input[name="pay_method"]').forEach((r) => {
        r.addEventListener("change", (e) => { selectedMethod = e.target.value; });
      });

      document.getElementById("btn-confirm-booking").addEventListener("click", () => {
        const res = S.confirmBooking(booking.id, selectedMethod);
        if (!res.ok) return showToast(res.error);
        showToast("Pembayaran simulasi berhasil! E-Ticket siap digunakan.");
        navigate(`/tickets/my-tickets?open=${booking.id}`);
      });

      document.getElementById("btn-cancel-booking").addEventListener("click", () => {
        if (confirm("Batalkan pesanan dan lepaskan kursi?")) {
          S.cancelBooking(booking.id);
          showToast("Pesanan dibatalkan, kursi dilepas.");
          navigate("/tickets");
        }
      });
    }
  }

  // =========================================================================
  // PAGE 10: MY TICKETS (/tickets/my-tickets)
  // =========================================================================
  function renderMyTickets(root, route) {
    const state = S.releaseExpiredLocks();
    const user = S.getCurrentUser(state);
    if (!user) {
      root.innerHTML = `<div class="container section"><div class="empty-box"><h2>Masuk untuk melihat tiketmu</h2><a href="/auth/login" data-link class="btn btn-primary" style="margin-top:16px;">Masuk</a></div></div>`;
      return;
    }

    const bookings = state.bookings.filter((b) => b.userId === user.id);
    const autoOpenId = route.params.get("open");

    root.innerHTML = `
      <div class="container section">
        <div style="display:flex;flex-wrap:wrap;justify-content:space-between;align-items:flex-end;gap:14px;padding-bottom:18px;border-bottom:1px solid var(--border-hairline);">
          <div>
            <div class="meta">Riwayat Transaksi • ${esc(user.name)}</div>
            <h1 style="font-size:38px;margin-top:6px;">Tiket Saya</h1>
          </div>
          <a href="/tickets" data-link class="btn btn-primary">+ Pesan Tiket Baru</a>
        </div>

        <div style="display:grid;gap:14px;margin-top:24px;">
          ${bookings.length ? bookings.map((b) => {
            const m = S.getMovie(b.movieTmdbId, b.movieSnapshot);
            const c = S.getCinema(b.cinemaId);
            const st = S.getStudio(b.studioId);
            const statusColor = b.status === "CONFIRMED" ? "#047857" : b.status === "PENDING" ? "#B45309" : "var(--text-secondary)";
            return `
              <div class="card" style="padding:18px 20px;display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:16px;">
                <div style="display:flex;gap:14px;align-items:center;">
                  <img src="${m?.posterUrl || ""}" alt="" style="width:54px;height:80px;border-radius:6px;object-fit:cover;flex-shrink:0;" />
                  <div>
                    <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;">
                      <span class="mono" style="font-size:12px;font-weight:700;">${esc(b.bookingCode)}</span>
                      <span class="verdict-tag" style="color:${statusColor};">${esc(STATUS_LABEL[b.status] || b.status)}</span>
                    </div>
                    <h3 class="serif" style="font-size:21px;margin-top:4px;">${esc(m?.title || `Film #${b.movieTmdbId}`)}</h3>
                    <div class="text-secondary" style="font-size:13px;">${esc(c?.name || "")} • ${esc(st?.name || "")} • ${formatDateID(b.dateKey, true)} ${esc(b.timeStr)} WIB</div>
                    <div class="mono" style="font-size:12.5px;margin-top:4px;">Kursi: <strong>${esc(b.seats.join(", "))}</strong> • ${formatRupiah(b.totalAmountIdr)}</div>
                  </div>
                </div>
                <div style="display:flex;gap:8px;">
                  ${b.status === "CONFIRMED" ? `<button type="button" class="btn btn-primary btn-sm" data-open-eticket="${b.id}">Lihat QR E-Ticket</button>` : ""}
                  ${b.status === "PENDING" ? `<a href="/tickets/checkout/${b.id}" data-link class="btn btn-dark btn-sm">Lanjut Bayar</a>` : ""}
                </div>
              </div>
            `;
          }).join("") : `<div class="empty-box">Belum ada tiket. Mulai cari jadwal film di kotamu!</div>`}
        </div>
      </div>
    `;

    root.querySelectorAll("[data-open-eticket]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const b = bookings.find((x) => x.id === btn.getAttribute("data-open-eticket"));
        if (b) openETicketModal(b);
      });
    });

    if (autoOpenId) {
      const target = bookings.find((x) => x.id === autoOpenId && x.status === "CONFIRMED");
      if (target) openETicketModal(target);
    }
  }

  // =========================================================================
  // PAGE 11: USER PROFILE (/u/:username)
  // =========================================================================
  function renderProfile(root, username) {
    const state = S.loadState();
    const currentUser = S.getCurrentUser(state);
    const profile = state.users.find((u) => u.username.toLowerCase() === username.toLowerCase());
    if (!profile) {
      root.innerHTML = `<div class="container section"><div class="empty-box"><h2>Pengguna tidak ditemukan</h2></div></div>`;
      return;
    }

    const reviews = state.reviews
      .filter((r) => r.userId === profile.id)
      .sort((a, b) => new Date(b.watchedDate) - new Date(a.watchedDate));
    const watchlistIds = state.watchlists[profile.id] || [];
    const avg = reviews.length ? (reviews.reduce((s, r) => s + r.rating, 0) / reviews.length).toFixed(1) : "—";
    let tab = "diary";

    function paint() {
      root.innerHTML = `
        <div class="container section">
          <div style="display:flex;flex-wrap:wrap;justify-content:space-between;align-items:center;gap:20px;padding-bottom:24px;border-bottom:1px solid var(--border-hairline);">
            <div style="display:flex;align-items:center;gap:18px;">
              <div class="avatar-btn" style="width:64px;height:64px;font-size:26px;cursor:default;">${esc(profile.name.charAt(0).toUpperCase())}</div>
              <div>
                <div class="meta">@${esc(profile.username)} • ${esc(profile.role)}</div>
                <h1 style="font-size:34px;margin-top:4px;">${esc(profile.name)}</h1>
                ${profile.bio ? `<p class="text-secondary" style="font-size:14px;margin-top:4px;max-width:52ch;">${esc(profile.bio)}</p>` : ""}
              </div>
            </div>
            <div style="display:flex;gap:24px;text-align:center;">
              <div><div class="mono" style="font-size:22px;font-weight:700;">${reviews.length}</div><div class="meta">Film</div></div>
              <div><div class="mono" style="font-size:22px;font-weight:700;">${avg}</div><div class="meta">Rata-rata ★</div></div>
              <div><div class="mono" style="font-size:22px;font-weight:700;">${watchlistIds.length}</div><div class="meta">Watchlist</div></div>
            </div>
          </div>

          <div class="tabs-bar" style="margin-top:8px;">
            <button type="button" class="tab-btn ${tab === "diary" ? "active" : ""}" data-p-tab="diary">Diary (${reviews.length})</button>
            <button type="button" class="tab-btn ${tab === "watchlist" ? "active" : ""}" data-p-tab="watchlist">Watchlist (${watchlistIds.length})</button>
            ${currentUser?.id === profile.id ? `<a href="/tickets/my-tickets" data-link class="tab-btn">Tiket Saya →</a>` : ""}
          </div>

          <div style="margin-top:24px;">
            ${tab === "diary" ? (reviews.length ? `
              <div style="display:grid;gap:12px;">
                ${reviews.map((r) => {
                  const m = S.getMovie(r.tmdbId, r.movieSnapshot);
                  return `
                    <div class="card" style="padding:14px 18px;display:flex;flex-wrap:wrap;gap:14px;align-items:center;justify-content:space-between;">
                      <div style="display:flex;gap:14px;align-items:center;flex:1;min-width:220px;">
                        <div class="mono text-secondary" style="font-size:12px;width:86px;flex-shrink:0;">${formatDateID(r.watchedDate, true)}</div>
                        <a href="/movies/${r.tmdbId}" data-link style="width:40px;flex-shrink:0;">
                          <div class="poster-frame"><img src="${m?.posterUrl || ""}" alt="" /></div>
                        </a>
                        <div>
                          <a href="/movies/${r.tmdbId}" data-link style="font-weight:600;font-size:15px;">${esc(m?.title || `Film #${r.tmdbId}`)}</a>
                          ${r.body ? `<p class="text-secondary" style="font-size:13.5px;margin-top:2px;">${r.containsSpoilers ? "[Mengandung spoiler]" : esc(r.body)}</p>` : ""}
                        </div>
                      </div>
                      <div style="display:flex;align-items:center;gap:8px;">
                        ${renderStars(r.rating, 14)}
                        <span class="mono" style="font-size:13px;font-weight:600;">${r.rating.toFixed(1)}</span>
                      </div>
                    </div>
                  `;
                }).join("")}
              </div>
            ` : `<div class="empty-box">Belum ada film dicatat di diary.</div>`) : (watchlistIds.length ? `
              <div class="grid-movies">
                ${watchlistIds.map((id) => {
                  const m = S.getMovie(id);
                  if (!m) return `
                    <a href="/movies/${id}" data-link class="card" style="padding:16px;display:flex;align-items:center;justify-content:center;aspect-ratio:2/3;text-align:center;">
                      <span class="mono text-secondary">Film #${id}</span>
                    </a>`;
                  return `
                    <a href="/movies/${m.tmdbId}" data-link class="poster-card" style="display:block;">
                      <div class="poster-frame"><img src="${m.posterUrl}" alt="${esc(m.title)}" /></div>
                      <div style="font-weight:600;font-size:14px;margin-top:8px;">${esc(m.title)}</div>
                      <div class="text-secondary" style="font-size:12px;">${(m.releaseDate || "").slice(0, 4)}</div>
                    </a>
                  `;
                }).join("")}
              </div>
            ` : `<div class="empty-box">Watchlist masih kosong.</div>`)}
          </div>
        </div>
      `;

      root.querySelectorAll("[data-p-tab]").forEach((b) => b.addEventListener("click", () => { tab = b.getAttribute("data-p-tab"); paint(); }));
    }
    paint();
  }

  // =========================================================================
  // PAGE 12: AUTH (/auth/login & /auth/register)
  // =========================================================================
  function renderAuth(root, isRegister) {
    root.innerHTML = `
      <div class="container section">
        <div class="card" style="max-width:440px;margin-inline:auto;padding:28px;">
          <div class="meta">Akun Nontonweh (LocalStorage)</div>
          <h1 style="font-size:32px;margin-top:6px;">${isRegister ? "Buat Akun Baru" : "Masuk ke Nontonweh"}</h1>

          <form id="auth-form" style="display:grid;gap:14px;margin-top:20px;">
            ${isRegister ? `
              <div><label class="label">Nama Lengkap</label><input id="au-name" class="field" required placeholder="Contoh: Dana Pradana" /></div>
              <div><label class="label">Username</label><input id="au-username" class="field" required placeholder="contoh: danapradana" /></div>
            ` : ""}
            <div><label class="label">Email</label><input id="au-email" type="email" class="field" required placeholder="member@nontonweh.id" value="${isRegister ? "" : "member@nontonweh.id"}" /></div>
            <div><label class="label">Kata Sandi</label><input id="au-pass" type="password" class="field" required placeholder="Minimal 6 karakter" value="${isRegister ? "" : "password123"}" /></div>
            <button type="submit" class="btn btn-primary" style="margin-top:4px;">${isRegister ? "Daftar & Masuk" : "Masuk"}</button>
          </form>

          ${!isRegister ? `
            <div style="margin-top:18px;padding-top:14px;border-top:1px solid var(--border-hairline);font-size:12.5px;" class="text-secondary">
              <div style="font-weight:600;color:var(--text-primary);margin-bottom:6px;">Isi otomatis akun demo (sandi: password123):</div>
              <div style="display:flex;gap:6px;flex-wrap:wrap;">
                <button type="button" class="pill" data-fill-email="member@nontonweh.id">Member</button>
                <button type="button" class="pill" data-fill-email="reviewer@nontonweh.id">Reviewer</button>
                <button type="button" class="pill" data-fill-email="admin@nontonweh.id">Admin</button>
              </div>
            </div>
          ` : ""}

          <div style="margin-top:18px;font-size:13.5px;text-align:center;" class="text-secondary">
            ${isRegister ? `Sudah punya akun? <a href="/auth/login" data-link class="text-accent" style="font-weight:600;">Masuk</a>` : `Belum punya akun? <a href="/auth/register" data-link class="text-accent" style="font-weight:600;">Daftar sekarang</a>`}
          </div>
        </div>
      </div>
    `;

    root.querySelectorAll("[data-fill-email]").forEach((btn) => {
      btn.addEventListener("click", () => {
        document.getElementById("au-email").value = btn.getAttribute("data-fill-email");
        document.getElementById("au-pass").value = "password123";
      });
    });

    document.getElementById("auth-form").addEventListener("submit", (e) => {
      e.preventDefault();
      if (isRegister) {
        const res = S.register({
          name: document.getElementById("au-name").value,
          username: document.getElementById("au-username").value,
          email: document.getElementById("au-email").value,
          password: document.getElementById("au-pass").value,
        });
        if (!res.ok) return showToast(res.error);
        showToast(`Selamat datang, ${res.user.name}!`);
        navigate("/");
      } else {
        const res = S.login(document.getElementById("au-email").value, document.getElementById("au-pass").value);
        if (!res.ok) return showToast(res.error);
        showToast(`Berhasil masuk sebagai ${res.user.name}.`);
        navigate("/");
      }
    });
  }

  // ---- Main Render Dispatcher ----
  function render() {
    clearInterval(activeCountdownTimer);
    activeCountdownTimer = null;
    routeRenderToken++;

    const route = getRoute();
    renderChrome(route);

    const root = document.getElementById("app");
    const p = route.path;

    const footer = document.getElementById("site-footer");
    footer.style.display = p.startsWith("/tickets/showtimes/") ? "none" : "block";

    if (p === "/") return renderHome(root);
    if (p === "/editorial") return renderEditorialList(root, route);
    if (p.startsWith("/editorial/")) return renderEditorialDetail(root, decodeURIComponent(p.slice("/editorial/".length)));
    if (p.startsWith("/studio/articles")) return renderStudio(root, route);
    if (p === "/movies") return renderMoviesCatalog(root, route);
    if (p.startsWith("/movies/")) return renderMovieDetail(root, p.slice("/movies/".length), route);
    if (p === "/tickets") return renderTicketsPage(root);
    if (p === "/tickets/my-tickets") return renderMyTickets(root, route);
    if (p.startsWith("/tickets/showtimes/")) return renderSeatMapPage(root, decodeURIComponent(p.slice("/tickets/showtimes/".length)));
    if (p.startsWith("/tickets/checkout/")) return renderCheckoutPage(root, decodeURIComponent(p.slice("/tickets/checkout/".length)));
    if (p.startsWith("/u/")) return renderProfile(root, decodeURIComponent(p.slice("/u/".length)));
    if (p === "/auth/login") return renderAuth(root, false);
    if (p === "/auth/register") return renderAuth(root, true);

    root.innerHTML = `<div class="container section"><div class="empty-box"><h1>404</h1><p style="margin-top:8px;">Halaman tidak ditemukan.</p><a href="/" data-link class="btn btn-primary" style="margin-top:16px;">Ke Beranda</a></div></div>`;
  }

  // ---- Async Boot: Render immediately, then sync TMDB Proxy/BYOK ----
  render();
  T.init().then(() => {
    if (T.isLive()) {
      S.invalidateShowtimes();
      render();
    }
  });
})();
