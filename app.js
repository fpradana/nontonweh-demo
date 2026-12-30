// Nontonweh Static Demo SPA — LocalStorage + TMDB Live (Netlify Proxy / BYOK / Fallback)
(function () {
  const D = window.NontonwehData;
  const T = window.NontonwehTMDB;
  const S = window.NontonwehStore;
  const QR = window.NontonwehQR;
  const GL = window.NontonwehCinemaGL;

  const isFileProtocol = window.location.protocol === "file:";
  const prefersReducedMotion = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  let activeCountdownTimer = null;
  let heroAutoTimer = null;
  let heroProgressTween = null;
  let routeRenderToken = 0;
  let activeGsapCtx = null;
  let activeSplitInstances = [];
  let lenisInstance = null;

  if (window.gsap && window.ScrollTrigger) {
    window.gsap.registerPlugin(window.ScrollTrigger);
  }
  if (window.gsap && window.Flip) {
    window.gsap.registerPlugin(window.Flip);
  }

  function refreshIcons() {
    if (window.lucide && typeof window.lucide.createIcons === "function") {
      window.lucide.createIcons();
    }
  }

  function initLenis() {
    if (prefersReducedMotion || !window.Lenis || lenisInstance) return;
    try {
      lenisInstance = new window.Lenis({
        duration: 1.05,
        easing: (t) => Math.min(1, 1.001 - Math.pow(2, -10 * t)),
        smoothWheel: true,
      });
      lenisInstance.on("scroll", (e) => {
        if (window.ScrollTrigger) window.ScrollTrigger.update();
        if (GL && e && typeof e.progress === "number") GL.setScroll(e.progress);
      });
      if (window.gsap) {
        window.gsap.ticker.add((time) => {
          if (lenisInstance) lenisInstance.raf(time * 1000);
        });
        window.gsap.ticker.lagSmoothing(0);
      }
    } catch {
      lenisInstance = null;
    }
  }

  function cleanupRouteAnimations() {
    clearInterval(activeCountdownTimer);
    activeCountdownTimer = null;
    clearTimeout(heroAutoTimer);
    heroAutoTimer = null;
    if (heroProgressTween) {
      heroProgressTween.kill();
      heroProgressTween = null;
    }
    if (activeGsapCtx) {
      activeGsapCtx.revert();
      activeGsapCtx = null;
    }
    activeSplitInstances.forEach((sp) => {
      try { sp.revert(); } catch {}
    });
    activeSplitInstances = [];
    if (window.ScrollTrigger) {
      window.ScrollTrigger.getAll().forEach((st) => st.kill());
    }
    hideCursorPreview();
    document.querySelectorAll(".reading-progress-bar").forEach((el) => el.remove());
  }

  // ---- Floating Cursor Preview Engine (Lerp + Kinetic Tilt) ----
  const cursorPreviewEl = document.getElementById("cursor-preview");
  const cursorPreviewImg = document.getElementById("cursor-preview-img");
  let cpActive = false;
  let cpX = -500, cpY = -500, cpTargetX = -500, cpTargetY = -500, cpLastX = 0;

  window.addEventListener("pointermove", (e) => {
    cpTargetX = e.clientX;
    cpTargetY = e.clientY;
  }, { passive: true });

  function tickCursorPreview() {
    if (cpActive && cursorPreviewEl) {
      cpX += (cpTargetX - cpX) * 0.14;
      cpY += (cpTargetY - cpY) * 0.14;
      const vx = Math.max(-5, Math.min(5, (cpTargetX - cpLastX) * 0.22));
      cpLastX = cpTargetX;
      cursorPreviewEl.style.transform = `translate3d(${cpX + 22}px, ${cpY - 105}px, 0) rotate(${vx.toFixed(2)}deg)`;
      requestAnimationFrame(tickCursorPreview);
    }
  }

  function showCursorPreview(imgSrc, isPoster = false) {
    if (!cursorPreviewEl || !cursorPreviewImg || prefersReducedMotion || window.innerWidth < 960) return;
    cursorPreviewImg.src = imgSrc || "/assets/poster-fallback.svg";
    cursorPreviewEl.classList.toggle("poster-mode", isPoster);
    if (!cpActive) {
      cpActive = true;
      cpX = cpTargetX;
      cpY = cpTargetY;
      cursorPreviewEl.style.opacity = "1";
      requestAnimationFrame(tickCursorPreview);
    }
  }

  function hideCursorPreview() {
    cpActive = false;
    if (cursorPreviewEl) {
      cursorPreviewEl.style.opacity = "0";
      cursorPreviewEl.style.transform = "translate3d(-999px, -999px, 0) scale(0.92)";
    }
  }

  // ---- Selective White + Gold Italic Formatter (Archivo) ----
  function formatDisplayTitle(raw) {
    const str = String(raw || "").trim();
    const colonIdx = str.indexOf(":");
    if (colonIdx > 0 && colonIdx < str.length - 2) {
      return `${esc(str.slice(0, colonIdx + 1))} <em>${esc(str.slice(colonIdx + 1).trim())}</em>`;
    }
    const commaIdx = str.indexOf(",");
    if (commaIdx > 0 && commaIdx < str.length - 2) {
      return `${esc(str.slice(0, commaIdx + 1))} <em>${esc(str.slice(commaIdx + 1).trim())}</em>`;
    }
    const words = str.split(/\s+/);
    if (words.length >= 4) {
      const splitAt = Math.ceil(words.length / 2);
      return `${esc(words.slice(0, splitAt).join(" "))} <em>${esc(words.slice(splitAt).join(" "))}</em>`;
    }
    return esc(str);
  }

  // ---- Opening Projection Boot Sequence (Once per session, ~0.8s) ----
  function runBootSequence() {
    const curtain = document.getElementById("boot-curtain");
    const tcEl = document.getElementById("boot-timecode");
    if (!curtain || prefersReducedMotion) return;
    try {
      if (sessionStorage.getItem("nw_booted_v1")) return;
      sessionStorage.setItem("nw_booted_v1", "1");
    } catch {
      return;
    }
    curtain.classList.remove("hidden");
    const frames = ["00:00:00", "00:00:08", "00:00:16", "00:00:24", "00:01:00"];
    let fi = 0;
    const fTimer = setInterval(() => {
      fi++;
      if (tcEl && frames[fi]) tcEl.textContent = frames[fi];
      if (fi >= frames.length - 1) clearInterval(fTimer);
    }, 110);
    if (window.gsap) {
      window.gsap.to(curtain, {
        yPercent: -100,
        duration: 0.65,
        delay: 0.45,
        ease: "power4.inOut",
        onComplete: () => {
          clearInterval(fTimer);
          curtain.classList.add("hidden");
        },
      });
    } else {
      setTimeout(() => {
        clearInterval(fTimer);
        curtain.classList.add("hidden");
      }, 750);
    }
  }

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
    return "Rp\u00A0" + Number(num || 0).toLocaleString("id-ID");
  }

  function formatStudioLabel(studio) {
    if (!studio) return "";
    const cls = CLASS_LABEL[studio.studioClass] || studio.studioClass || "";
    if (!studio.name) return cls;
    if (studio.name.trim().toLowerCase() === cls.trim().toLowerCase()) return studio.name;
    return `${studio.name} · ${cls}`;
  }

  function ratingMoodLabel(val) {
    const r = Number(val || 0);
    if (r >= 5.0) return "Mahakarya";
    if (r >= 4.5) return "Mengesankan";
    if (r >= 4.0) return "Istimewa";
    if (r >= 3.5) return "Solid";
    if (r >= 3.0) return "Cukup baik";
    if (r >= 2.5) return "Biasa saja";
    if (r >= 2.0) return "Kurang";
    return "Lemah";
  }

  function isFallbackArtwork(url) {
    return !url || url.startsWith("data:image/svg") || url.includes("poster-fallback.svg");
  }

  function hydrateLivePosters(scopeEl) {
    if (!scopeEl || !T.isLive()) return;
    const posterImgs = Array.from(scopeEl.querySelectorAll("img[data-hydrate-poster]"));
    const backdropEls = Array.from(scopeEl.querySelectorAll("[data-hydrate-backdrop]"));
    const ids = new Set();
    posterImgs.forEach((img) => {
      if (isFallbackArtwork(img.getAttribute("src"))) ids.add(Number(img.getAttribute("data-hydrate-poster")));
    });
    backdropEls.forEach((el) => {
      const cur = el.tagName === "IMG" ? el.getAttribute("src") : (el.style.backgroundImage || "");
      if (isFallbackArtwork(cur) || cur.includes("data:image/svg")) ids.add(Number(el.getAttribute("data-hydrate-backdrop")));
    });
    ids.forEach((id) => {
      if (!id) return;
      T.getMovieDetail(id).then((m) => {
        if (!m) return;
        if (!isFallbackArtwork(m.posterUrl)) {
          scopeEl.querySelectorAll(`img[data-hydrate-poster="${id}"]`).forEach((img) => {
            img.src = m.posterUrl;
          });
        }
        if (!isFallbackArtwork(m.backdropUrl)) {
          scopeEl.querySelectorAll(`[data-hydrate-backdrop="${id}"]`).forEach((el) => {
            if (el.tagName === "IMG") el.src = m.backdropUrl;
            else el.style.backgroundImage = `url('${m.backdropUrl}')`;
          });
        }
      }).catch(() => {});
    });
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
    const dayNumOnly = String(d.getDate()).padStart(2, "0");
    const monthShort = d.toLocaleDateString("id-ID", { month: "short" });
    return { dayName, dayNum, dayNumOnly, monthShort };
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
      s = s.replace(/`(.+?)`/g, '<code class="mono" style="background:var(--bg-subtle);padding:2px 5px;font-size:0.88em;">$1</code>');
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
        out += `<svg width="${size}" height="${size}" viewBox="0 0 24 24"><defs><linearGradient id="hs-${i}-${size}"><stop offset="50%" stop-color="currentColor"/><stop offset="50%" stop-color="#2E2B24"/></linearGradient></defs><path fill="url(#hs-${i}-${size})" d="M12 2l3.09 6.26L22 9.27l-5 4.87L18.18 22 12 18.56 5.82 22 7 14.14l-5-4.87 6.91-1.01L12 2z"/></svg>`;
      } else {
        out += `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="#2E2B24"><path d="M12 2l3.09 6.26L22 9.27l-5 4.87L18.18 22 12 18.56 5.82 22 7 14.14l-5-4.87 6.91-1.01L12 2z"/></svg>`;
      }
    }
    out += `</span>`;
    return out;
  }

  function brandBadge(brandCode) {
    const b = S.getBrand(brandCode) || { name: brandCode, accentHex: "#D8D4CC" };
    return `<span class="brand-inline"><span class="brand-dot" style="background:${b.accentHex}"></span>${esc(b.name)}</span>`;
  }

  // ---- Toast (3s duration, auto-clear when modal opens) ----
  let toastTimer = null;
  function clearToast() {
    clearTimeout(toastTimer);
    const el = document.getElementById("toast");
    if (el) el.classList.add("hidden");
  }
  function showToast(msg) {
    const el = document.getElementById("toast");
    el.textContent = msg;
    el.classList.remove("hidden");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => el.classList.add("hidden"), 3000);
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
    if (lenisInstance) lenisInstance.scrollTo(0, { immediate: true });
    else window.scrollTo({ top: 0, behavior: "instant" });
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
    clearToast();
    const backdrop = document.getElementById("generic-modal");
    const box = document.getElementById("generic-modal-box");
    box.style.maxWidth = `${maxWidth}px`;
    box.innerHTML = html;
    backdrop.classList.remove("hidden");
    hydrateLivePosters(box);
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

      <div class="card" style="padding:14px 16px;background:var(--bg-elevated);font-size:13.5px;margin-bottom:18px;border-color:var(--border-hairline);">
        <div style="display:flex;align-items:center;gap:8px;margin-bottom:6px;">
          <span class="demo-dot ${T.isLive() ? "live" : ""}"></span>
          <strong class="mono" style="font-size:11.5px;letter-spacing:0.08em;color:var(--text-primary);">STATUS: ${mode === "proxy" ? "LIVE (NETLIFY PROXY)" : mode === "byok" ? "LIVE (KEY LOKAL)" : "FALLBACK DUMMY"}</strong>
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
        <div id="tmdb-test-err" style="display:none;color:var(--danger);font-size:13px;font-weight:500;"></div>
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
          <div class="meta-gold">Trailer Resmi</div>
          <h3 class="display" style="font-size:32px;font-weight:800;text-transform:uppercase;line-height:0.95;margin-top:4px;">${esc(title)}</h3>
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

  // ---- Floating Demo Dock & Floating Glass Pill Navigation ----
  function renderChrome(route) {
    const state = S.loadState();
    const user = S.getCurrentUser(state);
    const cities = S.getCities();
    const tmdbMode = T.getMode();
    const tmdbLabel =
      tmdbMode === "proxy" ? "TMDB Live (Proxy)" :
      tmdbMode === "byok" ? "TMDB Live (Lokal)" :
      "TMDB Fallback (Hubungkan)";
    const roleShort = !user ? "Guest" : user.role === "ADMIN" ? "Admin" : user.role === "REVIEWER" ? "Reviewer" : "Member";
    const soundOn = GL && GL.foley ? GL.foley.isEnabled() : false;

    const oldDock = document.getElementById("demo-ribbon");
    if (oldDock) oldDock.innerHTML = "";

    const demoInlineHtml = `
      <div class="demo-dock-inline" id="demo-dock-desktop">
        <button type="button" class="demo-dock-trigger" id="demo-dock-toggle" aria-expanded="false">
          <span class="demo-dot ${T.isLive() ? "live" : ""}"></span>
          <span>DEMO · ${esc(roleShort)}</span>
        </button>
        <div class="demo-popover hidden" id="demo-popover" role="region" aria-label="Pengaturan Demo">
          <div style="display:flex;justify-content:space-between;align-items:center;">
            <span class="meta" style="font-size:11px;">Mode Demo · LocalStorage</span>
            <button type="button" class="btn-ghost" id="demo-popover-close" style="padding:2px;"><i data-lucide="x" class="icon-14"></i></button>
          </div>
          <div class="demo-popover-row">
            <div class="text-muted" style="font-size:11px;">Akun aktif</div>
            <div class="demo-role-list">
              <button type="button" class="demo-role-btn ${user?.id === "u-member" ? "active" : ""}" data-switch-user="u-member">Member</button>
              <button type="button" class="demo-role-btn ${user?.id === "u-reviewer" ? "active" : ""}" data-switch-user="u-reviewer">Reviewer</button>
              <button type="button" class="demo-role-btn ${user?.id === "u-admin" ? "active" : ""}" data-switch-user="u-admin">Admin</button>
              <button type="button" class="demo-role-btn ${!user ? "active" : ""}" data-switch-user="">Guest</button>
            </div>
          </div>
          <div class="demo-popover-row">
            <button type="button" class="demo-util-btn" id="btn-tmdb-settings">
              <span style="display:inline-flex;align-items:center;gap:7px;"><span class="demo-dot ${T.isLive() ? "live" : ""}"></span>${tmdbLabel}</span>
              <i data-lucide="arrow-right" class="icon-14"></i>
            </button>
            <button type="button" class="demo-util-btn danger" id="btn-reset-demo">
              <span>Reset data demo</span>
              <i data-lucide="rotate-ccw" class="icon-14"></i>
            </button>
          </div>
        </div>
      </div>
    `;

    // Floating Glass Pill Navigation (Capture Flip state if dock already exists)
    const prevPillBg = document.querySelector("#nav-pill-dock .nav-pill-active-bg");
    const flipState = prevPillBg && window.Flip && !prefersReducedMotion ? window.Flip.getState(prevPillBg) : null;

    const isEd = route.path.startsWith("/editorial");
    const isMov = route.path.startsWith("/movies");
    const isTix = route.path.startsWith("/tickets");
    const canStudio = user && (user.role === "REVIEWER" || user.role === "ADMIN");

    const nav = document.getElementById("navbar");
    nav.innerHTML = `
      <div class="floating-nav-inner">
        <a href="/" data-link class="nav-brand-pill" aria-label="Beranda nontonweh">
          <span class="wordmark">nontonweh<span class="wordmark-dot" aria-hidden="true"></span></span>
        </a>

        <nav class="glass-pill-dock" id="nav-pill-dock" aria-label="Utama">
          <a href="/editorial" data-link class="nav-pill-item ${isEd ? "active" : ""}">
            ${isEd ? `<span class="nav-pill-active-bg" data-flip-id="nav-pill"></span>` : ""}
            <span>Editorial</span>
          </a>
          <a href="/movies" data-link class="nav-pill-item ${isMov ? "active" : ""}">
            ${isMov ? `<span class="nav-pill-active-bg" data-flip-id="nav-pill"></span>` : ""}
            <span>Film</span>
          </a>
          <a href="/tickets" data-link class="nav-pill-item ${isTix ? "active" : ""}">
            ${isTix ? `<span class="nav-pill-active-bg" data-flip-id="nav-pill"></span>` : ""}
            <span>Tiket</span>
          </a>
          <span class="nav-pill-sep" aria-hidden="true"></span>
          <button type="button" class="nav-pill-item" id="open-search-btn" title="Cari cepat (Cmd+K)">
            <i data-lucide="search" class="icon-14"></i>
            <span class="mono" style="font-size:11px;opacity:0.75;">⌘K</span>
          </button>
        </nav>

        <div class="nav-right-cluster">
          ${demoInlineHtml}
          <div class="nav-right-pill">
          <label aria-label="Pilih kota">
            <select id="nav-city-select" class="city-select-plain">
              ${cities.map((c) => `<option value="${esc(c)}" ${c === state.selectedCity ? "selected" : ""}>${esc(c)}</option>`).join("")}
            </select>
          </label>

          <button type="button" class="nav-icon-circle ${soundOn ? "active" : ""}" id="btn-foley-toggle" title="${soundOn ? "Matikan audio foley" : "Nyalakan audio foley"}">
            <i data-lucide="${soundOn ? "volume-2" : "volume-x"}" class="icon-14"></i>
          </button>

          ${user ? `
            <div class="user-dropdown-wrap">
              <button type="button" class="avatar-btn" id="user-menu-btn" aria-label="Menu akun">${esc(user.name.charAt(0).toUpperCase())}</button>
              <div class="user-dropdown hidden" id="user-dropdown">
                <div class="user-dropdown-header">
                  <div style="font-weight:600;">${esc(user.name)}</div>
                  <div class="text-secondary" style="font-size:12.5px;overflow:hidden;text-overflow:ellipsis;">${esc(user.email)}</div>
                  <div class="meta-gold" style="margin-top:4px;font-size:11.5px;">${esc(user.role)}</div>
                </div>
                <a href="/u/${esc(user.username)}" data-link class="user-dropdown-item">Profil &amp; Diary</a>
                <a href="/tickets/my-tickets" data-link class="user-dropdown-item">Tiket saya</a>
                ${canStudio ? `<a href="/studio/articles" data-link class="user-dropdown-item" style="color:var(--gold-bright);font-weight:600;">Studio Reviewer</a>` : ""}
                <div class="dropdown-mobile-demo">
                  <div class="text-muted" style="font-size:11px;padding:0 8px 6px;">Mode Demo · Ganti Akun</div>
                  <div style="display:flex;flex-wrap:wrap;gap:10px;padding:0 8px 8px;">
                    <button type="button" class="demo-role-btn ${user?.id === "u-member" ? "active" : ""}" data-mob-switch="u-member">Member</button>
                    <button type="button" class="demo-role-btn ${user?.id === "u-reviewer" ? "active" : ""}" data-mob-switch="u-reviewer">Reviewer</button>
                    <button type="button" class="demo-role-btn ${user?.id === "u-admin" ? "active" : ""}" data-mob-switch="u-admin">Admin</button>
                    <button type="button" class="demo-role-btn" data-mob-switch="">Guest</button>
                  </div>
                  <button type="button" class="user-dropdown-item" id="mob-tmdb-btn" style="font-size:12.5px;"><span>TMDB Settings</span><span class="demo-dot ${T.isLive() ? "live" : ""}"></span></button>
                  <button type="button" class="user-dropdown-item" id="mob-reset-btn" style="font-size:12.5px;color:var(--danger);"><span>Reset Data Demo</span><i data-lucide="rotate-ccw" class="icon-14"></i></button>
                </div>
                <button type="button" class="user-dropdown-item" id="nav-logout-btn" style="border-top:1px solid var(--line);margin-top:6px;padding-top:10px;color:var(--text-secondary);">Keluar</button>
              </div>
            </div>
          ` : `
            <a href="/auth/login" data-link class="nav-pill-item" style="padding:5px 12px;color:var(--gold-bright);">Masuk</a>
          `}
          </div>
        </div>
      </div>
    `;

    const dockToggle = document.getElementById("demo-dock-toggle");
    const dockPopover = document.getElementById("demo-popover");
    if (dockToggle && dockPopover) {
      dockToggle.addEventListener("click", (e) => {
        e.stopPropagation();
        const willOpen = dockPopover.classList.contains("hidden");
        dockPopover.classList.toggle("hidden");
        dockToggle.setAttribute("aria-expanded", String(willOpen));
      });
      document.getElementById("demo-popover-close")?.addEventListener("click", () => {
        dockPopover.classList.add("hidden");
        dockToggle.setAttribute("aria-expanded", "false");
      });
      dockPopover.addEventListener("click", (e) => e.stopPropagation());
      document.addEventListener("click", () => {
        dockPopover.classList.add("hidden");
        dockToggle.setAttribute("aria-expanded", "false");
      });
      document.getElementById("btn-tmdb-settings")?.addEventListener("click", () => {
        dockPopover.classList.add("hidden");
        openTmdbModal();
      });
      dockPopover.querySelectorAll("[data-switch-user]").forEach((btn) => {
        btn.addEventListener("click", () => {
          const id = btn.getAttribute("data-switch-user");
          S.switchUser(id || null);
          const u = S.getCurrentUser();
          showToast(u ? `Masuk sebagai ${u.name} (${u.role})` : "Beralih ke mode Tamu (Guest)");
          render();
        });
      });
      document.getElementById("btn-reset-demo")?.addEventListener("click", () => {
        if (confirm("Kembalikan semua data (artikel, ulasan, komentar, tiket) ke kondisi awal demo?")) {
          S.resetDemo();
          showToast("Data demo berhasil dikembalikan ke awal.");
          navigate("/");
        }
      });
    }

    const mobNav = document.getElementById("mobile-bottom-nav");
    if (mobNav) {
      mobNav.innerHTML = `
        <a href="/editorial" data-link class="mobile-tab-btn ${isEd ? "active" : ""}">
          <i data-lucide="book-open" class="icon-18"></i><span>Editorial</span>
        </a>
        <a href="/movies" data-link class="mobile-tab-btn ${isMov ? "active" : ""}">
          <i data-lucide="film" class="icon-18"></i><span>Film</span>
        </a>
        <a href="/tickets" data-link class="mobile-tab-btn ${isTix ? "active" : ""}">
          <i data-lucide="ticket" class="icon-18"></i><span>Tiket</span>
        </a>
        <button type="button" class="mobile-tab-btn" id="open-search-mobile">
          <i data-lucide="search" class="icon-18"></i><span>Cari</span>
        </button>
      `;
    }

    if (flipState && window.Flip) {
      const nextPillBg = document.querySelector("#nav-pill-dock .nav-pill-active-bg");
      if (nextPillBg) {
        window.Flip.from(flipState, { targets: nextPillBg, duration: 0.42, ease: "power3.out" });
      }
    }

    const mobSearch = document.getElementById("open-search-mobile");
    if (mobSearch) mobSearch.addEventListener("click", openSearchModal);
    nav.querySelectorAll("[data-mob-switch]").forEach((b) => {
      b.addEventListener("click", () => {
        const id = b.getAttribute("data-mob-switch");
        S.switchUser(id || null);
        const u = S.getCurrentUser();
        showToast(u ? `Masuk sebagai ${u.name}` : "Beralih ke mode Tamu");
        render();
      });
    });
    const mobTmdb = document.getElementById("mob-tmdb-btn");
    if (mobTmdb) mobTmdb.addEventListener("click", () => { document.getElementById("user-dropdown")?.classList.add("hidden"); openTmdbModal(); });
    const mobReset = document.getElementById("mob-reset-btn");
    if (mobReset) mobReset.addEventListener("click", () => {
      if (confirm("Kembalikan semua data demo ke kondisi awal?")) {
        S.resetDemo();
        showToast("Data demo dikembalikan ke awal.");
        navigate("/");
      }
    });
    const foleyBtn = document.getElementById("btn-foley-toggle");
    if (foleyBtn && GL && GL.foley) {
      foleyBtn.addEventListener("click", () => {
        const next = GL.foley.toggle();
        showToast(next ? "Micro-foley audio aktif." : "Micro-foley audio dimatikan.");
        renderChrome(getRoute());
      });
    }

    refreshIcons();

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

  // ---- Command Palette (Cmd+K — Structured 1-Column Groups + Keyboard Nav) ----
  let searchDebounce = null;
  let searchToken = 0;
  let cmdActiveIdx = 0;

  function openSearchModal() {
    clearToast();
    const modal = document.getElementById("search-modal");
    const input = document.getElementById("global-search-input");
    modal.classList.remove("hidden");
    input.value = "";
    cmdActiveIdx = 0;
    renderSearchResults("");
    setTimeout(() => input.focus(), 30);
  }

  function closeSearchModal() {
    document.getElementById("search-modal").classList.add("hidden");
  }

  function updateCmdHighlight() {
    const rows = Array.from(document.querySelectorAll("#global-search-results .cmd-row"));
    if (!rows.length) return;
    cmdActiveIdx = Math.max(0, Math.min(cmdActiveIdx, rows.length - 1));
    rows.forEach((r, i) => r.classList.toggle("kb-active", i === cmdActiveIdx));
    rows[cmdActiveIdx]?.scrollIntoView({ block: "nearest" });
  }

  function renderSearchResults(q) {
    const box = document.getElementById("global-search-results");
    const query = q.trim();
    const ql = query.toLowerCase();
    const state = S.loadState();
    const user = S.getCurrentUser(state);
    const myTok = ++searchToken;

    const navItems = [
      { label: "Beranda", href: "/", icon: "home" },
      { label: "Jurnal & Editorial", href: "/editorial", icon: "book-open" },
      { label: "Arsip Film", href: "/movies", icon: "film" },
      { label: "Jadwal & Tiket", href: "/tickets", icon: "ticket" },
      { label: "Tiket Saya", href: "/tickets/my-tickets", icon: "qr-code" },
    ].filter((x) => !ql || x.label.toLowerCase().includes(ql));

    const matchedArticles = state.articles.filter((a) =>
      a.status === "PUBLISHED" && (!ql || a.title.toLowerCase().includes(ql) || a.excerpt.toLowerCase().includes(ql))
    ).slice(0, 3);

    const matchedCinemas = D.CINEMAS.filter((c) =>
      !ql ? c.city === state.selectedCity : (c.name.toLowerCase().includes(ql) || c.city.toLowerCase().includes(ql))
    ).slice(0, 3);

    const cmdItems = [
      { label: "Pengaturan TMDB API", action: "tmdb", icon: "sliders-horizontal" },
      ...(user ? [{ label: `Profil ${user.name}`, href: `/u/${user.username}`, icon: "user" }] : [{ label: "Masuk Akun", href: "/auth/login", icon: "log-in" }]),
    ].filter((x) => !ql || x.label.toLowerCase().includes(ql));

    function draw(movies, isSearchingLive = false) {
      if (myTok !== searchToken) return;
      const groups = [];

      if (navItems.length && !ql) {
        groups.push(`
          <div class="cmd-group-label">Navigasi</div>
          ${navItems.map((n) => `
            <a href="${n.href}" data-link class="cmd-row">
              <span style="display:inline-flex;align-items:center;gap:10px;"><i data-lucide="${n.icon}" class="icon-14 text-secondary"></i><span>${esc(n.label)}</span></span>
              <i data-lucide="arrow-right" class="icon-14 text-muted"></i>
            </a>
          `).join("")}
        `);
      }

      if (movies.length || isSearchingLive) {
        groups.push(`
          <div class="cmd-group-label" style="display:flex;justify-content:space-between;">
            <span>Film</span>
            ${isSearchingLive ? `<span class="mono" style="text-transform:none;">Mencari...</span>` : ""}
          </div>
          ${movies.slice(0, 5).map((m) => `
            <a href="/movies/${m.tmdbId}" data-link class="cmd-row">
              <span style="display:inline-flex;align-items:center;gap:10px;min-width:0;">
                <img src="${m.posterUrl}" data-hydrate-poster="${m.tmdbId}" alt="" style="width:26px;height:38px;object-fit:cover;flex-shrink:0;" />
                <span style="white-space:nowrap;overflow:hidden;text-overflow:ellipsis;font-weight:500;">${esc(m.title)}</span>
              </span>
              <span class="mono text-secondary" style="font-size:12px;flex-shrink:0;">${esc((m.releaseDate || "").slice(0, 4) || "—")} · ${Number(m.tmdbRating || 0).toFixed(1)}</span>
            </a>
          `).join("")}
        `);
      }

      if (matchedArticles.length) {
        groups.push(`
          <div class="cmd-group-label">Jurnal</div>
          ${matchedArticles.map((a) => `
            <a href="/editorial/${esc(a.slug)}" data-link class="cmd-row">
              <span style="display:inline-flex;align-items:center;gap:10px;min-width:0;">
                <i data-lucide="book-open" class="icon-14 text-secondary"></i>
                <span style="white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">${esc(a.title)}</span>
              </span>
              ${a.editorialScore ? `<span class="mono text-gold-bright" style="font-size:12px;flex-shrink:0;">${a.editorialScore.toFixed(1)}</span>` : ""}
            </a>
          `).join("")}
        `);
      }

      if (matchedCinemas.length) {
        groups.push(`
          <div class="cmd-group-label">Bioskop</div>
          ${matchedCinemas.map((c) => `
            <a href="/tickets" data-link class="cmd-row" data-cmd-city="${esc(c.city)}">
              <span style="display:inline-flex;align-items:center;gap:10px;min-width:0;">
                <i data-lucide="map-pin" class="icon-14 text-secondary"></i>
                <span style="white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">${esc(c.name)}</span>
              </span>
              <span class="text-muted" style="font-size:12px;flex-shrink:0;">${esc(c.city)}</span>
            </a>
          `).join("")}
        `);
      }

      if (cmdItems.length) {
        groups.push(`
          <div class="cmd-group-label">Perintah</div>
          ${cmdItems.map((c) => c.href ? `
            <a href="${c.href}" data-link class="cmd-row">
              <span style="display:inline-flex;align-items:center;gap:10px;"><i data-lucide="${c.icon}" class="icon-14 text-secondary"></i><span>${esc(c.label)}</span></span>
              <i data-lucide="arrow-right" class="icon-14 text-muted"></i>
            </a>
          ` : `
            <button type="button" class="cmd-row" data-cmd-action="${c.action}">
              <span style="display:inline-flex;align-items:center;gap:10px;"><i data-lucide="${c.icon}" class="icon-14 text-secondary"></i><span>${esc(c.label)}</span></span>
              <i data-lucide="terminal" class="icon-14 text-muted"></i>
            </button>
          `).join("")}
        `);
      }

      if (!groups.length) {
        box.innerHTML = `<p class="text-secondary" style="padding:24px 12px;text-align:center;">Tidak ditemukan hasil untuk "<strong>${esc(query)}</strong>".</p>`;
        return;
      }

      box.innerHTML = groups.join("");
      refreshIcons();
      hydrateLivePosters(box);
      cmdActiveIdx = 0;
      updateCmdHighlight();

      box.querySelectorAll(".cmd-row").forEach((el) => {
        el.addEventListener("click", () => {
          const cCity = el.getAttribute("data-cmd-city");
          if (cCity) S.setSelectedCity(cCity);
          const act = el.getAttribute("data-cmd-action");
          closeSearchModal();
          if (act === "tmdb") openTmdbModal();
        });
      });
    }

    if (!query) {
      const liveIds = T.getLiveNowPlayingIds();
      const quickMovies = liveIds
        ? liveIds.slice(0, 4).map((id) => S.getMovie(id)).filter(Boolean)
        : D.MOVIES.slice(0, 4);
      draw(quickMovies, false);
      return;
    }

    if (T.isLive()) {
      const cachedMatches = T.getAllCachedMovies().filter((m) => m.title.toLowerCase().includes(ql)).slice(0, 4);
      draw(cachedMatches, true);
      clearTimeout(searchDebounce);
      searchDebounce = setTimeout(async () => {
        const res = await T.searchMovies(query, 1, 0);
        draw(res.results, false);
      }, 280);
    } else {
      const localMatches = D.MOVIES.filter((m) =>
        m.title.toLowerCase().includes(ql) ||
        (m.director || "").toLowerCase().includes(ql) ||
        m.genres.some((g) => g.name.toLowerCase().includes(ql))
      );
      draw(localMatches, false);
    }
  }

  document.getElementById("global-search-input").addEventListener("input", (e) => renderSearchResults(e.target.value));
  document.getElementById("global-search-input").addEventListener("keydown", (e) => {
    const rows = Array.from(document.querySelectorAll("#global-search-results .cmd-row"));
    if (!rows.length) return;
    if (e.key === "ArrowDown") { e.preventDefault(); cmdActiveIdx = (cmdActiveIdx + 1) % rows.length; updateCmdHighlight(); }
    else if (e.key === "ArrowUp") { e.preventDefault(); cmdActiveIdx = (cmdActiveIdx - 1 + rows.length) % rows.length; updateCmdHighlight(); }
    else if (e.key === "Enter") { e.preventDefault(); rows[cmdActiveIdx]?.click(); }
  });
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

  // ---- Shared: Review Composer Modal (Clean, Mini Poster + Concise Rating Label) ----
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
          ? `<svg width="26" height="26" viewBox="0 0 24 24" fill="var(--rating-star)"><path d="M12 2l3.09 6.26L22 9.27l-5 4.87L18.18 22 12 18.56 5.82 22 7 14.14l-5-4.87 6.91-1.01L12 2z"/></svg>`
          : fillType === "half"
          ? `<svg width="26" height="26" viewBox="0 0 24 24"><defs><linearGradient id="pk-${i}"><stop offset="50%" stop-color="var(--rating-star)"/><stop offset="50%" stop-color="#2E2B24"/></linearGradient></defs><path fill="url(#pk-${i})" d="M12 2l3.09 6.26L22 9.27l-5 4.87L18.18 22 12 18.56 5.82 22 7 14.14l-5-4.87 6.91-1.01L12 2z"/></svg>`
          : `<svg width="26" height="26" viewBox="0 0 24 24" fill="#2E2B24"><path d="M12 2l3.09 6.26L22 9.27l-5 4.87L18.18 22 12 18.56 5.82 22 7 14.14l-5-4.87 6.91-1.01L12 2z"/></svg>`;
        out += `
          <span class="star-cell">
            <button type="button" class="star-half-btn left" data-rate="${i - 0.5}" aria-label="${i - 0.5} bintang"></button>
            <button type="button" class="star-half-btn right" data-rate="${i}" aria-label="${i} bintang"></button>
            ${icon}
          </span>
        `;
      }
      return out;
    }

    openGenericModal(`
      <div style="display:flex;justify-content:space-between;align-items:flex-start;gap:14px;margin-bottom:20px;">
        <div style="display:flex;gap:14px;align-items:center;min-width:0;">
          <img src="${movie.posterUrl}" data-hydrate-poster="${movie.tmdbId}" alt="" style="width:46px;height:68px;object-fit:cover;flex-shrink:0;" />
          <div style="min-width:0;">
            <div class="meta">${existingReview ? "Sunting catatan" : "Catat & ulas film"}</div>
            <h2 class="serif-display" style="font-size:28px;margin-top:3px;line-height:1.05;">${esc(movie.title)}</h2>
          </div>
        </div>
        <button type="button" class="btn btn-ghost btn-sm" id="rev-modal-close" aria-label="Tutup"><i data-lucide="x" class="icon-16"></i></button>
      </div>
      <form id="review-composer-form" style="display:grid;gap:16px;">
        <div>
          <label class="label">Rating</label>
          <div style="display:flex;flex-wrap:wrap;align-items:center;gap:12px;">
            <div class="star-picker" id="rev-star-picker">${renderPickerStars(currentRating)}</div>
            <span class="mono" id="rev-rating-label" style="font-size:14px;font-weight:600;color:var(--gold-bright);">${currentRating.toFixed(1)} · ${ratingMoodLabel(currentRating)}</span>
          </div>
        </div>
        <div style="display:grid;grid-template-columns:1fr auto;gap:12px;align-items:end;">
          <div>
            <label class="label" for="rev-watched-date">Tanggal Menonton</label>
            <input id="rev-watched-date" type="date" class="field" value="${esc(existingReview ? existingReview.watchedDate : D.dateKeyOffset(0))}" required />
          </div>
          <label style="display:flex;align-items:center;gap:8px;padding-bottom:10px;cursor:pointer;font-size:14px;">
            <input type="checkbox" id="rev-rewatch" ${existingReview?.isRewatch ? "checked" : ""} style="accent-color:var(--gold);" />
            <span>Tonton ulang</span>
          </label>
        </div>
        <div>
          <label class="label" for="rev-body">Ulasan Singkat (opsional)</label>
          <textarea id="rev-body" rows="4" class="field" placeholder="Apa yang paling membekas setelah lampu studio menyala?">${esc(existingReview ? existingReview.body : "")}</textarea>
        </div>
        <label style="display:flex;align-items:center;gap:8px;cursor:pointer;font-size:13.5px;color:var(--text-secondary);">
          <input type="checkbox" id="rev-spoiler" ${existingReview?.containsSpoilers ? "checked" : ""} style="accent-color:var(--gold);" />
          <span>Mengandung spoiler (diburkan untuk pembaca lain)</span>
        </label>
        <div style="display:flex;justify-content:flex-end;gap:10px;padding-top:8px;">
          <button type="button" class="btn btn-outline" id="rev-cancel-btn">Batal</button>
          <button type="submit" class="btn btn-primary">${existingReview ? "Simpan Perubahan" : "Simpan Catatan"}</button>
        </div>
      </form>
    `);

    refreshIcons();
    const picker = document.getElementById("rev-star-picker");
    const label = document.getElementById("rev-rating-label");
    function bindPicker() {
      picker.querySelectorAll("[data-rate]").forEach((b) => {
        b.addEventListener("click", () => {
          currentRating = Number(b.getAttribute("data-rate"));
          picker.innerHTML = renderPickerStars(currentRating);
          label.textContent = `${currentRating.toFixed(1)} · ${ratingMoodLabel(currentRating)}`;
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

  // ---- Shared: Clean Obsidian E-Ticket Modal (+ Live Poster Hydration + PNG Export) ----
  function openETicketModal(booking) {
    const movie = S.getMovie(booking.movieTmdbId, booking.movieSnapshot);
    const cinema = S.getCinema(booking.cinemaId);
    const studio = S.getStudio(booking.studioId);
    const qrSvg = QR.toSvg(booking.qrPayload || `NONTONWEH|${booking.bookingCode}`, 176);

    openGenericModal(`
      <div id="ticket-print-area">
        <div class="eticket" id="eticket-capture-node">
          <div class="eticket-top">
            <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;margin-bottom:18px;">
              <span class="wordmark" style="font-size:18px;">nontonweh<span class="wordmark-dot" aria-hidden="true"></span></span>
              <span class="eticket-status-pill">Screening Pass</span>
            </div>
            <div style="display:flex;gap:14px;align-items:center;">
              <img id="eticket-poster-img" src="${movie?.posterUrl || "/assets/poster-fallback.svg"}" data-hydrate-poster="${booking.movieTmdbId}" crossorigin="anonymous" alt="" style="width:58px;height:86px;object-fit:cover;flex-shrink:0;" />
              <div>
                <h3 class="serif-display" style="font-size:28px;line-height:1;">${esc(movie?.title || "Film")}</h3>
                <div class="text-secondary" style="font-size:13px;margin-top:6px;">${esc(cinema?.name || "")}</div>
                <div class="mono" style="font-size:12px;color:var(--gold-bright);margin-top:3px;">${esc(formatStudioLabel(studio))}</div>
              </div>
            </div>
            <div style="display:grid;grid-template-columns:repeat(3,1fr);gap:10px;margin-top:18px;padding-top:14px;border-top:1px solid var(--line);">
              <div>
                <div class="text-muted" style="font-size:11px;">Tanggal</div>
                <div class="mono" style="font-size:12.5px;margin-top:3px;color:var(--text-primary);">${esc(formatDateID(booking.dateKey, true))}</div>
              </div>
              <div>
                <div class="text-muted" style="font-size:11px;">Jam</div>
                <div class="mono" style="font-size:13px;font-weight:600;margin-top:3px;color:var(--text-primary);">${esc(booking.timeStr)} WIB</div>
              </div>
              <div>
                <div class="text-muted" style="font-size:11px;">Kursi (${booking.seatCount})</div>
                <div class="mono" style="font-size:13px;font-weight:600;margin-top:3px;color:var(--gold-bright);">${esc(booking.seats.join(", "))}</div>
              </div>
            </div>
          </div>

          <img src="/assets/ticket-perforation.svg" alt="" class="eticket-perf-svg" />

          <div class="eticket-bottom">
            <div class="qr-frame">
              ${qrSvg}
            </div>
            <div class="eticket-code">${esc(booking.bookingCode)}</div>
            <div class="text-secondary" style="font-size:12.5px;margin-top:6px;">Tunjukkan QR di gerbang studio · ${esc(booking.paymentMethod || "QRIS")} · <span class="mono nowrap">${formatRupiah(booking.totalAmountIdr)}</span></div>
          </div>
        </div>
      </div>
      <div class="no-print" style="display:flex;flex-wrap:wrap;justify-content:center;gap:10px;margin-top:18px;">
        <button type="button" class="btn btn-primary btn-sm" id="btn-download-png"><i data-lucide="download" class="icon-14"></i>Unduh Pass (.PNG)</button>
        <button type="button" class="btn btn-outline btn-sm" id="btn-print-ticket"><i data-lucide="printer" class="icon-14"></i>Cetak</button>
        <button type="button" class="btn btn-ghost btn-sm" id="btn-close-ticket">Tutup</button>
      </div>
    `, 430);

    refreshIcons();
    document.getElementById("btn-print-ticket").addEventListener("click", () => window.print());
    document.getElementById("btn-close-ticket").addEventListener("click", closeGenericModal);
    document.getElementById("btn-download-png").addEventListener("click", async () => {
      const node = document.getElementById("eticket-capture-node");
      if (!node || !window.htmlToImage) return showToast("Fitur unduh PNG sedang memuat.");
      try {
        showToast("Menyiapkan Screening Pass PNG...");
        // Inline external poster to dataURL first so CORS never blanks the poster in PNG export
        const posterImg = document.getElementById("eticket-poster-img");
        if (posterImg && posterImg.src && posterImg.src.startsWith("http")) {
          try {
            const resp = await fetch(posterImg.src, { mode: "cors" });
            if (resp.ok) {
              const blob = await resp.blob();
              const dataUri = await new Promise((resolve) => {
                const fr = new FileReader();
                fr.onloadend = () => resolve(fr.result);
                fr.readAsDataURL(blob);
              });
              if (dataUri) posterImg.src = dataUri;
            }
          } catch {}
        }
        const dataUrl = await window.htmlToImage.toPng(node, { pixelRatio: 2, cacheBust: true, skipFonts: true });
        const link = document.createElement("a");
        link.download = `nontonweh-pass-${booking.bookingCode}.png`;
        link.href = dataUrl;
        link.click();
        if (GL && GL.foley) GL.foley.play("confirm");
        showToast("Screening Pass berhasil diunduh.");
      } catch {
        showToast("Gunakan tombol Cetak / Simpan PDF bila gambar eksternal dibatasi browser.");
      }
    });
  }

  // ---- Shared: Live Split Master-Detail Desk (/tickets) & Movie Detail Matrix ----
  function renderShowtimeMatrix(container, opts) {
    const allShowtimes = S.getShowtimes();
    const cities = S.getCities();
    const fixedTmdbId = opts.fixedTmdbId || null;

    let city = opts.city || S.loadState().selectedCity;
    const todayKey = D.dateKeyOffset(0);
    const tomorrowKey = D.dateKeyOffset(1);
    let dateKey = opts.dateKey || todayKey;
    let brandFilter = opts.brand || "ALL";
    let classFilter = opts.studioClass || "ALL";
    let onlyOpen = false;
    let selectedTmdbId = null;
    let autoAdvancedNotice = false;

    const dates = Array.from({ length: 7 }, (_, i) => D.dateKeyOffset(i));

    // If initial date is Today and 0 showtimes remain open in this city, auto-select Besok without overriding manual clicks later
    if (!opts.dateKey && dateKey === todayKey) {
      const initCityIds = new Set(D.CINEMAS.filter((c) => c.city === city).map((c) => c.id));
      const nowInit = Date.now();
      const anyOpenToday = allShowtimes.some((sh) =>
        initCityIds.has(sh.cinemaId) &&
        sh.dateKey === todayKey &&
        (!fixedTmdbId || sh.tmdbId === fixedTmdbId) &&
        new Date(sh.startsAt).getTime() >= nowInit
      );
      if (!anyOpenToday) {
        dateKey = tomorrowKey;
        autoAdvancedNotice = true;
      }
    }

    function renderVenuesHtml(byCinema, now) {
      // Pick only 1 overall nearest upcoming showtime across all venues/studios so rows stay compact
      let nearestShowId = null;
      let nearestTs = Infinity;
      byCinema.forEach((byClass) => {
        byClass.forEach((shows) => {
          shows.forEach((sh) => {
            const ts = new Date(sh.startsAt).getTime();
            if (ts >= now.getTime() && ts < nearestTs) {
              nearestTs = ts;
              nearestShowId = sh.id;
            }
          });
        });
      });

      let cinemasHtml = "";
      byCinema.forEach((byClass, cinemaId) => {
        const cinema = S.getCinema(cinemaId);
        let rowsHtml = "";
        byClass.forEach((shows, studioClass) => {
          shows.sort((a, b) => a.timeStr.localeCompare(b.timeStr));
          const price = shows[0].priceIdr;
          rowsHtml += `
            <div class="stage-studio-row">
              <div>
                <div style="font-size:13.5px;font-weight:600;color:var(--text-primary);">${esc(CLASS_LABEL[studioClass] || studioClass)}</div>
                <div class="tabular nowrap" style="font-size:13px;color:var(--text-price);margin-top:2px;">${formatRupiah(price)}</div>
              </div>
              <div class="timetable-times">
                ${shows.map((sh) => {
                  const isPast = new Date(sh.startsAt).getTime() < now.getTime();
                  const isNearest = sh.id === nearestShowId;
                  return `
                    <button type="button" class="showtime-btn ${isNearest ? "next-up" : ""}" data-showtime="${esc(sh.id)}" ${isPast ? "disabled title='Sudah lewat'" : isNearest ? "title='Jam tayang terdekat'" : ""}>
                      ${isNearest ? `<span class="micro-gold-dot" style="margin-right:6px;vertical-align:middle;" aria-hidden="true"></span>` : ""}${esc(sh.timeStr)}
                    </button>
                  `;
                }).join("")}
              </div>
            </div>
          `;
        });
        cinemasHtml += `
          <div class="stage-venue">
            <div style="display:flex;align-items:center;gap:10px;flex-wrap:wrap;">
              ${brandBadge(cinema.brandCode)}
              <strong style="font-size:15.5px;color:var(--text-primary);font-weight:600;">${esc(cinema.name)}</strong>
            </div>
            <div class="text-secondary" style="font-size:13px;margin-top:3px;">${esc(cinema.address)}</div>
            ${rowsHtml}
          </div>
        `;
      });
      return cinemasHtml;
    }

    function paint() {
      const prevDateLine = container.querySelector(".date-flip-line");
      const dateFlipState = prevDateLine && window.Flip && !prefersReducedMotion ? window.Flip.getState(prevDateLine) : null;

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

      const movieEntries = Array.from(byMovie.entries()).map(([tmdbId, byCinema]) => {
        let openCount = 0;
        byCinema.forEach((byClass) => {
          byClass.forEach((shows) => {
            openCount += shows.filter((sh) => new Date(sh.startsAt).getTime() >= now.getTime()).length;
          });
        });
        return { tmdbId, byCinema, openCount, hasUpcoming: openCount > 0 };
      });
      movieEntries.sort((a, b) => Number(b.hasUpcoming) - Number(a.hasUpcoming) || b.openCount - a.openCount);

      const visibleEntries = onlyOpen ? movieEntries.filter((e) => e.hasUpcoming) : movieEntries;

      if (!selectedTmdbId || !visibleEntries.some((e) => e.tmdbId === selectedTmdbId)) {
        selectedTmdbId = visibleEntries[0] ? visibleEntries[0].tmdbId : null;
      }

      const activeEntry = visibleEntries.find((e) => e.tmdbId === selectedTmdbId) || visibleEntries[0] || null;
      const activeMovie = activeEntry ? S.getMovie(activeEntry.tmdbId) : null;
      if (activeMovie && GL && !fixedTmdbId) GL.setThemeFromMovie(activeMovie);

      const allTodayPast = dateKey === todayKey && movieEntries.length > 0 && movieEntries.every((e) => !e.hasUpcoming);
      const dayNoticeBanner = autoAdvancedNotice && dateKey === tomorrowKey
        ? `<div class="tickets-all-past-banner">
             <span>Semua jadwal <strong>Hari ini</strong> sudah selesai — menampilkan jadwal <strong>Besok</strong>.</span>
             <button type="button" class="text-action" id="btn-switch-today">Lihat Hari ini</button>
           </div>`
        : allTodayPast
        ? `<div class="tickets-all-past-banner">
             <span>Semua jadwal <strong>Hari ini</strong> sudah selesai.</span>
             <button type="button" class="text-action text-action-gold" id="btn-switch-tomorrow">Lihat jadwal Besok <i data-lucide="arrow-right" class="icon-14"></i></button>
           </div>`
        : "";

      let bodyHtml = "";
      if (visibleEntries.length === 0) {
        bodyHtml = `
          <div class="empty-box" style="margin-top:24px;">
            <p>Belum ada jadwal ${onlyOpen ? "yang masih buka " : ""}di <strong>${esc(city)}</strong> untuk kombinasi filter ini.</p>
            <button type="button" class="text-action text-action-gold" id="reset-showtime-filters" style="margin-top:14px;">Reset filter</button>
          </div>
        `;
      } else if (fixedTmdbId) {
        bodyHtml = `<div style="padding-top:10px;">${renderVenuesHtml(visibleEntries[0].byCinema, now)}</div>`;
      } else {
        bodyHtml = `
          <div class="master-detail-desk">
            <div>
              ${visibleEntries.map((entry) => {
                const m = S.getMovie(entry.tmdbId);
                if (!m) return "";
                const isActive = entry.tmdbId === selectedTmdbId;
                return `
                  <div>
                    <button type="button" class="master-movie-item ${isActive ? "active" : ""} ${entry.hasUpcoming ? "" : "all-past"}" data-select-movie="${entry.tmdbId}">
                      <div class="poster-rim" style="width:52px;aspect-ratio:2/3;flex-shrink:0;overflow:hidden;">
                        <img src="${m.posterUrl}" data-hydrate-poster="${m.tmdbId}" alt="" style="width:100%;height:100%;object-fit:cover;" loading="lazy" />
                      </div>
                      <div style="min-width:0;flex:1;">
                        <div class="master-movie-title">${esc(m.title)}</div>
                        <div class="text-secondary" style="font-size:12.5px;margin-top:4px;">
                          ${esc(m.ageRating || "13+")} · ${(m.genres || []).slice(0, 2).map((g) => esc(g.name)).join(", ") || "Bioskop"}
                        </div>
                        <div class="tabular" style="font-size:12px;margin-top:5px;color:${entry.hasUpcoming ? "var(--gold-bright)" : "var(--text-muted)"};">
                          ${entry.hasUpcoming ? `${entry.openCount} jam tersisa` : "Selesai hari ini"}
                        </div>
                      </div>
                      <i data-lucide="${isActive ? "chevron-right" : "chevron-down"}" class="icon-16 text-muted"></i>
                    </button>
                    ${isActive ? `
                      <div class="mobile-accordion-body">
                        ${renderVenuesHtml(entry.byCinema, now)}
                      </div>
                    ` : ""}
                  </div>
                `;
              }).join("")}
            </div>

            <div class="detail-stage-sticky">
              ${activeEntry && activeMovie ? `
                <div class="live-cinema-stage" id="live-cinema-stage">
                  <div class="stage-backdrop-blur" data-hydrate-backdrop="${activeMovie.tmdbId}" style="background-image:url('${activeMovie.backdropUrl}')"></div>
                  <div class="stage-inner">
                    <div style="display:flex;flex-wrap:wrap;justify-content:space-between;align-items:flex-end;gap:16px;">
                      <div>
                        <div class="meta-gold">${esc(city)} · ${esc(formatDateID(dateKey))}</div>
                        <h2 class="serif-display" style="font-size:clamp(32px,3.2vw,44px);margin-top:6px;">${formatDisplayTitle(activeMovie.title)}</h2>
                        <div class="text-secondary" style="font-size:13.5px;margin-top:6px;">
                          ${esc(activeMovie.ageRating || "13+")}${activeMovie.runtimeMins ? ` · <span class="mono">${activeMovie.runtimeMins} mnt</span>` : ""} · ${(activeMovie.genres || []).map((g) => esc(g.name)).join(", ")}
                        </div>
                      </div>
                      <a href="/movies/${activeMovie.tmdbId}" data-link class="text-action text-action-gold">Detail film <i data-lucide="arrow-up-right" class="icon-14"></i></a>
                    </div>
                    ${renderVenuesHtml(activeEntry.byCinema, now)}
                  </div>
                </div>
              ` : ""}
            </div>
          </div>
        `;
      }

      container.innerHTML = `
        <div class="${fixedTmdbId ? "" : "tickets-filter-bar"}">
          <div class="${fixedTmdbId ? "showtime-matrix-grid" : "container showtime-matrix-grid"}">
            <div style="display:flex;align-items:center;min-width:0;width:100%;max-width:100%;">
              <div class="date-strip-wrap">
                <div class="date-strip">
                  ${dates.map((dk) => {
                    const { dayName, dayNumOnly, monthShort } = formatDayChip(dk);
                    const active = dk === dateKey;
                    return `<button type="button" class="date-col-btn ${active ? "active" : ""}" data-dk="${dk}">
                      <div style="font-size:11.5px;">${esc(dayName)}</div>
                      <div class="tabular" style="font-size:24px;font-weight:600;line-height:1.15;margin-top:2px;">${esc(dayNumOnly)} <span style="font-size:11.5px;font-weight:400;color:var(--text-secondary);">${esc(monthShort)}</span></div>
                      ${active ? `<span class="date-flip-line" data-flip-id="date-line"></span>` : ""}
                    </button>`;
                  }).join("")}
                </div>
              </div>
            </div>
            <div style="display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:10px 20px;padding-top:10px;border-top:1px solid var(--line);min-width:0;width:100%;max-width:100%;">
              <div class="brand-class-strip">
                <button type="button" class="filter-link ${brandFilter === "ALL" ? "active" : ""}" data-brand="ALL">Semua brand</button>
                ${D.BRANDS.map((b) => `
                  <button type="button" class="filter-link ${brandFilter === b.code ? "active" : ""}" data-brand="${b.code}">
                    <span class="brand-dot" style="background:${b.accentHex}"></span>${esc(b.name)}
                  </button>
                `).join("")}
                <span style="width:1px;height:16px;background:var(--line-strong);" aria-hidden="true"></span>
                ${["ALL", "REGULAR", "IMAX", "PREMIERE", "VELVET", "VIP"].map((cls) => `
                  <button type="button" class="filter-link ${classFilter === cls ? "active" : ""}" data-class="${cls}">${cls === "ALL" ? "Semua kelas" : CLASS_LABEL[cls]}</button>
                `).join("")}
              </div>
              ${!fixedTmdbId ? `
                <label style="display:inline-flex;align-items:center;gap:8px;cursor:pointer;font-size:13px;color:var(--text-secondary);margin-left:auto;flex-shrink:0;">
                  <input type="checkbox" id="mx-only-open" ${onlyOpen ? "checked" : ""} style="accent-color:var(--gold);" />
                  <span>Hanya yang masih buka</span>
                </label>
              ` : ""}
            </div>
          </div>
        </div>
        <div class="${fixedTmdbId ? "" : "container"}">
          ${dayNoticeBanner}
          ${bodyHtml}
        </div>
      `;

      if (dateFlipState && window.Flip) {
        const nextLine = container.querySelector(".date-flip-line");
        if (nextLine) window.Flip.from(dateFlipState, { targets: nextLine, duration: 0.35, ease: "power3.out" });
      }
      const stageEl = container.querySelector("#live-cinema-stage .stage-inner");
      if (stageEl && window.gsap && !prefersReducedMotion) {
        window.gsap.fromTo(stageEl, { opacity: 0.25, y: 10 }, { opacity: 1, y: 0, duration: 0.35, ease: "power2.out" });
      }
      refreshIcons();
      hydrateLivePosters(container);
      container.querySelectorAll("[data-dk]").forEach((b) => b.addEventListener("click", () => {
        if (GL && GL.foley) GL.foley.play("tick");
        autoAdvancedNotice = false;
        dateKey = b.getAttribute("data-dk");
        paint();
      }));
      const swTom = container.querySelector("#btn-switch-tomorrow");
      if (swTom) swTom.addEventListener("click", () => { autoAdvancedNotice = false; dateKey = tomorrowKey; paint(); });
      const swTod = container.querySelector("#btn-switch-today");
      if (swTod) swTod.addEventListener("click", () => { autoAdvancedNotice = false; dateKey = todayKey; paint(); });
      container.querySelectorAll("[data-brand]").forEach((b) => b.addEventListener("click", () => { brandFilter = b.getAttribute("data-brand"); paint(); }));
      container.querySelectorAll("[data-class]").forEach((b) => b.addEventListener("click", () => { classFilter = b.getAttribute("data-class"); paint(); }));
      container.querySelectorAll("[data-select-movie]").forEach((b) => b.addEventListener("click", () => {
        if (GL && GL.foley) GL.foley.play("shutter");
        selectedTmdbId = Number(b.getAttribute("data-select-movie"));
        paint();
      }));
      const onlyOpenCb = container.querySelector("#mx-only-open");
      if (onlyOpenCb) onlyOpenCb.addEventListener("change", (e) => { onlyOpen = e.target.checked; paint(); });
      const cSel = container.querySelector("#mx-city-select");
      if (cSel) cSel.addEventListener("change", (e) => { city = e.target.value; S.setSelectedCity(city); renderChrome(getRoute()); paint(); });
      const rst = container.querySelector("#reset-showtime-filters");
      if (rst) rst.addEventListener("click", () => { brandFilter = "ALL"; classFilter = "ALL"; onlyOpen = false; paint(); });
      container.querySelectorAll("[data-showtime]").forEach((b) => {
        b.addEventListener("mouseenter", () => { if (GL && GL.foley) GL.foley.play("tick"); });
        b.addEventListener("click", () => {
          if (GL && GL.foley) GL.foley.play("confirm");
          navigate(`/tickets/showtimes/${b.getAttribute("data-showtime")}`);
        });
      });
    }

    paint();
  }

  // =========================================================================
  // PAGE 1: HOME (/) — Kinetic Projection Stage + Spotlight + Cursor Ledger
  // =========================================================================
  function renderHome(root) {
    const state = S.loadState();
    const published = state.articles
      .filter((a) => a.status === "PUBLISHED")
      .sort((a, b) => new Date(b.publishedAt) - new Date(a.publishedAt));
    const featuredSlides = published.slice(0, 3);
    const essayArticles = published.slice(0, 4);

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
      .filter((x) => x.movie)
      .slice(0, 8);

    const recentReviews = state.reviews.filter((r) => r.body).slice(0, 3);
    let activeSlideIdx = 0;
    let heroPaused = false;
    let activeSpotlightIdx = 0;

    function buildHeroHtml(idx) {
      const lead = featuredSlides[idx];
      if (!lead) return "";
      const leadMovie = lead.tmdbId ? S.getMovie(lead.tmdbId, lead.movieSnapshot) : null;
      const leadAuthor = state.users.find((u) => u.id === lead.authorId);

      return `
        <div class="hero-media-wrap" id="hero-parallax-wrap">
          <img src="${leadMovie ? leadMovie.backdropUrl : D.MOVIES[0].backdropUrl}" alt="${esc(lead.title)}" class="hero-media-img" />
        </div>
        <img src="/assets/vignette-lens.svg" alt="" class="hero-vignette-svg" aria-hidden="true" />
        <img src="/assets/light-leak.svg" alt="" class="hero-light-leak" aria-hidden="true" />
        <div class="hero-bottom-scrim"></div>

        <div class="hero-content">
          <div class="container">
            <div class="hero-grid">
              <div>
                <div class="meta-gold">${esc(CATEGORY_LABEL[lead.category] || lead.category)} · Sorotan ${String(idx + 1).padStart(2, "0")} / ${String(featuredSlides.length).padStart(2, "0")}</div>
                <h1 class="serif-display hero-title split-mask" id="hero-split-title">
                  <a href="/editorial/${esc(lead.slug)}" data-link>${formatDisplayTitle(lead.title)}</a>
                </h1>
                <p class="text-secondary" style="margin-top:16px;font-size:15.5px;max-width:52ch;">${esc(lead.excerpt)}</p>
              </div>
              <div class="hero-right-ledger">
                ${lead.editorialScore ? `
                  <div style="display:inline-flex;align-items:baseline;gap:6px;">
                    <span class="serif-display text-gold-bright" style="font-size:56px;line-height:0.88;">${lead.editorialScore.toFixed(1)}</span>
                    <span class="mono text-muted" style="font-size:13px;">/10</span>
                  </div>
                ` : ""}
                <div class="text-secondary" style="font-size:13.5px;">
                  ${lead.verdict ? `<strong style="color:var(--text-primary);">${esc(VERDICT_LABEL[lead.verdict] || lead.verdict)}</strong> · ` : ""}${esc(leadAuthor?.name || "Redaksi")}
                </div>
                <div style="display:flex;flex-wrap:wrap;align-items:center;gap:16px;margin-top:4px;">
                  <a href="/editorial/${esc(lead.slug)}" data-link class="text-action text-action-gold">Baca ulasan <i data-lucide="arrow-right" class="icon-14"></i></a>
                  <a href="${leadMovie ? `/movies/${leadMovie.tmdbId}?tab=tickets` : "/tickets"}" data-link class="btn btn-primary btn-sm">Cek jadwal</a>
                </div>
              </div>
            </div>
          </div>
        </div>

        ${featuredSlides.length > 1 ? `
          <div class="filmstrip-scrubber">
            <div class="container filmstrip-inner">
              ${featuredSlides.map((art, i) => {
                const sm = art.tmdbId ? S.getMovie(art.tmdbId, art.movieSnapshot) : null;
                return `
                  <button type="button" class="filmstrip-btn ${i === idx ? "active" : ""}" data-hero-slide="${i}">
                    <img src="${sm ? sm.backdropUrl : D.MOVIES[0].backdropUrl}" alt="" class="filmstrip-thumb" />
                    <div style="min-width:0;flex:1;">
                      <div class="mono" style="font-size:10.5px;color:var(--gold);">${String(i + 1).padStart(2, "0")}</div>
                      <div style="font-size:13px;font-weight:500;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">${esc(sm ? sm.title : art.title)}</div>
                    </div>
                    <span class="filmstrip-prog-track"><span class="filmstrip-prog-fill" id="hero-prog-${i}"></span></span>
                  </button>
                `;
              }).join("")}
            </div>
          </div>
        ` : ""}
      `;
    }

    function buildSpotlightCardHtml(item) {
      if (!item) return "";
      const { movie, brandCount } = item;
      const stats = S.getMovieStats(movie.tmdbId, state);
      return `
        <div class="spotlight-poster-wrap">
          <a href="/movies/${movie.tmdbId}" data-link class="spotlight-poster-card poster-rim" id="spotlight-tilt-card" style="display:block;">
            <img src="${movie.posterUrl}" alt="${esc(movie.title)}" />
          </a>
          <div style="display:flex;align-items:center;justify-content:space-between;gap:14px;margin-top:18px;">
            <div>
              <div class="mono text-gold-bright" style="font-size:12.5px;">${brandCount} jaringan · ★ ${stats.avg ? stats.avg.toFixed(1) : Number(movie.tmdbRating || 0).toFixed(1)}</div>
              <div class="text-secondary" style="font-size:13px;margin-top:3px;">${esc((movie.genres || []).slice(0, 2).map((g) => g.name).join(" · ") || "Sedang tayang")}</div>
            </div>
            <a href="/movies/${movie.tmdbId}?tab=tickets" data-link class="btn btn-primary btn-sm">Pilih kursi</a>
          </div>
        </div>
      `;
    }

    root.innerHTML = `
      ${featuredSlides.length ? `<section class="hero-stage" id="home-hero">${buildHeroHtml(activeSlideIdx)}</section>` : ""}

      <div class="container">
        ${showingMovies.length ? `
          <section class="section">
            <div class="section-head">
              <div>
                <div class="meta-gold" style="margin-bottom:6px;">Spotlight Stage · ${esc(state.selectedCity)}</div>
                <h2>Sedang <em>tayang</em> pekan ini</h2>
              </div>
              <a href="/tickets" data-link class="section-link">Semua jadwal <i data-lucide="arrow-right" class="icon-14"></i></a>
            </div>

            <div class="spotlight-stage">
              <div class="spotlight-sticky" id="spotlight-poster-slot">
                ${buildSpotlightCardHtml(showingMovies[activeSpotlightIdx])}
              </div>
              <div>
                ${showingMovies.map(({ movie, brandCount }, i) => {
                  const stats = S.getMovieStats(movie.tmdbId, state);
                  return `
                    <a href="/movies/${movie.tmdbId}" data-link class="reel-index-row ${i === activeSpotlightIdx ? "active" : ""}" data-spot-idx="${i}">
                      <span class="mono text-gold" style="font-size:12px;">${String(i + 1).padStart(2, "0")}</span>
                      <div style="min-width:0;">
                        <div class="reel-index-title">${esc(movie.title)}</div>
                        <div class="text-muted" style="font-size:12.5px;margin-top:4px;">${esc((movie.genres || []).slice(0, 2).map((g) => g.name).join(" · "))} · ${brandCount} jaringan</div>
                      </div>
                      <span class="mono text-gold-bright" style="font-size:13px;">${stats.avg ? stats.avg.toFixed(1) : Number(movie.tmdbRating || 0).toFixed(1)}</span>
                    </a>
                  `;
                }).join("")}
              </div>
            </div>
          </section>
        ` : ""}

        <section class="section">
          <div class="section-head">
            <div>
              <div class="meta-gold" style="margin-bottom:6px;">Catatan Redaksi</div>
              <h2>Esai &amp; <em>ulasan</em> pilihan</h2>
            </div>
            <a href="/editorial" data-link class="section-link">Semua tulisan <i data-lucide="arrow-right" class="icon-14"></i></a>
          </div>
          <div>
            ${essayArticles.map((a, idx) => {
              const author = state.users.find((u) => u.id === a.authorId);
              const m = a.tmdbId ? S.getMovie(a.tmdbId, a.movieSnapshot) : null;
              const previewUrl = m ? m.backdropUrl : D.MOVIES[0].backdropUrl;
              return `
                <a href="/editorial/${esc(a.slug)}" data-link class="ledger-editorial-row" data-cursor-img="${esc(previewUrl)}">
                  <span class="mono text-gold" style="font-size:12px;">${String(idx + 1).padStart(2, "0")}</span>
                  <div style="min-width:0;">
                    <h3 class="ledger-editorial-title">${formatDisplayTitle(a.title)}</h3>
                    <div class="text-secondary" style="font-size:13.5px;margin-top:8px;">${esc(author?.name || "Redaksi")} · ${a.readingTimeMins} mnt · ${formatDateID(a.publishedAt, true)}</div>
                  </div>
                  <div style="text-align:right;">
                    ${a.editorialScore ? `<div class="serif-display text-gold-bright" style="font-size:32px;line-height:1;">${a.editorialScore.toFixed(1)}</div>` : ""}
                    <div class="text-muted" style="font-size:12px;margin-top:4px;">${esc(CATEGORY_LABEL[a.category] || a.category)}</div>
                  </div>
                </a>
              `;
            }).join("")}
          </div>
        </section>

        ${recentReviews.length ? `
          <section class="section">
            <div class="section-head">
              <div>
                <div class="meta-gold" style="margin-bottom:6px;">Suara Penonton</div>
                <h2>Catatan <em>komunitas</em></h2>
              </div>
              <a href="/movies" data-link class="section-link">Jelajah film <i data-lucide="arrow-right" class="icon-14"></i></a>
            </div>
            <div class="pulse-grid">
              ${recentReviews.map((r) => {
                const m = S.getMovie(r.tmdbId, r.movieSnapshot);
                const u = state.users.find((x) => x.id === r.userId);
                return `
                  <div>
                    <div class="quote-bg-mark" aria-hidden="true">“</div>
                    <div style="display:flex;align-items:center;gap:8px;">
                      ${renderStars(r.rating, 13)}
                      <span class="mono text-gold-bright" style="font-size:12px;">${r.rating.toFixed(1)}</span>
                    </div>
                    <p style="font-size:15px;margin-top:12px;color:var(--text-primary);line-height:1.58;">
                      ${r.containsSpoilers ? `<em class="text-muted">[Mengandung spoiler — buka di halaman film]</em>` : esc(r.body)}
                    </p>
                    <div style="margin-top:14px;font-size:13px;" class="text-secondary">
                      <a href="/movies/${r.tmdbId}" data-link style="color:var(--text-primary);font-weight:600;">${esc(m?.title || `Film #${r.tmdbId}`)}</a>
                      <span> · </span>
                      <a href="/u/${esc(u?.username || "")}" data-link>${esc(u?.name || "Pengguna")}</a>
                    </div>
                  </div>
                `;
              }).join("")}
            </div>
          </section>
        ` : ""}
      </div>
    `;

    function animateHeroIn() {
      const lead = featuredSlides[activeSlideIdx];
      const leadMovie = lead?.tmdbId ? S.getMovie(lead.tmdbId, lead.movieSnapshot) : null;
      if (leadMovie && GL) {
        GL.setThemeFromMovie(leadMovie);
        GL.pulse();
      }
      refreshIcons();

      if (window.gsap && !prefersReducedMotion) {
        const titleEl = document.getElementById("hero-split-title");
        if (titleEl && window.SplitType) {
          try {
            const sp = new window.SplitType(titleEl, { types: "lines" });
            activeSplitInstances.push(sp);
            window.gsap.from(sp.lines, { yPercent: 105, opacity: 0, duration: 0.72, stagger: 0.08, ease: "power3.out" });
          } catch {}
        }
      }

      // Auto-advance 7s progress bar
      clearTimeout(heroAutoTimer);
      if (heroProgressTween) heroProgressTween.kill();
      const progEl = document.getElementById(`hero-prog-${activeSlideIdx}`);
      if (featuredSlides.length > 1 && progEl && !prefersReducedMotion) {
        if (window.gsap) {
          heroProgressTween = window.gsap.fromTo(progEl, { width: "0%" }, {
            width: "100%",
            duration: 7,
            ease: "none",
            onComplete: () => {
              if (!heroPaused && document.getElementById("home-hero")) {
                switchHero((activeSlideIdx + 1) % featuredSlides.length);
              }
            },
          });
        }
      }
    }

    function switchHero(nextIdx) {
      activeSlideIdx = nextIdx;
      const heroEl = document.getElementById("home-hero");
      if (!heroEl) return;
      heroEl.innerHTML = buildHeroHtml(activeSlideIdx);
      bindHeroEvents();
      animateHeroIn();
    }

    function bindHeroEvents() {
      const heroEl = document.getElementById("home-hero");
      if (!heroEl) return;
      heroEl.querySelectorAll("[data-hero-slide]").forEach((btn) => {
        btn.addEventListener("click", () => {
          if (GL && GL.foley) GL.foley.play("shutter");
          switchHero(Number(btn.getAttribute("data-hero-slide")));
        });
      });
      heroEl.onmouseenter = () => { heroPaused = true; if (heroProgressTween) heroProgressTween.pause(); };
      heroEl.onmouseleave = () => { heroPaused = false; if (heroProgressTween) heroProgressTween.resume(); };
      if (!prefersReducedMotion) {
        heroEl.onpointermove = (e) => {
          const wrap = document.getElementById("hero-parallax-wrap");
          if (!wrap) return;
          const nx = (e.clientX / window.innerWidth - 0.5) * -14;
          const ny = (e.clientY / window.innerHeight - 0.5) * -10;
          wrap.style.transform = `translate3d(${nx.toFixed(1)}px, ${ny.toFixed(1)}px, 0)`;
        };
      }
    }

    bindHeroEvents();
    animateHeroIn();

    // Spotlight Stage Interactive Hover + 3D Tilt
    function bindTilt() {
      const card = document.getElementById("spotlight-tilt-card");
      if (!card || prefersReducedMotion) return;
      card.addEventListener("pointermove", (e) => {
        const r = card.getBoundingClientRect();
        const rx = ((e.clientY - r.top) / r.height - 0.5) * -8;
        const ry = ((e.clientX - r.left) / r.width - 0.5) * 8;
        card.style.transform = `rotateX(${rx.toFixed(1)}deg) rotateY(${ry.toFixed(1)}deg)`;
      });
      card.addEventListener("pointerleave", () => { card.style.transform = "rotateX(0deg) rotateY(0deg)"; });
    }
    bindTilt();

    root.querySelectorAll("[data-spot-idx]").forEach((row) => {
      const activate = () => {
        const idx = Number(row.getAttribute("data-spot-idx"));
        if (idx === activeSpotlightIdx) return;
        activeSpotlightIdx = idx;
        root.querySelectorAll("[data-spot-idx]").forEach((r) => r.classList.toggle("active", Number(r.getAttribute("data-spot-idx")) === idx));
        const slot = document.getElementById("spotlight-poster-slot");
        if (slot && showingMovies[idx]) {
          slot.innerHTML = buildSpotlightCardHtml(showingMovies[idx]);
          if (window.gsap && !prefersReducedMotion) {
            window.gsap.fromTo(slot, { opacity: 0.4, y: 8 }, { opacity: 1, y: 0, duration: 0.32, ease: "power2.out" });
          }
          if (GL) GL.setThemeFromMovie(showingMovies[idx].movie);
          bindTilt();
        }
      };
      row.addEventListener("mouseenter", activate);
      row.addEventListener("focus", activate);
    });

    // Floating Cursor Preview on Editorial Ledger
    root.querySelectorAll("[data-cursor-img]").forEach((row) => {
      row.addEventListener("mouseenter", () => showCursorPreview(row.getAttribute("data-cursor-img"), false));
      row.addEventListener("mouseleave", hideCursorPreview);
    });
  }

  function renderArticleCardHtml(a, state) {
    const author = state.users.find((u) => u.id === a.authorId);
    const m = a.tmdbId ? S.getMovie(a.tmdbId, a.movieSnapshot) : null;
    return `
      <article class="article-card">
        <a href="/editorial/${esc(a.slug)}" data-link class="still-frame-1610">
          <img src="${m ? m.backdropUrl : D.MOVIES[0].backdropUrl}" alt="${esc(a.title)}" loading="lazy" />
        </a>
        <div style="display:flex;align-items:center;gap:10px;margin-top:8px;">
          <span class="meta">${esc(CATEGORY_LABEL[a.category] || a.category)}</span>
          ${a.editorialScore ? `<span class="mono text-gold-bright" style="font-size:12px;">${a.editorialScore.toFixed(1)}</span>` : ""}
        </div>
        <a href="/editorial/${esc(a.slug)}" data-link>
          <h3 class="serif-display" style="font-size:28px;line-height:1.05;margin-top:4px;">${formatDisplayTitle(a.title)}</h3>
        </a>
        <p class="text-secondary" style="font-size:14px;line-height:1.58;">${esc(a.excerpt)}</p>
        <div class="text-muted" style="font-size:12.5px;margin-top:auto;padding-top:6px;">
          ${esc(author?.name || "Redaksi")} · ${a.readingTimeMins} mnt · ${formatDateID(a.publishedAt, true)}
        </div>
      </article>
    `;
  }

  // =========================================================================
  // PAGE 2: JURNAL (/editorial) — Asymmetric Print Plates + Parallax Hero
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

      const [a0, a1, a2, ...rest] = list;
      const heroMovie = a0?.tmdbId ? S.getMovie(a0.tmdbId, a0.movieSnapshot) : null;
      if (heroMovie && GL) GL.setThemeFromMovie(heroMovie);

      root.innerHTML = `
        <div class="container journal-hero-stage">
          <h1 class="journal-serif journal-hero-title">Jurnal <em>Redaksi</em></h1>
          <div class="editorial-filter-bar">
            <div class="editorial-filter-cats">
              ${[["ALL", "Semua"], ["REVIEW", "Ulasan"], ["FEATURE", "Fitur"], ["LISTICLE", "Daftar"]].map(([k, l]) => `
                <button type="button" class="filter-link ${cat === k ? "active" : ""}" data-ed-cat="${k}">${l}</button>
              `).join("")}
            </div>
            <div class="editorial-filter-right">
              <input type="search" id="ed-search" class="field-line" placeholder="Cari tulisan..." value="${esc(q)}" style="width:210px;" />
              ${canWrite ? `<a href="/studio/articles/new" data-link class="btn btn-primary btn-sm">Tulis artikel</a>` : ""}
            </div>
          </div>

          ${a0 ? `
            <a href="/editorial/${esc(a0.slug)}" data-link class="journal-hero-still" style="display:block;">
              <img id="journal-parallax-img" src="${heroMovie ? heroMovie.backdropUrl : D.MOVIES[0].backdropUrl}" alt="${esc(a0.title)}" />
            </a>
          ` : ""}

          <div class="asymmetric-plates">
            ${a0 ? `
              <article class="plate-wide" style="padding-bottom:44px;border-bottom:1px solid var(--line);">
                <div>
                  <div class="meta-gold">${esc(CATEGORY_LABEL[a0.category] || a0.category)} ${a0.editorialScore ? `· ${a0.editorialScore.toFixed(1)} / 10` : ""}</div>
                  <h2 class="journal-serif" style="font-size:clamp(30px,3.8vw,48px);margin-top:10px;">
                    <a href="/editorial/${esc(a0.slug)}" data-link>${formatDisplayTitle(a0.title)}</a>
                  </h2>
                </div>
                <div>
                  <p class="text-secondary" style="font-size:15.5px;line-height:1.65;">${esc(a0.excerpt)}</p>
                  <div style="margin-top:18px;">
                    <a href="/editorial/${esc(a0.slug)}" data-link class="text-action text-action-gold">Baca ulasan <i data-lucide="arrow-right" class="icon-14"></i></a>
                  </div>
                </div>
              </article>
            ` : `<div class="empty-box">Belum ada tulisan yang cocok dengan pencarianmu.</div>`}

            ${(a1 || a2) ? `
              <div class="plate-pair">
                ${a1 ? (() => {
                  const m1 = a1.tmdbId ? S.getMovie(a1.tmdbId, a1.movieSnapshot) : null;
                  return `
                    <article class="plate-offset-down">
                      <a href="/editorial/${esc(a1.slug)}" data-link class="still-frame-45 poster-rim" style="display:block;">
                        <img src="${m1 ? m1.posterUrl : D.MOVIES[1].posterUrl}" alt="${esc(a1.title)}" loading="lazy" />
                      </a>
                      <div class="meta" style="margin-top:14px;">${esc(CATEGORY_LABEL[a1.category] || a1.category)} ${a1.editorialScore ? `· <span class="text-gold-bright">${a1.editorialScore.toFixed(1)}</span>` : ""}</div>
                      <h3 class="journal-serif" style="font-size:32px;margin-top:6px;"><a href="/editorial/${esc(a1.slug)}" data-link>${esc(a1.title)}</a></h3>
                      <p class="text-secondary" style="font-size:14.5px;margin-top:10px;">${esc(a1.excerpt)}</p>
                    </article>
                  `;
                })() : ""}
                ${a2 ? (() => {
                  const m2 = a2.tmdbId ? S.getMovie(a2.tmdbId, a2.movieSnapshot) : null;
                  return `
                    <article>
                      <a href="/editorial/${esc(a2.slug)}" data-link class="still-frame-1610" style="display:block;">
                        <img src="${m2 ? m2.backdropUrl : D.MOVIES[2].backdropUrl}" alt="${esc(a2.title)}" loading="lazy" />
                      </a>
                      <div class="meta" style="margin-top:14px;">${esc(CATEGORY_LABEL[a2.category] || a2.category)} ${a2.editorialScore ? `· <span class="text-gold-bright">${a2.editorialScore.toFixed(1)}</span>` : ""}</div>
                      <h3 class="journal-serif" style="font-size:32px;margin-top:6px;"><a href="/editorial/${esc(a2.slug)}" data-link>${esc(a2.title)}</a></h3>
                      <p class="text-secondary" style="font-size:14.5px;margin-top:10px;">${esc(a2.excerpt)}</p>
                    </article>
                  `;
                })() : ""}
              </div>
            ` : ""}

            ${rest.map((art) => {
              const mr = art.tmdbId ? S.getMovie(art.tmdbId, art.movieSnapshot) : null;
              return `
                <article style="padding-top:36px;border-top:1px solid var(--line);">
                  <a href="/editorial/${esc(art.slug)}" data-link class="still-frame" style="display:block;aspect-ratio:2.35/1;">
                    <img src="${mr ? mr.backdropUrl : D.MOVIES[3].backdropUrl}" alt="${esc(art.title)}" loading="lazy" />
                  </a>
                  <div class="plate-wide" style="margin-top:20px;">
                    <h3 class="journal-serif" style="font-size:36px;"><a href="/editorial/${esc(art.slug)}" data-link>${esc(art.title)}</a></h3>
                    <div>
                      <p class="text-secondary" style="font-size:14.5px;">${esc(art.excerpt)}</p>
                      <a href="/editorial/${esc(art.slug)}" data-link class="text-action" style="margin-top:14px;">Baca selengkapnya <i data-lucide="arrow-right" class="icon-14"></i></a>
                    </div>
                  </div>
                </article>
              `;
            }).join("")}
          </div>
        </div>
      `;

      refreshIcons();
      if (window.gsap && window.ScrollTrigger && !prefersReducedMotion) {
        const pImg = document.getElementById("journal-parallax-img");
        if (pImg) {
          activeGsapCtx = window.gsap.context(() => {
            window.gsap.fromTo(pImg, { scale: 1.08, yPercent: -4 }, {
              yPercent: 6,
              ease: "none",
              scrollTrigger: { trigger: pImg.parentElement, start: "top bottom", end: "bottom top", scrub: true },
            });
          }, root);
        }
      }

      root.querySelectorAll("[data-ed-cat]").forEach((b) => b.addEventListener("click", () => { cat = b.getAttribute("data-ed-cat"); paint(); }));
      document.getElementById("ed-search").addEventListener("input", (e) => { q = e.target.value; paint(); });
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
             <div class="spoiler-overlay"><button type="button" class="btn btn-outline-gold btn-sm" data-reveal-spoiler>Mengandung Spoiler — Buka</button></div>
           </div>`
        : `<p style="margin-top:6px;${c.isDeleted ? "font-style:italic;color:var(--text-muted);" : ""}">${esc(c.content)}</p>`;

      return `
        <div style="${isReply ? "margin-left:28px;padding-left:16px;border-left:1.5px solid var(--border-hairline);margin-top:12px;" : "padding:16px 0;border-top:1px solid var(--border-subtle);"}">
          <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;">
            <div style="font-size:13.5px;">
              <a href="/u/${esc(cUser?.username || "")}" data-link style="font-weight:600;">${esc(cUser?.name || "Pengguna")}</a>
              ${cUser?.role === "REVIEWER" ? `<span class="meta-gold" style="margin-left:6px;font-size:10px;">Reviewer</span>` : ""}
              <span class="text-muted" style="font-size:12px;margin-left:8px;">${formatDateID(c.createdAt, true)}${c.edited ? " (disunting)" : ""}</span>
            </div>
          </div>
          <div id="cmt-body-${c.id}">${contentHtml}</div>
          ${!c.isDeleted ? `
            <div style="display:flex;align-items:center;gap:12px;margin-top:8px;font-size:12.5px;">
              <button type="button" class="btn btn-ghost btn-sm" data-vote-cmt="${c.id}" style="${upvoted ? "color:var(--gold-bright);font-weight:700;" : ""}">▲ ${c.votes.length}</button>
              ${!isReply ? `<button type="button" class="btn btn-ghost btn-sm" data-reply-cmt="${c.id}">Balas</button>` : ""}
              ${canEdit ? `<button type="button" class="btn btn-ghost btn-sm" data-edit-cmt="${c.id}">Edit</button>` : ""}
              ${canDel ? `<button type="button" class="btn btn-ghost btn-sm" data-del-cmt="${c.id}" style="color:var(--danger);">Hapus</button>` : ""}
            </div>
            <div id="reply-slot-${c.id}"></div>
          ` : ""}
          ${(repliesByParent.get(c.id) || []).map((rep) => renderCommentItem(rep, true)).join("")}
        </div>
      `;
    }

    if (movie && GL) GL.setThemeFromMovie(movie);

    root.innerHTML = `
      <div class="reading-progress-bar no-print" id="reading-progress-bar"></div>
      <article class="container page-top-pad">
        <div class="reading-col">
          <div style="display:flex;flex-wrap:wrap;align-items:center;gap:10px;">
            <a href="/editorial" data-link class="meta-gold">← Jurnal</a>
            <span class="meta">· ${esc(CATEGORY_LABEL[article.category] || article.category)}</span>
            ${article.hasSpoilers ? `<span class="verdict-tag" style="color:#E59A94;">Peringatan Spoiler</span>` : ""}
          </div>
          <h1 class="journal-serif" style="font-size:clamp(34px,4.5vw,52px);line-height:1.06;margin-top:14px;">${formatDisplayTitle(article.title)}</h1>
          ${article.subtitle ? `<p class="text-secondary" style="font-size:18px;margin-top:12px;line-height:1.5;">${esc(article.subtitle)}</p>` : ""}
          <div class="text-secondary" style="font-size:13.5px;margin-top:18px;padding-bottom:18px;border-bottom:1px solid var(--border-hairline);">
            Oleh <strong style="color:var(--text-primary);">${esc(author?.name || "Redaksi")}</strong> • ${formatDateID(article.publishedAt)} • ${article.readingTimeMins} menit baca
          </div>

          <div class="still-frame" style="margin-top:26px;">
            <img src="${movie ? movie.backdropUrl : D.MOVIES[0].backdropUrl}" alt="${esc(article.title)}" />
          </div>

          ${article.editorialScore ? `
            <div class="verdict-box" style="margin-top:26px;">
              <div>
                <div class="meta-gold">Skor editorial nontonweh.</div>
                <div class="score-pill" style="margin-top:6px;">${article.editorialScore.toFixed(1)} <span class="mono text-muted" style="font-size:14px;font-weight:400;">/10</span></div>
              </div>
              ${article.verdict ? `<span class="verdict-tag">${esc(VERDICT_LABEL[article.verdict] || article.verdict)}</span>` : ""}
            </div>
          ` : ""}

          <div class="prose-editorial" style="margin-top:32px;">
            ${(() => {
              const rendered = renderMarkdown(article.contentMd);
              const stillUrl = movie ? movie.backdropUrl : D.MOVIES[0].backdropUrl;
              const midStill = `
                <figure style="margin:2.2em 0;">
                  <div class="still-frame" style="border:1px solid var(--line);">
                    <img src="${stillUrl}" ${movie ? `data-hydrate-backdrop="${movie.tmdbId}"` : ""} alt="Cuplikan ${esc(movie ? movie.title : article.title)}" loading="lazy" />
                  </div>
                  <figcaption class="text-muted" style="font-size:12px;margin-top:8px;">Cuplikan layar · ${esc(movie ? movie.title : article.title)}${movie?.director ? ` (${esc(movie.director)})` : ""}</figcaption>
                </figure>
              `;
              const h2Pos = rendered.indexOf("<h2>");
              if (h2Pos > 40) return rendered.slice(0, h2Pos) + midStill + rendered.slice(h2Pos);
              return rendered;
            })()}
          </div>

          ${movie ? `
            <div style="margin-top:44px;padding-block:22px;border-top:1px solid var(--border-hairline);border-bottom:1px solid var(--line-subtle);display:flex;flex-wrap:wrap;gap:18px;align-items:center;justify-content:space-between;">
              <div style="display:flex;gap:16px;align-items:center;">
                <a href="/movies/${movie.tmdbId}" data-link style="width:58px;flex-shrink:0;">
                  <div class="poster-frame"><img src="${movie.posterUrl}" alt="${esc(movie.title)}" /></div>
                </a>
                <div>
                  <div class="meta-gold">Film Terkait</div>
                  <a href="/movies/${movie.tmdbId}" data-link><h3 class="display" style="font-size:26px;font-weight:500;margin-top:2px;">${esc(movie.title)}</h3></a>
                  <div class="text-secondary" style="font-size:13px;">${(movie.releaseDate || "").slice(0, 4)} ${movie.director ? `· ${esc(movie.director)}` : ""} · ${movieStats?.avg ? `Komunitas ★ ${movieStats.avg.toFixed(1)}` : `TMDB ${Number(movie.tmdbRating || 0).toFixed(1)}`}</div>
                </div>
              </div>
              <div style="display:flex;gap:16px;align-items:center;flex-wrap:wrap;">
                <a href="/movies/${movie.tmdbId}" data-link class="text-action">Detail Film →</a>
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
    if (window.gsap && window.ScrollTrigger && !prefersReducedMotion) {
      const progBar = document.getElementById("reading-progress-bar");
      if (progBar) {
        activeGsapCtx = window.gsap.context(() => {
          window.gsap.to(progBar, {
            scaleX: 1,
            ease: "none",
            scrollTrigger: { trigger: root, start: "top top", end: "bottom bottom", scrub: 0.2 },
          });
        }, root);
      }
    }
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
        <div class="container page-top-pad">
          <div style="display:flex;flex-wrap:wrap;justify-content:space-between;align-items:center;gap:16px;padding-bottom:18px;border-bottom:1px solid var(--line);">
            <div>
              <div class="meta">Studio Editorial • ${esc(user.role)}</div>
              <h1 style="font-size:36px;margin-top:4px;">Kelola Artikel</h1>
            </div>
            <a href="/studio/articles/new" data-link class="btn btn-primary">+ Tulis Artikel</a>
          </div>

          <div style="display:grid;gap:12px;margin-top:24px;">
            ${myArticles.map((a) => `
              <div class="card-brass" style="padding:16px 20px;display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:14px;">
                <div>
                  <div style="display:flex;align-items:center;gap:8px;">
                    <span class="verdict-tag" style="${a.status === "PUBLISHED" ? "border-color:var(--border-gold-strong);color:var(--gold-bright);background:rgba(201,164,76,0.12);" : "color:var(--text-secondary);"}">${esc(a.status)}</span>
                    <span class="meta">${esc(CATEGORY_LABEL[a.category] || a.category)}</span>
                    ${a.editorialScore ? `<span class="mono text-gold-bright" style="font-size:12px;font-weight:700;">${a.editorialScore.toFixed(1)}/10</span>` : ""}
                  </div>
                  <h3 class="display" style="font-size:24px;margin-top:6px;font-weight:500;">${esc(a.title)}</h3>
                  <div class="text-muted mono" style="font-size:12px;margin-top:2px;">/${esc(a.slug)}</div>
                </div>
                <div style="display:flex;gap:8px;">
                  ${a.status === "PUBLISHED" ? `<a href="/editorial/${esc(a.slug)}" data-link class="btn btn-outline btn-sm">Lihat</a>` : ""}
                  <a href="/studio/articles/${esc(a.id)}" data-link class="btn btn-outline btn-sm">Sunting</a>
                  <button type="button" class="btn btn-danger-outline btn-sm" data-del-article="${esc(a.id)}">Hapus</button>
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
      <div class="container page-top-pad">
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
          <button type="button" class="filter-link" data-pick-tmdb="${m.tmdbId}" data-pick-label="${esc(m.title)} (${(m.releaseDate || "").slice(0, 4)})">${esc(m.title)} (${(m.releaseDate || "").slice(0, 4)})</button>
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
  // PAGE 5: FILM (/movies) — Asymmetric Lens Wall + Hover Filmografi
  // =========================================================================
  function renderMoviesCatalog(root, route) {
    const myRouteTok = routeRenderToken;
    let tab = route.params.get("tab") || "now_playing";
    let genreId = Number(route.params.get("genre") || 0);
    let q = route.params.get("q") || "";
    let page = Math.max(1, Number(route.params.get("page") || 1));
    let viewMode = "poster"; // "poster" | "indeks"
    let lastRes = null;
    let fetchTok = 0;
    let debounceTimer = null;

    const showingIds = new Set(S.getShowtimes().map((s) => s.tmdbId));
    const genreList = Object.values(D.GENRES);

    root.innerHTML = `
      <div class="container page-top-pad">
        <div style="display:flex;flex-wrap:wrap;justify-content:space-between;align-items:baseline;gap:16px;padding-bottom:24px;">
          <div style="display:flex;flex-wrap:wrap;align-items:baseline;gap:16px;">
            <h1 class="section-page-title">Arsip <em>Film</em></h1>
            <span class="text-muted" id="mov-count-label" style="font-size:14px;">Memuat katalog...</span>
          </div>
          <div style="display:flex;flex-wrap:wrap;align-items:center;gap:22px;">
            <input type="search" id="mov-search" class="field-line" placeholder="Cari judul film${T.isLive() ? " di TMDB..." : "..."}" value="${esc(q)}" style="width:230px;" />
            <div style="display:inline-flex;align-items:center;gap:10px;" role="group" aria-label="Mode tampilan">
              <button type="button" class="filter-link active" data-view-mode="poster">Lens Wall</button>
              <span class="text-muted" aria-hidden="true">|</span>
              <button type="button" class="filter-link" data-view-mode="indeks">Indeks</button>
            </div>
          </div>
        </div>

        <div class="tabs-bar" id="mov-tabs"></div>
        <div class="genre-strip-wrap">
          <div class="genre-strip" id="mov-genres"></div>
        </div>
        <div id="mov-grid-wrap" style="margin-top:34px;"></div>
      </div>
    `;

    root.querySelectorAll("[data-view-mode]").forEach((btn) => {
      btn.addEventListener("click", () => {
        viewMode = btn.getAttribute("data-view-mode");
        root.querySelectorAll("[data-view-mode]").forEach((b) => b.classList.toggle("active", b.getAttribute("data-view-mode") === viewMode));
        if (lastRes) drawResults(lastRes);
      });
    });

    function renderControls() {
      const tabsEl = document.getElementById("mov-tabs");
      if (!tabsEl) return;
      tabsEl.innerHTML = [["now_playing", "Sedang tayang"], ["upcoming", "Akan tayang"], ["popular", "Populer"], ["top_rated", "Skor tertinggi"]].map(([k, l]) => `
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
        <button type="button" class="filter-link ${genreId === 0 ? "active" : ""}" data-genre="0">Semua genre</button>
        ${genreList.map((g) => `<button type="button" class="filter-link ${genreId === g.id ? "active" : ""}" data-genre="${g.id}">${esc(g.name)}</button>`).join("")}
      `;
      genresEl.querySelectorAll("[data-genre]").forEach((b) => b.addEventListener("click", () => {
        genreId = Number(b.getAttribute("data-genre"));
        page = 1;
        renderControls();
        loadGrid();
      }));
    }

    function drawResults(res) {
      const wrap = document.getElementById("mov-grid-wrap");
      const countEl = document.getElementById("mov-count-label");
      if (!wrap) return;
      const state = S.loadState();

      if (countEl) {
        const tabNoun = tab === "now_playing" ? "sedang tayang" : tab === "upcoming" ? "akan tayang" : "judul";
        countEl.textContent = `${res.totalResults.toLocaleString("id-ID")} ${tabNoun}`;
      }

      if (!res.results.length) {
        wrap.innerHTML = `<div class="empty-box">Tidak ada film yang cocok dengan pencarian atau filter ini.</div>`;
        return;
      }

      const useAsymmetric = viewMode === "poster" && !q.trim() && genreId === 0 && page === 1 && res.results.length >= 6;
      const featuredTwo = useAsymmetric ? res.results.slice(0, 2) : [];
      const wallItems = useAsymmetric ? res.results.slice(2) : res.results;

      const bodyHtml = viewMode === "poster"
        ? `
          ${featuredTwo.length ? `
            <div class="featured-plates-2">
              ${featuredTwo.map((m) => {
                const stats = S.getMovieStats(m.tmdbId, state);
                const isShowing = showingIds.has(m.tmdbId);
                return `
                  <a href="/movies/${m.tmdbId}" data-link class="featured-plate-card poster-rim" data-gl-movie="${m.tmdbId}">
                    <img src="${m.backdropUrl}" alt="${esc(m.title)}" loading="lazy" />
                    <div class="featured-plate-scrim"></div>
                    <div class="featured-plate-meta">
                      <div>
                        <div class="mono" style="font-size:11.5px;color:var(--gold-bright);">${esc((m.releaseDate || "").slice(0, 4))}${isShowing ? " · Sedang Tayang" : ""}</div>
                        <h3 class="serif-display" style="font-size:clamp(28px,2.8vw,38px);margin-top:4px;">${formatDisplayTitle(m.title)}</h3>
                      </div>
                      <span class="mono text-gold-bright" style="font-size:15px;font-weight:600;">${stats.avg ? stats.avg.toFixed(1) : Number(m.tmdbRating || 0).toFixed(1)}</span>
                    </div>
                  </a>
                `;
              }).join("")}
            </div>
          ` : ""}
          <div class="lens-wall ${useAsymmetric ? "staggered" : ""}">
            ${wallItems.map((m) => {
              const stats = S.getMovieStats(m.tmdbId, state);
              const isShowing = showingIds.has(m.tmdbId);
              const year = (m.releaseDate || "").slice(0, 4) || "—";
              const scoreStr = stats.avg ? stats.avg.toFixed(1) : Number(m.tmdbRating || 0).toFixed(1);
              return `
                <a href="/movies/${m.tmdbId}" data-link class="poster-card" data-gl-movie="${m.tmdbId}">
                  <div class="poster-frame poster-rim">
                    <img src="${m.posterUrl}" alt="${esc(m.title)}" loading="lazy" />
                  </div>
                  <div class="poster-title">${esc(m.title)}</div>
                  <div class="poster-meta">
                    <span style="display:inline-flex;align-items:center;gap:6px;">
                      <span class="mono" style="font-size:12px;">${esc(year)}</span>
                      ${isShowing ? `<span class="micro-gold-dot" aria-hidden="true"></span><span style="color:var(--gold);">Tayang</span>` : ""}
                    </span>
                    <span class="mono text-gold-bright" style="font-size:12.5px;font-weight:500;">${scoreStr}</span>
                  </div>
                </a>
              `;
            }).join("")}
          </div>
        `
        : `<div>
            ${res.results.map((m, idx) => {
              const stats = S.getMovieStats(m.tmdbId, state);
              const isShowing = showingIds.has(m.tmdbId);
              const year = (m.releaseDate || "").slice(0, 4) || "—";
              const scoreStr = stats.avg ? stats.avg.toFixed(1) : Number(m.tmdbRating || 0).toFixed(1);
              const rowNum = String((res.page - 1) * 20 + idx + 1).padStart(2, "0");
              return `
                <a href="/movies/${m.tmdbId}" data-link class="filmografi-row" data-cursor-poster="${esc(m.posterUrl)}" data-gl-movie="${m.tmdbId}">
                  <span class="mono text-gold" style="font-size:12px;">${rowNum}</span>
                  <span class="serif-display" style="font-size:28px;line-height:1.05;">${esc(m.title)}</span>
                  <span class="mono text-secondary" style="font-size:13px;">${esc(year)}</span>
                  <span class="text-secondary" style="font-size:13px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">${(m.genres || []).slice(0, 2).map((g) => esc(g.name)).join(", ") || "—"}</span>
                  <span style="font-size:12.5px;display:inline-flex;align-items:center;gap:6px;">${isShowing ? `<span class="micro-gold-dot"></span><span style="color:var(--gold);">Tayang</span>` : `<span class="text-muted">Arsip</span>`}</span>
                  <span class="mono text-gold-bright" style="font-size:14px;font-weight:600;text-align:right;">${scoreStr}</span>
                </a>
              `;
            }).join("")}
          </div>`;

      wrap.innerHTML = `
        ${bodyHtml}
        ${res.totalPages > 1 ? `
          <div style="display:flex;justify-content:center;align-items:center;gap:16px;margin-top:48px;">
            <button type="button" class="btn btn-outline btn-sm" id="mov-prev-page" ${res.page <= 1 ? "disabled" : ""}>← Sebelumnya</button>
            <span class="mono text-secondary" style="font-size:12.5px;">Halaman ${res.page} / ${res.totalPages}</span>
            <button type="button" class="btn btn-outline btn-sm" id="mov-next-page" ${res.page >= res.totalPages ? "disabled" : ""}>Berikutnya →</button>
          </div>
        ` : ""}
      `;

      wrap.querySelectorAll("[data-gl-movie]").forEach((el) => {
        el.addEventListener("mouseenter", () => {
          const m = res.results.find((x) => x.tmdbId === Number(el.getAttribute("data-gl-movie")));
          if (m && GL) GL.setThemeFromMovie(m);
        });
      });

      wrap.querySelectorAll("[data-cursor-poster]").forEach((el) => {
        el.addEventListener("mouseenter", () => showCursorPreview(el.getAttribute("data-cursor-poster"), true));
        el.addEventListener("mouseleave", hideCursorPreview);
      });

      const prevBtn = document.getElementById("mov-prev-page");
      const nextBtn = document.getElementById("mov-next-page");
      if (prevBtn) prevBtn.addEventListener("click", () => { page = Math.max(1, page - 1); window.scrollTo({ top: 0, behavior: "smooth" }); loadGrid(); });
      if (nextBtn) nextBtn.addEventListener("click", () => { page = Math.min(res.totalPages, page + 1); window.scrollTo({ top: 0, behavior: "smooth" }); loadGrid(); });
    }

    async function loadGrid() {
      const wrap = document.getElementById("mov-grid-wrap");
      if (!wrap) return;
      const myFetch = ++fetchTok;

      if (T.isLive()) {
        wrap.innerHTML = `
          <div class="lens-wall">
            ${Array.from({ length: 8 }, () => `
              <div>
                <div class="skel" style="aspect-ratio:2/3;width:100%;"></div>
                <div class="skel" style="height:15px;width:80%;margin-top:12px;"></div>
                <div class="skel" style="height:13px;width:50%;margin-top:8px;"></div>
              </div>
            `).join("")}
          </div>
        `;
      }

      const res = q.trim()
        ? await T.searchMovies(q.trim(), page, genreId)
        : await T.listMovies(tab, page, genreId);

      if (myRouteTok !== routeRenderToken || myFetch !== fetchTok) return;
      lastRes = res;
      drawResults(res);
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
            <div class="skel" style="width:180px;aspect-ratio:2/3;"></div>
            <div style="display:grid;gap:12px;">
              <div class="skel" style="height:14px;width:200px;"></div>
              <div class="skel" style="height:44px;width:70%;"></div>
              <div class="skel" style="height:70px;width:90%;"></div>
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

    if (GL) GL.setThemeFromMovie(movie);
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
            <div style="width:190px;max-width:100%;">
              <div class="poster-frame" style="border-color:var(--border-hairline);">
                <img src="${movie.posterUrl}" alt="${esc(movie.title)}" />
              </div>
            </div>
            <div>
              <div class="mono" style="font-size:11.5px;color:var(--gold-primary);letter-spacing:0.12em;">
                ${esc((movie.releaseDate || "").slice(0, 4) || "—")}${movie.runtimeMins ? ` • ${movie.runtimeMins} MNT` : ""} • ${esc(movie.ageRating || "13+")}${movie.director ? ` • ${esc(movie.director)}` : ""}
              </div>
              <h1 class="serif-display" style="font-size:clamp(40px,5.2vw,64px);line-height:0.96;margin-top:10px;">${formatDisplayTitle(movie.title)}</h1>
              <div class="mono text-secondary" style="font-size:11.5px;letter-spacing:0.12em;text-transform:uppercase;margin-top:12px;">
                ${(movie.genres || []).map((g) => esc(g.name)).join(" · ")}
              </div>
              <p class="text-secondary" style="margin-top:16px;max-width:64ch;font-size:15px;line-height:1.65;">${esc(movie.overview)}</p>

              <div style="display:flex;flex-wrap:wrap;align-items:center;gap:28px;margin-top:22px;">
                <div>
                  <div class="meta" style="font-size:10px;">Komunitas Nontonweh</div>
                  <div style="display:flex;align-items:center;gap:8px;margin-top:4px;">
                    ${freshStats.avg ? `${renderStars(freshStats.avg, 16)} <span class="mono text-gold-bright" style="font-weight:700;">${freshStats.avg.toFixed(1)}</span> <span class="text-muted" style="font-size:12px;">(${freshStats.count})</span>` : `<span class="text-muted" style="font-size:13px;">Belum ada ulasan</span>`}
                  </div>
                </div>
                <div>
                  <div class="meta" style="font-size:10px;">TMDB</div>
                  <div class="mono" style="font-size:17px;font-weight:700;margin-top:4px;color:var(--text-primary);">${Number(movie.tmdbRating || 0).toFixed(1)} <span class="text-muted" style="font-size:12px;font-weight:400;">/ 10</span></div>
                </div>
              </div>

              <div style="display:flex;flex-wrap:wrap;gap:10px;margin-top:26px;">
                ${hasShowtimes ? `<button type="button" class="btn btn-primary" id="hero-book-btn">Beli Tiket</button>` : ""}
                <button type="button" class="btn btn-outline-light" id="hero-review-btn">★ Log / Ulas Film</button>
                <button type="button" class="btn btn-outline-light" id="hero-watchlist-btn">${freshWatch ? "✓ Di Watchlist" : "+ Watchlist"}</button>
                ${movie.trailerKey ? `<button type="button" class="btn btn-outline-gold" id="hero-trailer-btn">▶ Tonton Trailer</button>` : ""}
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
          panel.innerHTML = `<div class="news-cols" style="padding-top:0;">${relatedArticles.map((a) => renderArticleCardHtml(a, freshState)).join("")}</div>`;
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
            <div style="padding-block:18px;border-bottom:1px solid var(--line-subtle);display:flex;flex-wrap:wrap;gap:28px;align-items:center;justify-content:space-between;">
              <div style="min-width:220px;max-width:420px;flex:1;">
                <div class="meta">Distribusi Rating Komunitas (0.5 — 5.0)</div>
                <div class="histogram">
                  ${Object.entries(freshStats.bins).map(([k, cnt]) => {
                    const pct = cnt ? Math.max(14, Math.round((cnt / maxBin) * 100)) : 6;
                    const cls = !cnt ? "zero" : (cnt === maxBin ? "peak" : "");
                    return `<div class="hist-bar-wrap" title="${k} ★ (${cnt} ulasan)"><div class="hist-bar ${cls}" style="height:${pct}%"></div></div>`;
                  }).join("")}
                </div>
                <div style="display:flex;justify-content:space-between;font-size:11px;" class="mono text-muted">
                  <span>0.5★</span><span>2.5★</span><span>5.0★</span>
                </div>
              </div>
              <div style="display:flex;flex-wrap:wrap;gap:16px;align-items:center;">
                <select id="rev-sort-sel" class="city-select">
                  <option value="recent" ${revSort === "recent" ? "selected" : ""}>Terbaru</option>
                  <option value="popular" ${revSort === "popular" ? "selected" : ""}>Terpopuler</option>
                  <option value="highest" ${revSort === "highest" ? "selected" : ""}>Rating Tertinggi</option>
                </select>
                <button type="button" class="btn btn-outline-gold btn-sm" id="tab-write-rev">+ Tulis Ulasan</button>
              </div>
            </div>

            ${visibleRevs.length ? `
              <div>
                ${visibleRevs.map((r) => {
                  const rUser = freshState.users.find((u) => u.id === r.userId);
                  const liked = freshUser && r.likes.includes(freshUser.id);
                  const isOwn = freshUser && r.userId === freshUser.id;
                  const canDel = freshUser && (isOwn || freshUser.role === "ADMIN");
                  return `
                    <div style="padding-block:20px;border-bottom:1px solid var(--line-subtle);">
                      <div style="display:flex;flex-wrap:wrap;justify-content:space-between;gap:8px;align-items:center;">
                        <div style="display:flex;align-items:center;gap:10px;">
                          <a href="/u/${esc(rUser?.username || "")}" data-link style="font-weight:600;">${esc(rUser?.name || "Pengguna")}</a>
                          ${renderStars(r.rating, 14)}
                          <span class="mono text-gold-bright" style="font-size:12.5px;font-weight:600;">${r.rating.toFixed(1)}</span>
                          ${r.isRewatch ? `<span class="meta" style="font-size:10px;">↻ Tonton Ulang</span>` : ""}
                        </div>
                        <span class="text-muted mono" style="font-size:11px;">Ditonton ${formatDateID(r.watchedDate, true)}</span>
                      </div>
                      ${r.body ? (r.containsSpoilers ? `
                        <div class="spoiler-wrap" data-spoiler-box style="margin-top:10px;">
                          <p class="spoiler-blurred">${esc(r.body)}</p>
                          <div class="spoiler-overlay"><button type="button" class="btn btn-outline-gold btn-sm" data-reveal-spoiler>Mengandung Spoiler — Klik untuk Membaca</button></div>
                        </div>
                      ` : `<p class="text-secondary" style="margin-top:10px;max-width:72ch;">${esc(r.body)}</p>`) : ""}
                      <div style="display:flex;align-items:center;gap:12px;margin-top:12px;">
                        <button type="button" class="btn btn-ghost btn-sm" data-like-rev="${r.id}" style="${liked ? "color:var(--gold-bright);font-weight:700;" : ""}">♥ ${r.likes.length}</button>
                        ${isOwn ? `<button type="button" class="btn btn-ghost btn-sm" data-edit-rev="${r.id}">Edit</button>` : ""}
                        ${canDel ? `<button type="button" class="btn btn-ghost btn-sm" data-del-rev="${r.id}" style="color:var(--danger);">Hapus</button>` : ""}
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
  // PAGE 7: CENTRALIZED TICKETS (/tickets) — Calm Screening Matrix
  // =========================================================================
  function renderTicketsPage(root) {
    const state = S.loadState();
    const user = S.getCurrentUser(state);
    const cities = S.getCities();
    const myActiveTickets = user
      ? state.bookings.filter((b) => b.userId === user.id && (b.status === "CONFIRMED" || b.status === "PENDING")).length
      : 0;

    root.innerHTML = `
      <div class="container page-top-pad" style="padding-bottom:18px;">
        <div style="display:flex;flex-wrap:wrap;justify-content:space-between;align-items:baseline;gap:16px;">
          <div style="display:flex;flex-wrap:wrap;align-items:baseline;gap:14px;">
            <h1 class="section-page-title">Jadwal &amp; <em>Tiket</em></h1>
            <span class="mono text-secondary" style="font-size:13px;">${esc(state.selectedCity)}</span>
          </div>
          <a href="/tickets/my-tickets" data-link class="section-link">Tiket saya${myActiveTickets ? ` (${myActiveTickets})` : ""} <i data-lucide="arrow-right" class="icon-14"></i></a>
        </div>
      </div>
      <div id="tickets-matrix-root"></div>
    `;

    const matrixRoot = document.getElementById("tickets-matrix-root");
    renderShowtimeMatrix(matrixRoot, { city: state.selectedCity });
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
    let showSweetSpot = false;
    const midRowStart = Math.floor(studio.layout.rows.length * 0.35);
    const midRowEnd = Math.ceil(studio.layout.rows.length * 0.72);
    const midColStart = Math.max(2, Math.floor(studio.layout.cols * 0.25));
    const midColEnd = Math.min(studio.layout.cols - 1, Math.ceil(studio.layout.cols * 0.75));

    function paint() {
      const subtotal = selected.length * showtime.priceIdr;
      const fee = selected.length * S.SERVICE_FEE_PER_SEAT;
      const total = subtotal + fee;

      root.innerHTML = `
        <div class="theater-page">
          <div class="container" style="padding-top:14px;">
            <div style="display:flex;flex-wrap:wrap;justify-content:space-between;align-items:center;gap:10px;">
              <a href="/tickets" data-link class="meta-gold">← Ganti Jadwal</a>
              <button type="button" class="btn btn-outline btn-sm" id="btn-toggle-sweet-spot" style="${showSweetSpot ? "border-color:var(--gold);color:var(--gold-bright);" : ""}">
                <i data-lucide="sparkles" class="icon-14"></i>${showSweetSpot ? "Sweet Spot Aktif" : "Tampilkan Sweet Spot"}
              </button>
            </div>
            <div style="display:flex;flex-wrap:wrap;justify-content:space-between;align-items:flex-end;gap:14px;margin-top:12px;padding-bottom:16px;border-bottom:1px solid var(--line);">
              <div>
                <h1 class="serif-display" style="font-size:clamp(30px,4vw,44px);">${esc(movie?.title || "")}</h1>
                <div class="text-secondary" style="font-size:14px;margin-top:4px;">
                  ${esc(cinema.name)} · <span class="mono text-gold">${esc(formatStudioLabel(studio))}</span>
                </div>
              </div>
              <div class="mono" style="text-align:right;font-size:13px;color:var(--text-primary);">
                <div>${formatDateID(showtime.dateKey, true)} · <strong style="color:var(--gold-bright);">${esc(showtime.timeStr)} WIB</strong></div>
                <div class="text-secondary nowrap" style="margin-top:2px;">${formatRupiah(showtime.priceIdr)} / kursi</div>
              </div>
            </div>

            <div class="screen-arc">
              <svg viewBox="0 0 560 36" width="100%" height="36" aria-hidden="true">
                <defs>
                  <linearGradient id="screenGold" x1="0%" y1="0%" x2="100%" y2="0%">
                    <stop offset="0%" stop-color="#CFA958" stop-opacity="0.1"/>
                    <stop offset="50%" stop-color="#EAD190" stop-opacity="0.85"/>
                    <stop offset="100%" stop-color="#CFA958" stop-opacity="0.1"/>
                  </linearGradient>
                </defs>
                <path d="M 24 28 Q 280 2 536 28" fill="none" stroke="url(#screenGold)" stroke-width="2.5" stroke-linecap="round"/>
              </svg>
              <div class="mono" style="font-size:10.5px;letter-spacing:0.28em;color:var(--text-muted);margin-top:-6px;">LAYAR BIOSKOP</div>
            </div>

            <div class="seat-scroll" id="seat-scroller" style="text-align:center;">
              <div class="seat-grid-wrap">
                ${studio.layout.rows.map((row, rIdx) => {
                  let cells = `<span class="seat-row-label sticky-left">${row}</span>`;
                  for (let c = 1; c <= studio.layout.cols; c++) {
                    if (aisleSet.has(c - 1)) cells += `<span class="seat-aisle"></span>`;
                    const label = `${row}${c}`;
                    const isSweet = showSweetSpot && rIdx >= midRowStart && rIdx <= midRowEnd && c >= midColStart && c <= midColEnd;
                    if (disabledSet.has(label)) {
                      cells += `<span class="seat-gap"></span>`;
                    } else if (soldSet.has(label)) {
                      cells += `<button type="button" class="seat-btn sold" disabled title="${label} — Terjual">×</button>`;
                    } else if (lockedSet.has(label)) {
                      cells += `<button type="button" class="seat-btn locked" disabled title="${label} — Sedang dikunci">•</button>`;
                    } else {
                      const isSel = selected.includes(label);
                      cells += `<button type="button" class="seat-btn ${isSel ? "selected" : ""} ${isSweet ? "sweet-spot" : ""}" data-seat="${label}" title="Kursi ${label}">${c}</button>`;
                    }
                  }
                  cells += `<span class="seat-row-label">${row}</span>`;
                  return `<div class="seat-row">${cells}</div>`;
                }).join("")}
              </div>
            </div>

            <div class="seat-legend-grid">
              <span style="display:inline-flex;align-items:center;gap:7px;"><span style="width:14px;height:14px;background:var(--seat-available);border:1px solid var(--line-strong);display:inline-block;flex-shrink:0;"></span> Tersedia</span>
              <span style="display:inline-flex;align-items:center;gap:7px;"><span style="width:14px;height:14px;background:var(--seat-selected);display:inline-block;flex-shrink:0;"></span> Pilihanmu</span>
              <span style="display:inline-flex;align-items:center;gap:7px;"><span style="width:14px;height:14px;background:var(--seat-locked);border:1px solid var(--gold-dim);display:inline-block;flex-shrink:0;"></span> Dikunci Lain</span>
              <span style="display:inline-flex;align-items:center;gap:7px;"><span style="width:14px;height:14px;background:var(--seat-sold);border:1px solid var(--line);display:inline-block;flex-shrink:0;"></span> Terjual</span>
            </div>
          </div>

          <div class="seat-sticky-bar">
            <div class="container" style="display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:12px;">
              <div>
                <div class="text-muted" style="font-size:11px;">Kursi terpilih (maks. 6)</div>
                <div class="mono" style="font-size:14.5px;font-weight:600;margin-top:2px;color:var(--gold-bright);">
                  ${selected.length ? esc(selected.join(", ")) : `<span style="color:var(--text-muted);font-weight:400;">Belum ada kursi</span>`}
                </div>
              </div>
              <div style="display:flex;align-items:center;gap:16px;">
                <div style="text-align:right;">
                  <div class="text-muted" style="font-size:11px;">Total (+ layanan)</div>
                  <div class="mono nowrap" style="font-size:17px;font-weight:600;color:var(--text-primary);">${formatRupiah(total)}</div>
                </div>
                <button type="button" class="btn btn-primary" id="btn-lock-seats" ${selected.length ? "" : "disabled"}>Kunci Kursi</button>
              </div>
            </div>
          </div>
        </div>
      `;

      refreshIcons();
      const scroller = document.getElementById("seat-scroller");
      if (scroller && !scroller.dataset.centered) {
        scroller.scrollLeft = Math.max(0, (scroller.scrollWidth - scroller.clientWidth) / 2);
        scroller.dataset.centered = "1";
      }
      document.getElementById("btn-toggle-sweet-spot").addEventListener("click", () => {
        showSweetSpot = !showSweetSpot;
        paint();
      });

      root.querySelectorAll("[data-seat]").forEach((btn) => {
        btn.addEventListener("click", () => {
          if (GL && GL.foley) GL.foley.play("tick");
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
      <div class="container page-top-pad">
        <div class="reading-col">
          <div class="meta">Simulasi Checkout • Kunci Kursi Aktif</div>
          <h1 style="font-size:34px;margin-top:6px;">Selesaikan Pembayaran</h1>

          ${isPending ? `
            <div style="margin-top:18px;padding:13px 18px;background:var(--bg-elevated);border-left:2px solid var(--gold);color:var(--text-primary);display:flex;justify-content:space-between;align-items:center;gap:12px;">
              <span style="font-size:13.5px;">Kursi <strong style="color:var(--gold-bright);">${esc(booking.seats.join(", "))}</strong> dikunci untukmu</span>
              <span class="mono nowrap" id="checkout-timer" style="font-size:15px;font-weight:600;color:var(--gold-bright);">--:--</span>
            </div>
          ` : `
            <div class="empty-box" style="margin-top:18px;">
              Status transaksi: <strong>${esc(STATUS_LABEL[booking.status] || booking.status)}</strong>.
              <div style="margin-top:12px;"><a href="/tickets/my-tickets" data-link class="btn btn-dark btn-sm">Lihat Tiket Saya</a></div>
            </div>
          `}

          <div class="card" style="padding:22px;margin-top:20px;border-color:var(--line);">
            <div style="display:flex;gap:16px;align-items:center;padding-bottom:16px;border-bottom:1px solid var(--line);">
              <img src="${movie?.posterUrl || "/assets/poster-fallback.svg"}" data-hydrate-poster="${booking.movieTmdbId}" alt="" style="width:62px;height:92px;object-fit:cover;flex-shrink:0;" />
              <div style="min-width:0;">
                <div class="mono text-gold" style="font-size:11.5px;letter-spacing:0.08em;">KODE: ${esc(booking.bookingCode)}</div>
                <h2 class="serif-display" style="font-size:28px;margin-top:4px;line-height:1.05;">${esc(movie?.title || "")}</h2>
                <div class="text-secondary" style="font-size:13.5px;margin-top:4px;">${esc(cinema?.name || "")} · ${esc(formatStudioLabel(studio))}</div>
                <div class="mono" style="font-size:12.5px;margin-top:5px;">${formatDateID(booking.dateKey, true)} · ${esc(booking.timeStr)} WIB · Kursi: <strong style="color:var(--gold-bright);">${esc(booking.seats.join(", "))}</strong></div>
              </div>
            </div>

            <div style="display:grid;gap:10px;padding-top:16px;font-size:14.5px;">
              <div style="display:flex;justify-content:space-between;gap:12px;">
                <span class="text-secondary">Tiket (${booking.seatCount} × ${formatRupiah(booking.pricePerSeat)})</span>
                <span class="mono nowrap">${formatRupiah(booking.ticketSubtotal)}</span>
              </div>
              <div style="display:flex;justify-content:space-between;gap:12px;">
                <span class="text-secondary">Biaya layanan platform (${booking.seatCount} × Rp\u00A04.000)</span>
                <span class="mono nowrap">${formatRupiah(booking.serviceFeeIdr)}</span>
              </div>
              <div style="display:flex;justify-content:space-between;gap:12px;padding-top:12px;border-top:1px solid var(--line);font-weight:700;font-size:16px;">
                <span>Total Pembayaran</span>
                <span class="mono nowrap text-gold-bright">${formatRupiah(booking.totalAmountIdr)}</span>
              </div>
            </div>
          </div>

          ${isPending ? `
            <div class="card" style="padding:22px;margin-top:18px;border-color:var(--line);">
              <div class="meta" style="margin-bottom:14px;">Metode Pembayaran (Simulasi Instan)</div>
              <div class="pay-methods-grid">
                ${[["QRIS", "QRIS Instan"], ["VA_BCA", "Virtual Account BCA"], ["GOPAY", "GoPay"], ["OVO", "OVO"]].map(([code, label]) => `
                  <label class="card pay-method-option" style="padding:13px 14px;cursor:pointer;display:flex;align-items:center;gap:10px;border-color:${code === selectedMethod ? "var(--line-gold)" : "var(--line)"};background:${code === selectedMethod ? "var(--bg-elevated)" : "var(--bg-surface)"};">
                    <input type="radio" name="pay_method" value="${code}" ${code === selectedMethod ? "checked" : ""} style="accent-color:var(--gold);" />
                    <span style="font-size:14px;font-weight:500;">${label}</span>
                  </label>
                `).join("")}
              </div>

              <div style="display:flex;flex-wrap:wrap;gap:10px;justify-content:space-between;margin-top:22px;">
                <button type="button" class="btn btn-danger-outline" id="btn-cancel-booking">Batalkan &amp; Lepas Kursi</button>
                <button type="button" class="btn btn-primary" id="btn-confirm-booking">Konfirmasi Pembayaran</button>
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
        r.addEventListener("change", (e) => {
          selectedMethod = e.target.value;
          root.querySelectorAll(".pay-method-option").forEach((lbl) => {
            const inp = lbl.querySelector("input");
            const active = inp && inp.value === selectedMethod;
            lbl.style.borderColor = active ? "var(--border-gold-strong)" : "var(--border-subtle)";
            lbl.style.background = active ? "var(--bg-elevated)" : "var(--bg-surface)";
          });
        });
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
      <div class="container page-top-pad">
        <div style="display:flex;flex-wrap:wrap;justify-content:space-between;align-items:flex-end;gap:14px;padding-bottom:18px;border-bottom:1px solid var(--line);">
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
            const statusColor = b.status === "CONFIRMED" ? "var(--gold-bright)" : b.status === "PENDING" ? "var(--gold)" : "var(--text-muted)";
            return `
              <div class="card" style="padding:18px 20px;border-color:var(--line);display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:16px;">
                <div style="display:flex;gap:14px;align-items:center;">
                  <img src="${m?.posterUrl || "/assets/poster-fallback.svg"}" data-hydrate-poster="${b.movieTmdbId}" alt="" style="width:54px;height:80px;object-fit:cover;flex-shrink:0;" />
                  <div>
                    <div style="display:flex;align-items:center;gap:10px;flex-wrap:wrap;">
                      <span class="mono text-gold-bright" style="font-size:12px;font-weight:600;letter-spacing:0.06em;">${esc(b.bookingCode)}</span>
                      <span class="verdict-tag" style="color:${statusColor};">${esc(STATUS_LABEL[b.status] || b.status)}</span>
                    </div>
                    <h3 class="serif-display" style="font-size:26px;margin-top:4px;line-height:1.05;">${esc(m?.title || `Film #${b.movieTmdbId}`)}</h3>
                    <div class="text-secondary" style="font-size:13px;margin-top:3px;">${esc(c?.name || "")} · ${esc(formatStudioLabel(st))} · ${formatDateID(b.dateKey, true)} ${esc(b.timeStr)} WIB</div>
                    <div class="mono" style="font-size:12.5px;margin-top:4px;">Kursi: <strong style="color:var(--gold-bright);">${esc(b.seats.join(", "))}</strong> · <span class="nowrap">${formatRupiah(b.totalAmountIdr)}</span></div>
                  </div>
                </div>
                <div style="display:flex;gap:8px;">
                  ${b.status === "CONFIRMED" ? `<button type="button" class="btn btn-primary btn-sm" data-open-eticket="${b.id}">Lihat QR E-Ticket</button>` : ""}
                  ${b.status === "PENDING" ? `<a href="/tickets/checkout/${b.id}" data-link class="btn btn-outline-gold btn-sm">Lanjut Bayar</a>` : ""}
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

    // Accurate Genre favorit share (count / totalGenreTags * 100 — proportional, never all 100%)
    const genreCounts = new Map();
    let totalGenreTags = 0;
    reviews.forEach((r) => {
      const m = S.getMovie(r.tmdbId, r.movieSnapshot);
      (m?.genres || []).forEach((g) => {
        if (!g?.name) return;
        genreCounts.set(g.name, (genreCounts.get(g.name) || 0) + 1);
        totalGenreTags++;
      });
    });
    const topGenres = Array.from(genreCounts.entries())
      .sort((a, b) => b[1] - a[1])
      .slice(0, 4)
      .map(([name, count]) => ({
        name,
        count,
        pct: totalGenreTags ? Math.round((count / totalGenreTags) * 100) : 0,
      }));

    let tab = "diary";

    function paint() {
      root.innerHTML = `
        <div class="container page-top-pad" style="padding-bottom:84px;">
          <div style="display:flex;flex-wrap:wrap;justify-content:space-between;align-items:center;gap:20px;padding-bottom:24px;border-bottom:1px solid var(--line);">
            <div style="display:flex;align-items:center;gap:18px;">
              <div class="avatar-btn" style="width:60px;height:60px;font-size:24px;cursor:default;">${esc(profile.name.charAt(0).toUpperCase())}</div>
              <div>
                <div class="meta">@${esc(profile.username)} · ${esc(profile.role)}</div>
                <h1 class="serif-display" style="font-size:clamp(34px,4vw,46px);margin-top:4px;">${esc(profile.name)}</h1>
                ${profile.bio ? `<p class="text-secondary" style="font-size:14px;margin-top:4px;max-width:52ch;">${esc(profile.bio)}</p>` : ""}
              </div>
            </div>
            <div style="display:flex;gap:28px;text-align:center;">
              <div><div class="mono" style="font-size:22px;font-weight:600;">${reviews.length}</div><div class="text-muted" style="font-size:12px;">Film</div></div>
              <div><div class="mono text-gold-bright" style="font-size:22px;font-weight:600;">${avg}</div><div class="text-muted" style="font-size:12px;">Rata-rata ★</div></div>
              <div><div class="mono" style="font-size:22px;font-weight:600;">${watchlistIds.length}</div><div class="text-muted" style="font-size:12px;">Watchlist</div></div>
            </div>
          </div>

          ${topGenres.length ? `
            <div style="padding-block:20px;border-bottom:1px solid var(--line);">
              <div class="text-muted" style="font-size:12px;margin-bottom:12px;">Genre favorit (${totalGenreTags} tag dari ${reviews.length} film)</div>
              <div style="display:grid;gap:14px 28px;grid-template-columns:repeat(auto-fit,minmax(180px,1fr));">
                ${topGenres.map((g) => `
                  <div>
                    <div style="display:flex;justify-content:space-between;font-size:13px;">
                      <span style="color:var(--text-primary);font-weight:500;">${esc(g.name)}</span>
                      <span class="mono text-secondary">${g.pct}%</span>
                    </div>
                    <div class="genre-bar-track"><div class="genre-bar-fill" style="width:${g.pct}%"></div></div>
                  </div>
                `).join("")}
              </div>
            </div>
          ` : ""}

          <div class="tabs-bar" style="margin-top:10px;">
            <button type="button" class="tab-btn ${tab === "diary" ? "active" : ""}" data-p-tab="diary">Diary (${reviews.length})</button>
            <button type="button" class="tab-btn ${tab === "watchlist" ? "active" : ""}" data-p-tab="watchlist">Watchlist (${watchlistIds.length})</button>
            ${currentUser?.id === profile.id ? `<a href="/tickets/my-tickets" data-link class="tab-btn">Tiket saya →</a>` : ""}
          </div>

          <div style="margin-top:20px;">
            ${tab === "diary" ? (reviews.length ? `
              <div>
                ${reviews.map((r) => {
                  const m = S.getMovie(r.tmdbId, r.movieSnapshot);
                  return `
                    <div style="padding:16px 0;border-bottom:1px solid var(--line);display:flex;flex-wrap:wrap;gap:14px;align-items:center;justify-content:space-between;">
                      <div style="display:flex;gap:14px;align-items:center;flex:1;min-width:220px;">
                        <div class="mono text-muted" style="font-size:12px;width:82px;flex-shrink:0;">${formatDateID(r.watchedDate, true)}</div>
                        <a href="/movies/${r.tmdbId}" data-link style="width:42px;flex-shrink:0;">
                          <div class="poster-frame"><img src="${m?.posterUrl || "/assets/poster-fallback.svg"}" data-hydrate-poster="${r.tmdbId}" alt="" /></div>
                        </a>
                        <div>
                          <a href="/movies/${r.tmdbId}" data-link style="font-weight:600;font-size:15px;">${esc(m?.title || `Film #${r.tmdbId}`)}</a>
                          ${r.body ? `<p class="text-secondary" style="font-size:13.5px;margin-top:3px;">${r.containsSpoilers ? "[Mengandung spoiler]" : esc(r.body)}</p>` : ""}
                        </div>
                      </div>
                      <div style="display:flex;align-items:center;gap:8px;">
                        ${renderStars(r.rating, 14)}
                        <span class="mono text-gold-bright" style="font-size:13px;font-weight:600;">${r.rating.toFixed(1)}</span>
                      </div>
                    </div>
                  `;
                }).join("")}
              </div>
            ` : `<div class="empty-box">Belum ada film dicatat di diary.</div>`) : (watchlistIds.length ? `
              <div class="lens-wall">
                ${watchlistIds.map((id) => {
                  const m = S.getMovie(id);
                  if (!m) return `
                    <a href="/movies/${id}" data-link class="card" style="display:flex;align-items:center;justify-content:center;aspect-ratio:2/3;text-align:center;">
                      <span class="mono text-secondary">Film #${id}</span>
                    </a>`;
                  return `
                    <a href="/movies/${m.tmdbId}" data-link class="poster-card">
                      <div class="poster-frame poster-rim"><img src="${m.posterUrl}" data-hydrate-poster="${m.tmdbId}" alt="${esc(m.title)}" /></div>
                      <div class="poster-title">${esc(m.title)}</div>
                      <div class="poster-meta">
                        <span class="mono" style="font-size:12px;">${(m.releaseDate || "").slice(0, 4)}</span>
                        <span class="mono text-gold-bright" style="font-size:12.5px;">${Number(m.tmdbRating || 0).toFixed(1)}</span>
                      </div>
                    </a>
                  `;
                }).join("")}
              </div>
            ` : `<div class="empty-box">Watchlist masih kosong.</div>`)}
          </div>
        </div>
      `;

      hydrateLivePosters(root);
      root.querySelectorAll("[data-p-tab]").forEach((b) => b.addEventListener("click", () => { tab = b.getAttribute("data-p-tab"); paint(); }));
    }
    paint();
  }

  // =========================================================================
  // PAGE 12: AUTH (/auth/login & /auth/register)
  // =========================================================================
  function renderAuth(root, isRegister) {
    root.innerHTML = `
      <div class="container page-top-pad">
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
            <div style="margin-top:18px;padding-top:14px;border-top:1px solid var(--line-subtle);font-size:12.5px;" class="text-secondary">
              <div style="font-weight:600;color:var(--text-primary);margin-bottom:8px;">Isi otomatis akun demo (sandi: password123):</div>
              <div style="display:flex;gap:16px;flex-wrap:wrap;">
                <button type="button" class="filter-link" data-fill-email="member@nontonweh.id">Member</button>
                <button type="button" class="filter-link" data-fill-email="reviewer@nontonweh.id">Reviewer</button>
                <button type="button" class="filter-link" data-fill-email="admin@nontonweh.id">Admin</button>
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

  // ---- Main Render Dispatcher (Strict SPA Cleanup) ----
  function render() {
    cleanupRouteAnimations();
    routeRenderToken++;

    const route = getRoute();
    renderChrome(route);

    const root = document.getElementById("app");
    const p = route.path;

    const footer = document.getElementById("site-footer");
    const isSeatPage = p.startsWith("/tickets/showtimes/");
    footer.style.display = isSeatPage ? "none" : "block";
    document.body.classList.toggle("has-seat-bar", isSeatPage);

    if (p === "/") { renderHome(root); }
    else if (p === "/editorial") { renderEditorialList(root, route); }
    else if (p.startsWith("/editorial/")) { renderEditorialDetail(root, decodeURIComponent(p.slice("/editorial/".length))); }
    else if (p.startsWith("/studio/articles")) { renderStudio(root, route); }
    else if (p === "/movies") { renderMoviesCatalog(root, route); }
    else if (p.startsWith("/movies/")) { renderMovieDetail(root, p.slice("/movies/".length), route); }
    else if (p === "/tickets") { renderTicketsPage(root); }
    else if (p === "/tickets/my-tickets") { renderMyTickets(root, route); }
    else if (p.startsWith("/tickets/showtimes/")) { renderSeatMapPage(root, decodeURIComponent(p.slice("/tickets/showtimes/".length))); }
    else if (p.startsWith("/tickets/checkout/")) { renderCheckoutPage(root, decodeURIComponent(p.slice("/tickets/checkout/".length))); }
    else if (p.startsWith("/u/")) { renderProfile(root, decodeURIComponent(p.slice("/u/".length))); }
    else if (p === "/auth/login") { renderAuth(root, false); }
    else if (p === "/auth/register") { renderAuth(root, true); }
    else {
      root.innerHTML = `<div class="container page-top-pad"><div class="empty-box"><h1 class="serif-display" style="font-size:56px;">404</h1><p style="margin-top:8px;">Halaman tidak ditemukan.</p><a href="/" data-link class="btn btn-primary" style="margin-top:16px;">Ke Beranda</a></div></div>`;
    }
    hydrateLivePosters(root);
  }

  // ---- Boot: WebGL + Lenis + Opening Shutter + Render + Async TMDB Sync ----
  if (GL) GL.init("cinema-gl");
  initLenis();
  runBootSequence();
  render();
  T.init().then(() => {
    if (T.isLive()) {
      S.invalidateShowtimes();
      render();
    }
  });
})();
