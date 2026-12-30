// Seed data & editorial artwork generator for Nontonweh Static Demo
(function (global) {
  const GENRES = {
    action: { id: 28, name: "Aksi" },
    adventure: { id: 12, name: "Petualangan" },
    animation: { id: 16, name: "Animasi" },
    comedy: { id: 35, name: "Komedi" },
    crime: { id: 80, name: "Kejahatan" },
    drama: { id: 18, name: "Drama" },
    family: { id: 10751, name: "Keluarga" },
    fantasy: { id: 14, name: "Fantasi" },
    history: { id: 36, name: "Sejarah" },
    music: { id: 10402, name: "Musik" },
    romance: { id: 10749, name: "Romantis" },
    scifi: { id: 878, name: "Fiksi Ilmiah" },
    thriller: { id: 53, name: "Cerita Seru" },
  };

  const RAW_MOVIES = [
    [693134, "now_playing", "Dune: Part Two", "Dune: Part Two", "2024-02-27", 167, 8.1, "13+", "Denis Villeneuve", "scifi,adventure", "Timothée Chalamet:Paul Atreides;Zendaya:Chani;Rebecca Ferguson:Lady Jessica;Austin Butler:Feyd-Rautha;Javier Bardem:Stilgar", "Paul Atreides bergabung dengan kaum Fremen untuk membalas kehancuran keluarganya, sambil berusaha mencegah masa depan kelam yang hanya bisa ia lihat."],
    [872585, "now_playing", "Oppenheimer", "Oppenheimer", "2023-07-19", 181, 8.1, "17+", "Christopher Nolan", "drama,history", "Cillian Murphy:J. Robert Oppenheimer;Emily Blunt:Kitty Oppenheimer;Matt Damon:Leslie Groves;Robert Downey Jr.:Lewis Strauss;Florence Pugh:Jean Tatlock", "Kisah fisikawan J. Robert Oppenheimer, Proyek Manhattan, dan beban moral dari lahirnya bom atom."],
    [569094, "now_playing", "Spider-Man: Across the Spider-Verse", "Spider-Man: Across the Spider-Verse", "2023-05-31", 140, 8.3, "SU", "Joaquim Dos Santos", "animation,action,adventure", "Shameik Moore:Miles Morales;Hailee Steinfeld:Gwen Stacy;Oscar Isaac:Miguel O'Hara;Jake Johnson:Peter B. Parker", "Miles Morales melintasi multisemesta dan berbenturan dengan para Spider-People soal cara menghadapi ancaman baru."],
    [1022789, "now_playing", "Inside Out 2", "Inside Out 2", "2024-06-11", 97, 7.6, "SU", "Kelsey Mann", "animation,family,comedy", "Amy Poehler:Joy;Maya Hawke:Anxiety;Phyllis Smith:Sadness;Lewis Black:Anger", "Riley memasuki masa remaja, dan emosi-emosi lama harus berbagi ruang kendali dengan pendatang baru bernama Anxiety."],
    [414906, "now_playing", "The Batman", "The Batman", "2022-03-01", 176, 7.7, "13+", "Matt Reeves", "crime,thriller,action", "Robert Pattinson:Bruce Wayne;Zoë Kravitz:Selina Kyle;Paul Dano:Riddler;Jeffrey Wright:James Gordon;Colin Farrell:Penguin", "Di tahun keduanya sebagai vigilante, Batman memburu pembunuh berteka-teki yang membongkar korupsi Gotham."],
    [361743, "now_playing", "Top Gun: Maverick", "Top Gun: Maverick", "2022-05-24", 131, 8.2, "13+", "Joseph Kosinski", "action,drama", "Tom Cruise:Maverick;Miles Teller:Rooster;Jennifer Connelly:Penny;Glen Powell:Hangman", "Maverick kembali melatih pilot muda untuk misi yang nyaris mustahil, termasuk putra mendiang sahabatnya."],
    [76600, "now_playing", "Avatar: The Way of Water", "Avatar: The Way of Water", "2022-12-14", 192, 7.6, "13+", "James Cameron", "scifi,adventure,action", "Sam Worthington:Jake Sully;Zoe Saldaña:Neytiri;Sigourney Weaver:Kiri;Kate Winslet:Ronal", "Keluarga Sully mencari perlindungan di antara klan laut Pandora ketika ancaman lama kembali."],
    [346698, "now_playing", "Barbie", "Barbie", "2023-07-19", 114, 7.0, "13+", "Greta Gerwig", "comedy,adventure,fantasy", "Margot Robbie:Barbie;Ryan Gosling:Ken;America Ferrera:Gloria;Kate McKinnon:Weird Barbie", "Barbie meninggalkan Barbie Land menuju dunia nyata dan mulai mempertanyakan arti menjadi diri sendiri."],
    [545611, "now_playing", "Everything Everywhere All at Once", "Everything Everywhere All at Once", "2022-03-24", 140, 7.8, "17+", "Daniel Kwan & Daniel Scheinert", "action,comedy,scifi", "Michelle Yeoh:Evelyn Wang;Ke Huy Quan:Waymond Wang;Stephanie Hsu:Joy Wang;Jamie Lee Curtis:Deirdre", "Seorang pemilik binatu yang kewalahan mendapati dirinya harus menjelajahi semesta paralel untuk menyelamatkan keluarganya."],
    [157336, "now_playing", "Interstellar", "Interstellar", "2014-11-05", 169, 8.4, "13+", "Christopher Nolan", "adventure,drama,scifi", "Matthew McConaughey:Cooper;Anne Hathaway:Brand;Jessica Chastain:Murph;Michael Caine:Professor Brand", "Saat Bumi sekarat, sekelompok astronaut menembus lubang cacing demi mencari rumah baru bagi manusia."],
    [438631, "upcoming", "Dune", "Dune", "2021-09-15", 155, 7.8, "13+", "Denis Villeneuve", "scifi,adventure", "Timothée Chalamet:Paul Atreides;Rebecca Ferguson:Lady Jessica;Oscar Isaac:Duke Leto;Jason Momoa:Duncan Idaho", "Pewaris keluarga Atreides tiba di planet gurun Arrakis, sumber zat paling berharga di alam semesta."],
    [27205, "upcoming", "Inception", "Inception", "2010-07-15", 148, 8.4, "13+", "Christopher Nolan", "action,scifi,adventure", "Leonardo DiCaprio:Cobb;Joseph Gordon-Levitt:Arthur;Elliot Page:Ariadne;Tom Hardy:Eames", "Pencuri rahasia bawah sadar ditawari penebusan bila berhasil menanamkan sebuah gagasan di benak targetnya."],
    [372058, "upcoming", "Your Name.", "君の名は。", "2016-08-26", 106, 8.5, "SU", "Makoto Shinkai", "animation,romance,drama", "Ryunosuke Kamiki:Taki;Mone Kamishiraishi:Mitsuha", "Dua remaja yang tak saling kenal mendadak bertukar tubuh, lalu berusaha menemukan satu sama lain."],
    [129, "upcoming", "Spirited Away", "千と千尋の神隠し", "2001-07-20", 125, 8.5, "SU", "Hayao Miyazaki", "animation,family,fantasy", "Rumi Hiiragi:Chihiro;Miyu Irino:Haku;Mari Natsuki:Yubaba", "Chihiro terjebak di dunia para roh dan harus bekerja di pemandian ajaib untuk menyelamatkan orang tuanya."],
    [496243, "library", "Parasite", "기생충", "2019-05-30", 133, 8.5, "17+", "Bong Joon-ho", "comedy,thriller,drama", "Song Kang-ho:Ki-taek;Lee Sun-kyun:Mr. Park;Cho Yeo-jeong:Yeon-gyo;Choi Woo-shik:Ki-woo;Park So-dam:Ki-jung", "Satu keluarga miskin menyusup satu per satu ke rumah keluarga kaya, sampai rahasia rumah itu terbuka."],
    [155, "library", "The Dark Knight", "The Dark Knight", "2008-07-16", 152, 8.5, "13+", "Christopher Nolan", "action,crime,drama", "Christian Bale:Bruce Wayne;Heath Ledger:Joker;Aaron Eckhart:Harvey Dent;Gary Oldman:James Gordon", "Batman menghadapi Joker, agen kekacauan yang menguji batas moral Gotham dan para pelindungnya."],
    [120467, "library", "The Grand Budapest Hotel", "The Grand Budapest Hotel", "2014-02-26", 100, 8.0, "17+", "Wes Anderson", "comedy,drama", "Ralph Fiennes:M. Gustave;Tony Revolori:Zero;Saoirse Ronan:Agatha;Adrien Brody:Dmitri", "Concierge legendaris dan pelayan mudanya terseret perebutan lukisan warisan di Eropa antara dua perang."],
    [244786, "library", "Whiplash", "Whiplash", "2014-10-10", 107, 8.4, "17+", "Damien Chazelle", "drama,music", "Miles Teller:Andrew;J.K. Simmons:Fletcher;Melissa Benoist:Nicole", "Drummer muda yang ambisius didorong melewati batas oleh instruktur yang kejam."],
  ];

  const PALETTES = [
    ["#14181E", "#D6CBB8", "#C9A44C"],
    ["#1E1614", "#E2D1B8", "#E5C76B"],
    ["#151C16", "#CFD6C2", "#C9A44C"],
    ["#1A1724", "#D8D0E4", "#E5C76B"],
    ["#211A12", "#E8D4B0", "#C9A44C"],
    ["#101D20", "#BED6D3", "#E5C76B"],
    ["#21141B", "#E4C8D0", "#C9A44C"],
    ["#17171B", "#DCD8CE", "#E5C76B"],
  ];

  const artworkCache = new Map();

  function escapeXml(s) {
    return String(s).replace(/[<>&"']/g, (c) => `&#${c.charCodeAt(0)};`);
  }

  function wrapLines(text, width) {
    const lines = [];
    for (const word of String(text).split(" ")) {
      const last = lines[lines.length - 1];
      if (last !== undefined && `${last} ${word}`.length <= width) {
        lines[lines.length - 1] = `${last} ${word}`;
      } else {
        lines.push(word);
      }
    }
    return lines;
  }

  function getArtworkDataUri(movie, kind = "poster") {
    const key = `${kind}:${movie.tmdbId}`;
    if (artworkCache.has(key)) return artworkCache.get(key);
    const [bg, ink, acc] = PALETTES[movie.tmdbId % PALETTES.length];
    const isPoster = kind === "poster";
    const w = isPoster ? 400 : 1280;
    const h = isPoster ? 600 : 720;
    const size = isPoster ? 42 : 70;
    const x = isPoster ? 32 : 72;
    const lines = wrapLines(movie.title, isPoster ? 14 : 24);
    const top = h - (isPoster ? 88 : 114) - (lines.length - 1) * size * 1.1;
    const year = (movie.releaseDate || "").slice(0, 4);
    const genreTag = (movie.genres[0] ? movie.genres[0].name : "FILM").toUpperCase();

    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">
      <rect width="${w}" height="${h}" fill="${bg}"/>
      <rect x="${isPoster ? 18 : 36}" y="${isPoster ? 18 : 36}" width="${w - (isPoster ? 36 : 72)}" height="${h - (isPoster ? 36 : 72)}" fill="none" stroke="${ink}" stroke-opacity=".16"/>
      <circle cx="${w * 0.74}" cy="${h * 0.30}" r="${h * 0.21}" fill="none" stroke="${ink}" stroke-opacity=".32" stroke-width="${isPoster ? 1.5 : 2}"/>
      <circle cx="${w * 0.74}" cy="${h * 0.30}" r="${h * 0.115}" fill="${ink}" fill-opacity=".14"/>
      <circle cx="${w * 0.74}" cy="${h * 0.30}" r="${h * 0.02}" fill="${acc}" fill-opacity=".85"/>
      <text x="${x}" y="${isPoster ? 52 : 84}" fill="${ink}" fill-opacity=".65" font-family="monospace" font-size="${isPoster ? 12 : 18}" letter-spacing="2">${escapeXml(year + " • " + genreTag)}</text>
      <line x1="${x}" x2="${w - x}" y1="${top - size - 8}" y2="${top - size - 8}" stroke="${ink}" stroke-opacity=".38"/>
      <g fill="${ink}" font-family="'Instrument Serif', Georgia, serif" font-size="${size}" font-weight="400">
        ${lines.map((l, i) => `<text x="${x}" y="${top + i * size * 1.1}">${escapeXml(l)}</text>`).join("")}
      </g>
      <text x="${x}" y="${h - (isPoster ? 38 : 56)}" fill="${ink}" fill-opacity=".72" font-family="monospace" font-size="${isPoster ? 13 : 20}" letter-spacing="1.5">${escapeXml((movie.director || "").toUpperCase())}</text>
    </svg>`;
    const uri = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
    artworkCache.set(key, uri);
    return uri;
  }

  const MOVIES = RAW_MOVIES.map(
    ([tmdbId, demoList, title, originalTitle, releaseDate, runtimeMins, tmdbRating, ageRating, director, genres, cast, overview]) => {
      const m = {
        tmdbId,
        demoList,
        title,
        originalTitle,
        releaseDate,
        runtimeMins,
        tmdbRating,
        ageRating,
        director,
        overview,
        genres: genres.split(",").map((k) => GENRES[k]),
        cast: cast.split(";").map((c) => {
          const [name = "", character = ""] = c.split(":");
          return { name, character };
        }),
      };
      m.posterUrl = getArtworkDataUri(m, "poster");
      m.backdropUrl = getArtworkDataUri(m, "still");
      return m;
    }
  );

  const USERS_SEED = [
    { id: "u-admin", email: "admin@nontonweh.id", username: "admin", name: "Admin Nontonweh", role: "ADMIN", password: "password123", bio: "Kurator katalog & operasional jadwal bioskop Nontonweh." },
    { id: "u-reviewer", email: "reviewer@nontonweh.id", username: "reviewer", name: "Raka Pradipta", role: "REVIEWER", password: "password123", bio: "Kritikus film editorial Nontonweh. Menyukai sinema fiksi ilmiah, neo-noir, dan tata suara teater." },
    { id: "u-member", email: "member@nontonweh.id", username: "member", name: "Sari Wulandari", role: "USER", password: "password123", bio: "Penonton akhir pekan rutin di Serpong & Jakarta. Mengoleksi tiket IMAX." },
  ];

  const BRANDS = [
    { id: "b-xxi", code: "XXI", name: "Cinema XXI", accentHex: "#B68D40" },
    { id: "b-cgv", code: "CGV", name: "CGV", accentHex: "#D93829" },
    { id: "b-cinepolis", code: "CINEPOLIS", name: "Cinépolis", accentHex: "#1E4D8C" },
    { id: "b-flix", code: "FLIX", name: "Flix Cinema", accentHex: "#D8D4CC" },
  ];

  const CLASS_CONFIG = {
    REGULAR: { name: "Regular", rows: 10, cols: 14, aisles: [3, 11], disabled: ["A1", "A2", "A13", "A14", "J7", "J8"], price: 45000 },
    IMAX: { name: "IMAX", rows: 10, cols: 16, aisles: [4, 12], disabled: ["A1", "A16", "J1", "J16"], price: 75000 },
    PREMIERE: { name: "The Premiere", rows: 8, cols: 8, aisles: [2, 4, 6], disabled: [], price: 100000 },
    VELVET: { name: "Velvet", rows: 8, cols: 8, aisles: [2, 4, 6], disabled: ["H1", "H8"], price: 120000 },
    VIP: { name: "VIP", rows: 8, cols: 10, aisles: [2, 8], disabled: ["A1", "A10"], price: 85000 },
  };

  const BRAND_PRICE_DELTA = { XXI: 5000, CGV: 10000, CINEPOLIS: 0, FLIX: -5000 };

  const RAW_CINEMAS = [
    ["XXI", "Plaza Senayan XXI", "Jakarta", "Jl. Asia Afrika No. 8, Senayan", ["REGULAR", "PREMIERE"]],
    ["CGV", "CGV Grand Indonesia", "Jakarta", "Jl. M.H. Thamrin No. 1, Menteng", ["REGULAR", "VELVET", "IMAX"]],
    ["CINEPOLIS", "Cinépolis Senayan Park", "Jakarta", "Jl. Gerbang Pemuda, Senayan", ["REGULAR", "VIP"]],
    ["XXI", "Summarecon Mall Serpong XXI", "Tangerang", "Jl. Boulevard Gading Serpong", ["REGULAR", "IMAX", "PREMIERE"]],
    ["CGV", "CGV AEON Mall BSD City", "Tangerang", "Jl. BSD Raya Utama, BSD City", ["REGULAR", "VELVET"]],
    ["FLIX", "Flix Cinema Alam Sutera", "Tangerang", "Jl. Jalur Sutera Barat, Alam Sutera", ["REGULAR", "VIP"]],
    ["XXI", "Trans Studio Mall XXI", "Bandung", "Jl. Gatot Subroto No. 289", ["REGULAR", "PREMIERE"]],
    ["CGV", "CGV Paris Van Java", "Bandung", "Jl. Sukajadi No. 131-139", ["REGULAR", "VELVET", "VIP"]],
    ["CINEPOLIS", "Cinépolis Istana Plaza", "Bandung", "Jl. Pasir Kaliki No. 121-123", ["REGULAR", "VIP"]],
    ["XXI", "Tunjungan Plaza XXI", "Surabaya", "Jl. Basuki Rachmat No. 8-12", ["REGULAR", "IMAX"]],
    ["CGV", "CGV Marvell City", "Surabaya", "Jl. Ngagel No. 123", ["REGULAR", "VELVET"]],
  ];

  const CINEMAS = [];
  const STUDIOS = [];

  RAW_CINEMAS.forEach(([brandCode, name, city, address, classes], ci) => {
    const cinemaId = `cin-${ci + 1}`;
    CINEMAS.push({ id: cinemaId, brandCode, name, city, address });
    classes.forEach((studioClass, si) => {
      const cfg = CLASS_CONFIG[studioClass];
      const rows = Array.from({ length: cfg.rows }, (_, i) => String.fromCharCode(65 + i));
      STUDIOS.push({
        id: `stu-${ci + 1}-${si + 1}`,
        cinemaId,
        brandCode,
        name: studioClass === "REGULAR" ? `Studio ${si + 1}` : cfg.name,
        studioClass,
        basePrice: cfg.price + BRAND_PRICE_DELTA[brandCode],
        layout: { rows, cols: cfg.cols, aisles: cfg.aisles, disabled: cfg.disabled },
        totalSeats: cfg.rows * cfg.cols - cfg.disabled.length,
      });
    });
  });

  function isoDaysAgo(days) {
    const d = new Date();
    d.setDate(d.getDate() - days);
    return d.toISOString();
  }

  function dateKeyOffset(days) {
    const d = new Date();
    d.setDate(d.getDate() + days);
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, "0");
    const day = String(d.getDate()).padStart(2, "0");
    return `${y}-${m}-${day}`;
  }

  const ARTICLES_SEED = [
    {
      id: "art-1",
      slug: "dune-part-two-gurun-yang-menolak-diam",
      title: "Dune: Part Two, Gurun yang Menolak Diam",
      subtitle: "Villeneuve mengubah kisah pewaris takhta menjadi peringatan tentang kultus penyelamat.",
      excerpt: "Skalanya raksasa, tetapi yang paling membekas justru keraguan di wajah orang-orang yang mencintai Paul.",
      category: "REVIEW",
      tmdbId: 693134,
      authorId: "u-reviewer",
      editorialScore: 9.0,
      verdict: "MUST_WATCH",
      hasSpoilers: false,
      status: "PUBLISHED",
      readingTimeMins: 4,
      publishedAt: isoDaysAgo(1),
      contentMd: `Ada film yang besar karena anggarannya, ada yang besar karena cara ia memandang. *Dune: Part Two* termasuk yang kedua. Pasir, langit, dan suara digarap seperti satu organisme yang bernapas.

## Penyelamat yang mencurigakan

Film ini tidak meminta kita bersorak tanpa syarat. Setiap kemenangan Paul terasa seperti satu langkah lebih dekat ke sesuatu yang seharusnya ditakuti. Chani menjadi jangkar moral: tatapannya adalah tatapan penonton yang belum ikut terhanyut.

> Keagungan paling berbahaya adalah yang membuat kita lupa bertanya.

## Mengapa harus di bioskop

- Desain suara yang memakai keheningan sama beraninya dengan dentuman
- Komposisi gambar yang memberi ruang pada skala
- Adegan menunggang cacing pasir yang hanya terasa utuh di layar lebar

Ritmenya memang menuntut kesabaran di paruh tengah, tetapi bayarannya setimpal.`,
    },
    {
      id: "art-2",
      slug: "oppenheimer-ledakan-di-dalam-ruang-rapat",
      title: "Oppenheimer: Ledakan di Dalam Ruang Rapat",
      subtitle: "Film tiga jam yang paling menegangkan justru ketika orang-orang hanya berbicara.",
      excerpt: "Nolan menjadikan wajah manusia sebagai lanskap utama, dan hasilnya sesak sekaligus memukau.",
      category: "REVIEW",
      tmdbId: 872585,
      authorId: "u-reviewer",
      editorialScore: 8.5,
      verdict: "WORTH_CINEMA",
      hasSpoilers: false,
      status: "PUBLISHED",
      readingTimeMins: 4,
      publishedAt: isoDaysAgo(4),
      contentMd: `Banyak orang datang menunggu ledakan. Yang mereka dapatkan adalah sesuatu yang lebih ganjil: sebuah potret tentang orang yang baru memahami akibat perbuatannya setelah terlambat.

## Wajah sebagai lanskap

Kamera berdiam sangat dekat pada Cillian Murphy. Matanya menampung kebanggaan, ketakutan, dan penyangkalan dalam satu tarikan napas.

## Catatan

Kepadatan dialog dan lompatan waktunya bisa melelahkan. Beberapa tokoh pendukung, terutama para perempuan, diberi ruang terlalu sempit.

Meski begitu, adegan uji coba dan pidato sesudahnya adalah dua momen sinema yang sulit dilupakan.`,
    },
    {
      id: "art-3",
      slug: "spider-verse-dan-kebebasan-menggambar",
      title: "Spider-Verse dan Kebebasan Menggambar",
      subtitle: "Ketika setiap semesta punya gaya lukisnya sendiri.",
      excerpt: "Animasi ini memperlakukan gaya visual sebagai bahasa emosi, bukan sekadar hiasan.",
      category: "FEATURE",
      tmdbId: 569094,
      authorId: "u-reviewer",
      editorialScore: null,
      verdict: null,
      hasSpoilers: false,
      status: "PUBLISHED",
      readingTimeMins: 3,
      publishedAt: isoDaysAgo(8),
      contentMd: `Semesta Gwen berubah warna mengikuti suasana hatinya. Latar yang meleleh seperti cat air bukan pamer teknik; itu cara film membisikkan apa yang tidak diucapkan tokohnya.

## Gaya sebagai karakter

Tiap pendatang membawa garis, tekstur, dan kecepatan gambar yang berbeda. Penonton diminta membaca gambar, bukan hanya mengikuti alur.

## Warisan

Keberanian seperti ini membuka jalan bagi studio lain untuk berhenti mengejar satu definisi "halus". Animasi boleh kasar, ramai, dan personal.`,
    },
    {
      id: "art-4",
      slug: "lima-film-yang-pantas-ditonton-di-layar-besar",
      title: "Lima Film yang Pantas Ditonton di Layar Besar",
      subtitle: "Daftar pendek untuk akhir pekan yang panjang.",
      excerpt: "Dari gurun Arrakis sampai langit penuh jet tempur: film yang kehilangan banyak di layar ponsel.",
      category: "LISTICLE",
      tmdbId: 361743,
      authorId: "u-admin",
      editorialScore: null,
      verdict: null,
      hasSpoilers: false,
      status: "PUBLISHED",
      readingTimeMins: 3,
      publishedAt: isoDaysAgo(12),
      contentMd: `Tidak semua film butuh layar raksasa. Lima ini butuh.

1. **Top Gun: Maverick**, karena tubuh ikut menegang di setiap manuver.
2. **Dune: Part Two**, karena skalanya adalah bagian dari cerita.
3. **Interstellar**, karena keheningan angkasanya perlu ruang.
4. **Avatar: The Way of Water**, karena dunia bawah lautnya dibuat untuk direnangi mata.
5. **Oppenheimer**, karena suaranya bekerja sampai ke dada.

Pilih studio dengan sistem suara terbaik yang bisa kamu jangkau, lalu matikan ponsel.`,
    },
  ];

  const COMMENTS_SEED = [
    { id: "cmt-1", articleId: "art-1", userId: "u-member", parentId: null, content: "Setuju soal Chani. Justru dia yang bikin ending-nya terasa pahit.", containsSpoilers: false, votes: ["u-reviewer", "u-admin"], isDeleted: false, createdAt: isoDaysAgo(1) },
    { id: "cmt-2", articleId: "art-1", userId: "u-reviewer", parentId: "cmt-1", content: "Persis. Tanpa dia, film ini gampang sekali dibaca sebagai kisah kemenangan.", containsSpoilers: false, votes: ["u-member"], isDeleted: false, createdAt: isoDaysAgo(1) },
    { id: "cmt-3", articleId: "art-1", userId: "u-admin", parentId: null, content: "Adegan terakhir ketika Chani pergi sendirian itu pilihan yang berani.", containsSpoilers: true, votes: ["u-member"], isDeleted: false, createdAt: isoDaysAgo(0) },
    { id: "cmt-4", articleId: "art-2", userId: "u-member", parentId: null, content: "Tiga jam tidak terasa, tapi saya perlu nonton dua kali untuk menangkap garis waktunya.", containsSpoilers: false, votes: ["u-reviewer"], isDeleted: false, createdAt: isoDaysAgo(3) },
  ];

  const REVIEWS_SEED = [
    { id: "rev-1", userId: "u-member", tmdbId: 693134, rating: 4.5, body: "Keluar studio masih kepikiran suaranya. Wajib layar besar.", containsSpoilers: false, watchedDate: dateKeyOffset(-1), isRewatch: false, likes: ["u-reviewer", "u-admin"], createdAt: isoDaysAgo(1) },
    { id: "rev-2", userId: "u-reviewer", tmdbId: 693134, rating: 4.5, body: "Sekuel yang berani meragukan pahlawannya sendiri.", containsSpoilers: false, watchedDate: dateKeyOffset(-2), isRewatch: true, likes: ["u-member"], createdAt: isoDaysAgo(2) },
    { id: "rev-3", userId: "u-member", tmdbId: 872585, rating: 4.0, body: "Padat, sesak, dan Cillian Murphy luar biasa.", containsSpoilers: false, watchedDate: dateKeyOffset(-4), isRewatch: false, likes: ["u-reviewer"], createdAt: isoDaysAgo(4) },
    { id: "rev-4", userId: "u-admin", tmdbId: 569094, rating: 5.0, body: "Setiap frame bisa jadi poster. Tidak sabar menunggu kelanjutannya.", containsSpoilers: false, watchedDate: dateKeyOffset(-5), isRewatch: false, likes: ["u-member", "u-reviewer"], createdAt: isoDaysAgo(5) },
    { id: "rev-5", userId: "u-member", tmdbId: 1022789, rating: 3.5, body: "Bagian ketika Anxiety mengambil alih ruang kendali sepenuhnya kena sekali.", containsSpoilers: true, watchedDate: dateKeyOffset(-6), isRewatch: false, likes: ["u-admin"], createdAt: isoDaysAgo(6) },
    { id: "rev-6", userId: "u-admin", tmdbId: 693134, rating: 4.0, body: "Paruh tengahnya lambat, tapi klimaksnya membayar semua.", containsSpoilers: false, watchedDate: dateKeyOffset(-7), isRewatch: false, likes: [], createdAt: isoDaysAgo(7) },
    { id: "rev-7", userId: "u-reviewer", tmdbId: 157336, rating: 5.0, body: "Menonton ulang di IMAX masih sanggup bikin tenggorokan tercekat di adegan rekaman pesan.", containsSpoilers: false, watchedDate: dateKeyOffset(-10), isRewatch: true, likes: ["u-member"], createdAt: isoDaysAgo(10) },
    { id: "rev-8", userId: "u-member", tmdbId: 414906, rating: 4.5, body: "Atmosfer Gotham yang basah dan muram terasa seperti film detektif klasik.", containsSpoilers: false, watchedDate: dateKeyOffset(-12), isRewatch: false, likes: [], createdAt: isoDaysAgo(12) },
  ];

  // Deterministic rolling 7-day showtime generator (always fresh relative to user's today!)
  function generateRollingShowtimes(customIds) {
    const nowPlayingIds =
      Array.isArray(customIds) && customIds.length >= 4
        ? customIds
        : MOVIES.filter((m) => m.demoList === "now_playing").map((m) => m.tmdbId);
    const slots = [
      [10, 30],
      [13, 15],
      [16, 0],
      [18, 45],
      [21, 30],
    ];
    const showtimes = [];
    for (let offset = 0; offset < 7; offset++) {
      const dKey = dateKeyOffset(offset);
      const dayDate = new Date(`${dKey}T00:00:00`);
      const isWeekend = dayDate.getDay() === 0 || dayDate.getDay() === 6;
      const epochDay = Math.floor(dayDate.getTime() / 86400000);

      STUDIOS.forEach((studio, sIdx) => {
        slots.forEach(([hh, mm], slotIdx) => {
          const timeStr = `${String(hh).padStart(2, "0")}:${String(mm).padStart(2, "0")}`;
          const tmdbId = nowPlayingIds[(sIdx + Math.floor(slotIdx / 2) + epochDay) % nowPlayingIds.length];
          const id = `sh-${dKey}-${studio.id}-${hh}${mm}`;
          showtimes.push({
            id,
            tmdbId,
            studioId: studio.id,
            cinemaId: studio.cinemaId,
            brandCode: studio.brandCode,
            dateKey: dKey,
            timeStr,
            startsAt: `${dKey}T${timeStr}:00`,
            priceIdr: studio.basePrice + (isWeekend ? 10000 : 0),
          });
        });
      });
    }
    return showtimes;
  }

  // Deterministic pre-filled sold & locked seats so every studio looks alive
  function getSeedOccupiedSeats(showtimeId, layout) {
    let hash = 2166136261;
    for (let i = 0; i < showtimeId.length; i++) {
      hash ^= showtimeId.charCodeAt(i);
      hash = Math.imul(hash, 16777619);
    }
    const rand = () => {
      hash ^= hash << 13;
      hash ^= hash >>> 17;
      hash ^= hash << 5;
      return (hash >>> 0) / 4294967296;
    };

    const disabledSet = new Set(layout.disabled);
    const sold = [];
    const locked = [];
    const midRow = Math.floor(layout.rows.length / 2);
    const midCol = Math.ceil(layout.cols / 2);

    layout.rows.forEach((row, rIdx) => {
      for (let c = 1; c <= layout.cols; c++) {
        const label = `${row}${c}`;
        if (disabledSet.has(label)) continue;
        // Center seats slightly higher occupancy
        const distCenter = Math.abs(rIdx - midRow) + Math.abs(c - midCol) * 0.6;
        const prob = distCenter < 3.5 ? 0.28 : 0.08;
        const v = rand();
        if (v < prob) sold.push(label);
        else if (v < prob + 0.018 && locked.length < 2) locked.push(label);
      }
    });
    return { sold, locked };
  }

  global.NontonwehData = {
    GENRES,
    MOVIES,
    USERS_SEED,
    BRANDS,
    CINEMAS,
    STUDIOS,
    CLASS_CONFIG,
    ARTICLES_SEED,
    COMMENTS_SEED,
    REVIEWS_SEED,
    getArtworkDataUri,
    generateRollingShowtimes,
    getSeedOccupiedSeats,
    dateKeyOffset,
  };
})(window);
