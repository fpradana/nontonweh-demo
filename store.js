// LocalStorage Persistence & Domain Logic for Nontonweh Demo (with TMDB Live Support)
(function (global) {
  const STORAGE_KEY = "nontonweh_demo_state_v1";
  const SERVICE_FEE_PER_SEAT = 4000;
  const LOCK_DURATION_MS = 10 * 60 * 1000; // 10 menit

  const D = global.NontonwehData;
  let showtimesCache = null;
  let showtimesCacheKey = "";

  function getTMDB() {
    return global.NontonwehTMDB || null;
  }

  function getShowtimes() {
    const tmdb = getTMDB();
    const liveIds = tmdb ? tmdb.getLiveNowPlayingIds() : null;
    const key = liveIds ? liveIds.join(",") : "fallback";
    if (!showtimesCache || showtimesCacheKey !== key) {
      showtimesCache = D.generateRollingShowtimes(liveIds);
      showtimesCacheKey = key;
    }
    return showtimesCache;
  }

  function invalidateShowtimes() {
    showtimesCache = null;
    showtimesCacheKey = "";
  }

  function buildInitialState() {
    const showtimes = getShowtimes();
    const tomorrow = D.dateKeyOffset(1);
    const sampleShow =
      showtimes.find((s) => s.dateKey === tomorrow && s.cinemaId === "cin-4" && s.timeStr === "18:45") ||
      showtimes.find((s) => s.dateKey === tomorrow && s.timeStr === "18:45") ||
      showtimes[0];

    const sampleMovie = sampleShow ? getMovie(sampleShow.tmdbId) : null;
    const sampleBooking = sampleShow
      ? {
          id: "bkg-demo-1",
          bookingCode: "NW-8F2K9P",
          userId: "u-member",
          showtimeId: sampleShow.id,
          movieTmdbId: sampleShow.tmdbId,
          movieSnapshot: sampleMovie ? { title: sampleMovie.title, posterUrl: sampleMovie.posterUrl } : null,
          cinemaId: sampleShow.cinemaId,
          studioId: sampleShow.studioId,
          startsAt: sampleShow.startsAt,
          dateKey: sampleShow.dateKey,
          timeStr: sampleShow.timeStr,
          status: "CONFIRMED",
          seats: ["E6", "E7"],
          seatCount: 2,
          pricePerSeat: sampleShow.priceIdr,
          ticketSubtotal: sampleShow.priceIdr * 2,
          serviceFeeIdr: SERVICE_FEE_PER_SEAT * 2,
          totalAmountIdr: sampleShow.priceIdr * 2 + SERVICE_FEE_PER_SEAT * 2,
          paymentMethod: "QRIS",
          lockExpiresAt: new Date(Date.now() + LOCK_DURATION_MS).toISOString(),
          paidAt: new Date(Date.now() - 3600 * 1000).toISOString(),
          qrPayload: `NONTONWEH|NW-8F2K9P|${sampleShow.dateKey}|${sampleShow.timeStr}|E6,E7`,
          createdAt: new Date(Date.now() - 3700 * 1000).toISOString(),
        }
      : null;

    return {
      version: 1,
      currentUserId: "u-member",
      selectedCity: "Tangerang",
      users: JSON.parse(JSON.stringify(D.USERS_SEED)),
      articles: JSON.parse(JSON.stringify(D.ARTICLES_SEED)),
      comments: JSON.parse(JSON.stringify(D.COMMENTS_SEED)),
      reviews: JSON.parse(JSON.stringify(D.REVIEWS_SEED)),
      watchlists: {
        "u-member": [693134, 438631, 496243],
        "u-reviewer": [372058, 129],
        "u-admin": [120467],
      },
      bookings: sampleBooking ? [sampleBooking] : [],
    };
  }

  function loadState() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) {
        const init = buildInitialState();
        saveState(init);
        return init;
      }
      const parsed = JSON.parse(raw);
      if (!parsed || parsed.version !== 1) {
        const init = buildInitialState();
        saveState(init);
        return init;
      }
      return parsed;
    } catch {
      const init = buildInitialState();
      saveState(init);
      return init;
    }
  }

  function saveState(state) {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch (e) {
      console.warn("localStorage quota/unavailable:", e);
    }
  }

  function resetDemo() {
    const fresh = buildInitialState();
    saveState(fresh);
    return fresh;
  }

  function uid(prefix) {
    return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
  }

  function randomBookingCode() {
    const chars = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
    let code = "NW-";
    for (let i = 0; i < 6; i++) code += chars[Math.floor(Math.random() * chars.length)];
    return code;
  }

  function slugify(str) {
    return String(str)
      .toLowerCase()
      .replace(/[^a-z0-9\s-]/g, "")
      .trim()
      .replace(/\s+/g, "-")
      .slice(0, 70);
  }

  // ---- Helper Lookups ----
  function getMovie(tmdbId, fallbackSnapshot = null) {
    const id = Number(tmdbId);
    const tmdb = getTMDB();
    const cached = tmdb ? tmdb.getCachedMovie(id) : null;
    if (cached) return cached;
    const local = D.MOVIES.find((m) => m.tmdbId === id);
    if (local) return local;
    if (fallbackSnapshot) {
      return {
        tmdbId: id,
        title: fallbackSnapshot.title || `Film #${id}`,
        posterUrl: fallbackSnapshot.posterUrl || "",
        backdropUrl: fallbackSnapshot.backdropUrl || fallbackSnapshot.posterUrl || "",
        releaseDate: fallbackSnapshot.releaseDate || "",
        runtimeMins: fallbackSnapshot.runtimeMins || null,
        tmdbRating: fallbackSnapshot.tmdbRating || 0,
        ageRating: fallbackSnapshot.ageRating || "13+",
        director: fallbackSnapshot.director || "",
        genres: [],
        cast: [],
      };
    }
    return null;
  }

  function getCinema(id) {
    return D.CINEMAS.find((c) => c.id === id) || null;
  }

  function getStudio(id) {
    return D.STUDIOS.find((s) => s.id === id) || null;
  }

  function getBrand(code) {
    return D.BRANDS.find((b) => b.code === code) || null;
  }

  function getCities() {
    return Array.from(new Set(D.CINEMAS.map((c) => c.city)));
  }

  // ---- Auth ----
  function getCurrentUser(state = loadState()) {
    if (!state.currentUserId) return null;
    return state.users.find((u) => u.id === state.currentUserId) || null;
  }

  function switchUser(userId) {
    const state = loadState();
    state.currentUserId = userId || null;
    saveState(state);
    return getCurrentUser(state);
  }

  function login(email, password) {
    const state = loadState();
    const user = state.users.find(
      (u) => u.email.toLowerCase() === email.trim().toLowerCase() && u.password === password
    );
    if (!user) return { ok: false, error: "Email atau kata sandi tidak cocok." };
    state.currentUserId = user.id;
    saveState(state);
    return { ok: true, user };
  }

  function register({ name, username, email, password }) {
    const state = loadState();
    const cleanEmail = email.trim().toLowerCase();
    const cleanUser = username.trim().toLowerCase().replace(/[^a-z0-9_]/g, "");
    if (!name.trim() || !cleanUser || !cleanEmail || password.length < 6) {
      return { ok: false, error: "Lengkapi semua kolom (kata sandi minimal 6 karakter)." };
    }
    if (state.users.some((u) => u.email.toLowerCase() === cleanEmail)) {
      return { ok: false, error: "Email sudah terdaftar." };
    }
    if (state.users.some((u) => u.username.toLowerCase() === cleanUser)) {
      return { ok: false, error: "Username sudah dipakai." };
    }
    const newUser = {
      id: uid("u"),
      email: cleanEmail,
      username: cleanUser,
      name: name.trim(),
      role: "USER",
      password,
      bio: "Anggota baru komunitas Nontonweh.",
    };
    state.users.push(newUser);
    state.watchlists[newUser.id] = [];
    state.currentUserId = newUser.id;
    saveState(state);
    return { ok: true, user: newUser };
  }

  function setSelectedCity(city) {
    const state = loadState();
    state.selectedCity = city;
    saveState(state);
  }

  // ---- Editorial Articles & Comments ----
  function saveArticle(payload) {
    const state = loadState();
    const user = getCurrentUser(state);
    if (!user || (user.role !== "REVIEWER" && user.role !== "ADMIN")) {
      return { ok: false, error: "Hanya Reviewer atau Admin yang dapat mengelola artikel." };
    }
    const words = (payload.contentMd || "").trim().split(/\s+/).filter(Boolean).length;
    const readingTimeMins = Math.max(1, Math.round(words / 200));
    const linkedMovie = payload.tmdbId ? getMovie(payload.tmdbId) : null;
    const movieSnapshot = linkedMovie
      ? { title: linkedMovie.title, posterUrl: linkedMovie.posterUrl, backdropUrl: linkedMovie.backdropUrl }
      : null;

    if (payload.id) {
      const idx = state.articles.findIndex((a) => a.id === payload.id);
      if (idx === -1) return { ok: false, error: "Artikel tidak ditemukan." };
      const existing = state.articles[idx];
      if (user.role !== "ADMIN" && existing.authorId !== user.id) {
        return { ok: false, error: "Kamu hanya bisa mengedit artikel milikmu sendiri." };
      }
      state.articles[idx] = {
        ...existing,
        title: payload.title.trim(),
        subtitle: payload.subtitle.trim(),
        excerpt: payload.excerpt.trim(),
        contentMd: payload.contentMd,
        category: payload.category,
        tmdbId: payload.tmdbId ? Number(payload.tmdbId) : null,
        movieSnapshot: movieSnapshot || existing.movieSnapshot || null,
        editorialScore: payload.category === "REVIEW" && payload.editorialScore ? Number(payload.editorialScore) : null,
        verdict: payload.category === "REVIEW" && payload.verdict ? payload.verdict : null,
        hasSpoilers: Boolean(payload.hasSpoilers),
        status: payload.status,
        readingTimeMins,
        publishedAt: payload.status === "PUBLISHED" ? existing.publishedAt || new Date().toISOString() : existing.publishedAt,
      };
      saveState(state);
      return { ok: true, article: state.articles[idx] };
    } else {
      let baseSlug = slugify(payload.title) || uid("art");
      let slug = baseSlug;
      let n = 2;
      while (state.articles.some((a) => a.slug === slug)) slug = `${baseSlug}-${n++}`;
      const article = {
        id: uid("art"),
        slug,
        title: payload.title.trim(),
        subtitle: payload.subtitle.trim(),
        excerpt: payload.excerpt.trim(),
        contentMd: payload.contentMd,
        category: payload.category || "REVIEW",
        tmdbId: payload.tmdbId ? Number(payload.tmdbId) : null,
        movieSnapshot,
        authorId: user.id,
        editorialScore: payload.category === "REVIEW" && payload.editorialScore ? Number(payload.editorialScore) : null,
        verdict: payload.category === "REVIEW" && payload.verdict ? payload.verdict : null,
        hasSpoilers: Boolean(payload.hasSpoilers),
        status: payload.status || "PUBLISHED",
        readingTimeMins,
        publishedAt: payload.status === "PUBLISHED" ? new Date().toISOString() : null,
      };
      state.articles.unshift(article);
      saveState(state);
      return { ok: true, article };
    }
  }

  function deleteArticle(articleId) {
    const state = loadState();
    const user = getCurrentUser(state);
    const target = state.articles.find((a) => a.id === articleId);
    if (!target) return { ok: false, error: "Artikel tidak ditemukan." };
    if (!user || (user.role !== "ADMIN" && target.authorId !== user.id)) {
      return { ok: false, error: "Tidak punya izin menghapus artikel ini." };
    }
    state.articles = state.articles.filter((a) => a.id !== articleId);
    state.comments = state.comments.filter((c) => c.articleId !== articleId);
    saveState(state);
    return { ok: true };
  }

  function addComment({ articleId, content, parentId = null, containsSpoilers = false }) {
    const state = loadState();
    const user = getCurrentUser(state);
    if (!user) return { ok: false, error: "Masuk terlebih dahulu untuk berkomentar." };
    if (!content.trim()) return { ok: false, error: "Komentar tidak boleh kosong." };
    const comment = {
      id: uid("cmt"),
      articleId,
      userId: user.id,
      parentId: parentId || null,
      content: content.trim(),
      containsSpoilers: Boolean(containsSpoilers),
      votes: [],
      isDeleted: false,
      createdAt: new Date().toISOString(),
    };
    state.comments.push(comment);
    saveState(state);
    return { ok: true, comment };
  }

  function editComment(commentId, content) {
    const state = loadState();
    const user = getCurrentUser(state);
    const c = state.comments.find((x) => x.id === commentId);
    if (!c || !user || c.userId !== user.id) return { ok: false, error: "Tidak bisa mengedit komentar ini." };
    if (!content.trim()) return { ok: false, error: "Komentar tidak boleh kosong." };
    c.content = content.trim();
    c.edited = true;
    saveState(state);
    return { ok: true };
  }

  function deleteComment(commentId) {
    const state = loadState();
    const user = getCurrentUser(state);
    const c = state.comments.find((x) => x.id === commentId);
    if (!c || !user) return { ok: false };
    if (c.userId !== user.id && user.role !== "ADMIN" && user.role !== "REVIEWER") return { ok: false };
    c.isDeleted = true;
    c.content = "[Komentar telah dihapus]";
    saveState(state);
    return { ok: true };
  }

  function toggleCommentVote(commentId) {
    const state = loadState();
    const user = getCurrentUser(state);
    if (!user) return { ok: false, needAuth: true };
    const c = state.comments.find((x) => x.id === commentId);
    if (!c) return { ok: false };
    const idx = c.votes.indexOf(user.id);
    if (idx >= 0) c.votes.splice(idx, 1);
    else c.votes.push(user.id);
    saveState(state);
    return { ok: true };
  }

  // ---- Community Reviews & Watchlist ----
  function saveReview({ reviewId = null, tmdbId, rating, body, containsSpoilers, watchedDate, isRewatch }) {
    const state = loadState();
    const user = getCurrentUser(state);
    if (!user) return { ok: false, error: "Masuk terlebih dahulu untuk memberi ulasan." };
    const rVal = Number(rating);
    if (isNaN(rVal) || rVal < 0.5 || rVal > 5.0) return { ok: false, error: "Pilih rating antara 0.5 hingga 5.0 bintang." };
    const movie = getMovie(tmdbId);
    const movieSnapshot = movie ? { title: movie.title, posterUrl: movie.posterUrl } : null;

    if (reviewId) {
      const target = state.reviews.find((r) => r.id === reviewId && r.userId === user.id);
      if (!target) return { ok: false, error: "Ulasan tidak ditemukan." };
      target.rating = rVal;
      target.body = (body || "").trim();
      target.containsSpoilers = Boolean(containsSpoilers);
      target.watchedDate = watchedDate || target.watchedDate;
      target.isRewatch = Boolean(isRewatch);
      if (movieSnapshot) target.movieSnapshot = movieSnapshot;
      saveState(state);
      return { ok: true, review: target };
    }

    const rev = {
      id: uid("rev"),
      userId: user.id,
      tmdbId: Number(tmdbId),
      movieSnapshot,
      rating: rVal,
      body: (body || "").trim(),
      containsSpoilers: Boolean(containsSpoilers),
      watchedDate: watchedDate || D.dateKeyOffset(0),
      isRewatch: Boolean(isRewatch),
      likes: [],
      createdAt: new Date().toISOString(),
    };
    state.reviews.unshift(rev);
    saveState(state);
    return { ok: true, review: rev };
  }

  function deleteReview(reviewId) {
    const state = loadState();
    const user = getCurrentUser(state);
    const r = state.reviews.find((x) => x.id === reviewId);
    if (!r || !user) return { ok: false };
    if (r.userId !== user.id && user.role !== "ADMIN") return { ok: false };
    state.reviews = state.reviews.filter((x) => x.id !== reviewId);
    saveState(state);
    return { ok: true };
  }

  function toggleReviewLike(reviewId) {
    const state = loadState();
    const user = getCurrentUser(state);
    if (!user) return { ok: false, needAuth: true };
    const r = state.reviews.find((x) => x.id === reviewId);
    if (!r) return { ok: false };
    const idx = r.likes.indexOf(user.id);
    if (idx >= 0) r.likes.splice(idx, 1);
    else r.likes.push(user.id);
    saveState(state);
    return { ok: true };
  }

  function toggleWatchlist(tmdbId) {
    const state = loadState();
    const user = getCurrentUser(state);
    if (!user) return { ok: false, needAuth: true };
    const id = Number(tmdbId);
    const list = state.watchlists[user.id] || [];
    const idx = list.indexOf(id);
    let saved = false;
    if (idx >= 0) {
      list.splice(idx, 1);
      saved = false;
    } else {
      list.unshift(id);
      saved = true;
    }
    state.watchlists[user.id] = list;
    saveState(state);
    return { ok: true, saved };
  }

  function getMovieStats(tmdbId, state = loadState()) {
    const revs = state.reviews.filter((r) => r.tmdbId === Number(tmdbId));
    const bins = {};
    for (let s = 0.5; s <= 5.0; s += 0.5) bins[s.toFixed(1)] = 0;
    let sum = 0;
    revs.forEach((r) => {
      sum += r.rating;
      const k = r.rating.toFixed(1);
      if (bins[k] !== undefined) bins[k]++;
    });
    return {
      count: revs.length,
      avg: revs.length ? sum / revs.length : null,
      bins,
    };
  }

  // ---- Centralized Ticketing & Seat Locking ----
  function releaseExpiredLocks(state = loadState()) {
    const now = Date.now();
    let changed = false;
    state.bookings.forEach((b) => {
      if (b.status === "PENDING" && new Date(b.lockExpiresAt).getTime() <= now) {
        b.status = "EXPIRED";
        changed = true;
      }
    });
    if (changed) saveState(state);
    return state;
  }

  function getShowtimeSeatsStatus(showtimeId) {
    const state = releaseExpiredLocks();
    const showtime = getShowtimes().find((s) => s.id === showtimeId);
    if (!showtime) return null;
    const studio = getStudio(showtime.studioId);
    const base = D.getSeedOccupiedSeats(showtimeId, studio.layout);

    const soldSet = new Set(base.sold);
    const lockedSet = new Set(base.locked);

    state.bookings
      .filter((b) => b.showtimeId === showtimeId)
      .forEach((b) => {
        if (b.status === "CONFIRMED") b.seats.forEach((s) => soldSet.add(s));
        else if (b.status === "PENDING") b.seats.forEach((s) => lockedSet.add(s));
      });

    soldSet.forEach((s) => lockedSet.delete(s));

    return {
      showtime,
      studio,
      cinema: getCinema(showtime.cinemaId),
      brand: getBrand(showtime.brandCode),
      movie: getMovie(showtime.tmdbId),
      sold: Array.from(soldSet),
      locked: Array.from(lockedSet),
    };
  }

  function lockSeats(showtimeId, seats) {
    const state = releaseExpiredLocks();
    const user = getCurrentUser(state);
    if (!user) return { ok: false, needAuth: true, error: "Masuk terlebih dahulu untuk memesan kursi." };
    if (!Array.isArray(seats) || seats.length === 0 || seats.length > 6) {
      return { ok: false, error: "Pilih antara 1 hingga 6 kursi." };
    }
    const status = getShowtimeSeatsStatus(showtimeId);
    if (!status) return { ok: false, error: "Jadwal tidak ditemukan." };

    const occupied = new Set([...status.sold, ...status.locked]);
    const conflict = seats.filter((s) => occupied.has(s));
    if (conflict.length > 0) {
      return { ok: false, error: `Kursi ${conflict.join(", ")} sudah tidak tersedia.` };
    }

    const sortedSeats = [...seats].sort((a, b) => a.localeCompare(b, undefined, { numeric: true }));
    const subtotal = status.showtime.priceIdr * sortedSeats.length;
    const fee = SERVICE_FEE_PER_SEAT * sortedSeats.length;
    const bookingCode = randomBookingCode();
    const booking = {
      id: uid("bkg"),
      bookingCode,
      userId: user.id,
      showtimeId,
      movieTmdbId: status.showtime.tmdbId,
      movieSnapshot: status.movie ? { title: status.movie.title, posterUrl: status.movie.posterUrl } : null,
      cinemaId: status.showtime.cinemaId,
      studioId: status.showtime.studioId,
      startsAt: status.showtime.startsAt,
      dateKey: status.showtime.dateKey,
      timeStr: status.showtime.timeStr,
      status: "PENDING",
      seats: sortedSeats,
      seatCount: sortedSeats.length,
      pricePerSeat: status.showtime.priceIdr,
      ticketSubtotal: subtotal,
      serviceFeeIdr: fee,
      totalAmountIdr: subtotal + fee,
      paymentMethod: null,
      lockExpiresAt: new Date(Date.now() + LOCK_DURATION_MS).toISOString(),
      paidAt: null,
      qrPayload: null,
      createdAt: new Date().toISOString(),
    };
    state.bookings.unshift(booking);
    saveState(state);
    return { ok: true, booking };
  }

  function confirmBooking(bookingId, paymentMethod) {
    const state = releaseExpiredLocks();
    const user = getCurrentUser(state);
    const b = state.bookings.find((x) => x.id === bookingId);
    if (!b || !user || b.userId !== user.id) return { ok: false, error: "Transaksi tidak ditemukan." };
    if (b.status === "EXPIRED") return { ok: false, error: "Waktu kunci kursi sudah habis. Silakan pilih kursi ulang." };
    if (b.status !== "PENDING") return { ok: false, error: `Transaksi sudah berstatus ${b.status}.` };

    b.status = "CONFIRMED";
    b.paymentMethod = paymentMethod || "QRIS";
    b.paidAt = new Date().toISOString();
    b.qrPayload = `NONTONWEH|${b.bookingCode}|${b.dateKey}|${b.timeStr}|${b.seats.join(",")}`;
    saveState(state);
    return { ok: true, booking: b };
  }

  function cancelBooking(bookingId) {
    const state = releaseExpiredLocks();
    const user = getCurrentUser(state);
    const b = state.bookings.find((x) => x.id === bookingId);
    if (!b || !user || b.userId !== user.id) return { ok: false };
    if (b.status === "PENDING") {
      b.status = "CANCELLED";
      saveState(state);
    }
    return { ok: true, booking: b };
  }

  global.NontonwehStore = {
    SERVICE_FEE_PER_SEAT,
    loadState,
    saveState,
    resetDemo,
    getShowtimes,
    invalidateShowtimes,
    getMovie,
    getCinema,
    getStudio,
    getBrand,
    getCities,
    getCurrentUser,
    switchUser,
    login,
    register,
    setSelectedCity,
    saveArticle,
    deleteArticle,
    addComment,
    editComment,
    deleteComment,
    toggleCommentVote,
    saveReview,
    deleteReview,
    toggleReviewLike,
    toggleWatchlist,
    getMovieStats,
    releaseExpiredLocks,
    getShowtimeSeatsStatus,
    lockSeats,
    confirmBooking,
    cancelBooking,
  };
})(window);
