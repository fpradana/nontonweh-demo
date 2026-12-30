# nontonweh. — Versi Demo (LocalStorage + TMDB Public API Proxy untuk Netlify)

Versi demo ini **tanpa database** (seluruh ulasan, komentar, watchlist, artikel, dan tiket tersimpan di `localStorage` browser), tetapi **tetap tersambung ke TMDB Public API asli** melalui **Netlify Functions Proxy** (`netlify/functions/tmdb.js`) agar API key tetap aman di server.

Jika `TMDB_API_KEY` belum dipasang, aplikasi otomatis menggunakan **18 film fallback lokal** (atau kamu bisa menempelkan key sementara lewat tombol `TMDB Dummy` di bar atas).

## Cara Deploy ke Netlify dengan TMDB Live (Direkomendasikan)

1. **Ambil TMDB API Key (Gratis):**
   - Daftar/login di [themoviedb.org](https://www.themoviedb.org).
   - Buka **Settings → API** dan salin **API Key (v3)** atau **API Read Access Token (v4)**.
2. **Push ke GitHub:**
   - Ekstrak zip dan upload isi folder `nontonweh-demo/` ke repositori GitHub.
3. **Import di Netlify:**
   - Buka Netlify → **Add new site → Import an existing project** → pilih repo tersebut.
   - Build command: *(kosongkan)* | Publish directory: `.` | Functions directory: `netlify/functions` (otomatis terbaca dari `netlify.toml`).
4. **Pasang Environment Variable:**
   - Di Netlify: **Site configuration → Environment variables → Add a variable**.
   - Key: `TMDB_API_KEY` | Value: *(tempel key dari langkah 1)*.
5. **Trigger Deploy Ulang:**
   - Masuk ke tab **Deploys → Trigger deploy → Deploy site**.
   - Buka websitemu: bar atas akan berubah menjadi hijau **`● TMDB Live (Proxy)`**, poster asli film sedang tayang Indonesia muncul, pencarian ribuan judul aktif, dan tombol **▶ Tonton Trailer** YouTube aktif!

## Opsi Uji Cepat Tanpa Git (Netlify Drop)
1. Buka [app.netlify.com/drop](https://app.netlify.com/drop) dan seret folder `nontonweh-demo/`.
   *(Catatan: Netlify Drop tidak menjalankan Netlify Functions; aplikasi akan berjalan di mode 18 film dummy, lalu kamu tetap bisa klik tombol **`○ TMDB Dummy (Hubungkan)`** di bar atas untuk menempelkan TMDB API key lokal di browser.)*

## Akun Demo (Bisa ganti 1-klik di bar atas, sandi manual: `password123`)
- **Member:** `member@nontonweh.id` (Sari Wulandari)
- **Reviewer:** `reviewer@nontonweh.id` (Raka Pradipta)
- **Admin:** `admin@nontonweh.id` (Admin Nontonweh)
