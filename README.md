# Kornblume Planner — Web (Vue 3 + Vite)

**Bahasa Indonesia** · [English](README.en.md)

Alat bantu untuk menghitung kebutuhan material (Insight/Resonance/EXP/Frequency) dan menyusun farming plan, dengan solver LP dan override khusus untuk Poussiere VI/Mintage Aesthetics VI.

Seluruh algoritma, data game, dan aset gambar berasal dari proyek
[Kornblume](https://github.com/windbow27/kornblume) oleh windbow27 (dengan
kontribusi zero.day, fran, Door). Coba versi web resminya di
https://windbow27.github.io/kornblume/. Repo ini bukan pengganti Kornblume,
hanya alat pribadi untuk mengekspor hasil planner ke JSON custom.

## Struktur proyek

```
src/
  lib/
    constants.js       -> DAILY_ACTIVITY, RESONANCE_MATERIALS, FREQUENCY_MODULATION_NAMES
    calculations.js    -> hitung kebutuhan material (Step 1)
    solver.js          -> LP solver (Step 2/3 + Step 4 override Poussiere/Mintage)
    planner.js         -> wrapper runPlanner() -> bentuk output JSON final
    utils.js            -> pythonRound1() -- pembulatan ala banker's rounding
    i18n.js             -> teks dua bahasa (Indonesia & English)
    useGameData.js       -> load arcanists/items/formulas/stages/level_up_resources
    assets.js            -> helper URL icon (menghormati base path GitHub Pages)
  components/
    ArcanistPicker.vue, TargetForm.vue, WarehouseDialog.vue,
    FrequencyDialog.vue, StageTable.vue
  App.vue
public/
  data/     -> arcanists.json, items.json, formulas.json, stages.json,
               level_up_resources.json, meta.json, patches.json, ikon.json (update otomatis harian)
  images/   -> icon arcanist/item/frequency (update otomatis harian)
scripts/
  fetch-assets.mjs   -> refresh data & icon dari repo Kornblume (otomatis via Actions)
  validate-data.mjs  -> pengaman: cek data + jalankan planner semua arcanist
  check-patch-news.mjs -> cocokkan jadwal patch dengan berita resmi di Steam
  test-aleph.mjs     -> verifikasi hasil algoritma vs planner_aleph.json
```

## Dipakai dari app RE:1999 Planner

- `?app=1&energi=N&lang=id`: tombol **＋ Tambahkan ke Planner** mengirim hasil (termasuk target
  `goal` & `frequency_selected`) ke app lewat channel `R1999App` (`src/lib/appBridge.js`).
- `?app=1&hitung=1`: mode **Hitung ulang**. Web mengirim `{jenis:'siap'}`, app memanggil
  `window.R1999Hitung(json)` berisi target beberapa karakter + stok, lalu web menghitung
  berurutan (`hitungUlangBeberapa` di `src/lib/planner.js`): karakter pertama memakai stok
  penuh, berikutnya memakai sisanya (stok yang terpakai sebagai item jadi maupun bahan crafting),
  dan membalas `{jenis:'hasilHitung', hasil, gagal}`.

## Bahasa

Web tersedia dalam **Bahasa Indonesia** (utama) dan **English**. Urutan pilihan bahasa:

1. Parameter URL `?lang=id` atau `?lang=en` (dipakai app RE:1999 Planner, jadi web
   di dalam app selalu ikut bahasa app);
2. pilihan terakhir lewat tombol **ID / EN** di pojok kanan atas (disimpan di browser);
3. bahasa browser: Indonesia → Indonesia, selain itu → English.

Semua teks ada di `src/lib/i18n.js`. Tambah teks baru di kedua kamus (`id` dan `en`),
lalu cek dengan `npm run test:i18n` (gagal kalau ada kunci yang cuma ada di satu bahasa).

## Menjalankan secara lokal

```bash
npm install
npm run dev       # dev server (http://localhost:5173)
npm run build     # build production ke folder dist/
npm run preview   # preview hasil build
```

## Status data saat ini

Untuk uji coba awal, arcanist yang divalidasi penuh adalah **Aleph**
(`npm run test:aleph` membandingkan hasil planner dengan `planner_aleph.json`
bawaan dan harus menunjukkan `FULL MATCH`). Data JSON (`arcanists.json`,
`items.json`, dst) dan sebagian besar icon sudah ikut ter-bundle, jadi
arcanist lain kemungkinan besar sudah bisa langsung dicoba juga -- tapi baru
Aleph yang sudah dicek angka-per-angka.

## Update data & icon: otomatis

Kamu **tidak perlu** melakukan apa-apa setelah patch game baru. Workflow
`.github/workflows/deploy.yml` jalan setiap hari jam 10:17 WIB dan:

1. Mengambil data & icon terbaru dari repo Kornblume (`scripts/fetch-assets.mjs`).
   - Nama file stage terbaru (`stagesX_Y_greedy.json`) dideteksi otomatis lewat
     GitHub API, lalu disimpan lokal sebagai `public/data/stages.json`.
   - Icon baru didownload, icon yang diganti di Kornblume ikut diperbarui
     (dibandingkan pakai git SHA), sisanya di-skip.
2. Memvalidasi data (`scripts/validate-data.mjs`): bentuk JSON, semua material
   bisa didapat, dan planner dijalankan untuk **semua** arcanist rilis.
3. Kalau ada perubahan dan validasi lolos: commit otomatis lalu deploy.
   Kalau validasi gagal: tidak di-deploy (web tetap pakai data lama yang jalan),
   dan GitHub mengirim email "workflow failed" ke kamu.

Workflow yang sama juga mengecek **jadwal patch** (`public/data/patches.json`) dengan
pengumuman resmi di Steam (`scripts/check-patch-news.mjs`):
- tanggal cocok dengan perkiraan → otomatis ditandai terkonfirmasi;
- tanggal beda → job **"peringatan-jadwal"** gagal dan GitHub mengirim email. Data tetap
  ter-update. Perbaiki dengan menambah/mengubah satu baris di `"terkonfirmasi"`, misalnya
  `"4.1": "2027-02-04"`. Berita yang salah ditafsirkan bisa dimasukkan ke `"abaikan_berita"`.

App RE:1999 Planner membaca `patches.json` ini untuk mengisi tanggal event otomatis.

Tanggal terakhir data berubah dicatat di `public/data/meta.json`.
Ringkasan tiap run bisa dilihat di tab **Actions** repo.

Mau update sekarang juga? Buka tab **Actions → Update data & deploy → Run workflow**.

Manual di komputer tetap bisa:

```bash
npm run refresh-assets                    # data + icon
node scripts/fetch-assets.mjs data        # cuma JSON
node scripts/fetch-assets.mjs images      # cuma icon
npm run validate                          # cek data
npm run cek-jadwal                        # cek jadwal patch vs berita Steam
npm run test:jadwal                       # tes logika jadwal & pembaca berita
npm run test:i18n                         # cek kamus Indonesia & English lengkap
npm run test:hitung                       # tes "Hitung ulang" dari app (stok tidak dipakai dua kali)
```

> Catatan: `level_up_resources.json` di-embed di source Kornblume (bukan file
> data), jadi tetap manual. Tabel EXP ini hampir tidak pernah berubah.

## Deploy ke GitHub Pages

1. Push repo ini ke GitHub (misal `username/kornblume-web`).
2. Buka **Settings -> Pages** di repo, set **Source** ke **GitHub Actions**.
3. Push ke branch `main` -- workflow di `.github/workflows/deploy.yml` akan
   build & deploy otomatis ke `https://username.github.io/kornblume-web/`.
4. **Settings -> Actions -> General -> Workflow permissions**: pilih
   **Read and write permissions** supaya workflow bisa commit data baru.

`vite.config.js` sudah diset `base: './'` (path relatif) supaya build ini
langsung jalan di subpath project page GitHub Pages tanpa perlu hardcode
nama repo.

## Solver LP

Versi web ini pakai [`glpk.js`](https://github.com/jvail/glpk.js) — port
WebAssembly dari GLPK (GNU Linear Programming Kit), **solver yang sama
persis** dipakai Kornblume asli (`src/composables/glpkSolver.ts`). Model
LP/MIP-nya (variabel, constraint, objective) disusun dengan logika yang
identik ke situ, jadi hasilnya konsisten dan performanya setara Kornblume
asli (hitungan ratusan milidetik, bukan detik).

`glpk.js` di-import lewat alias `#glpk` yang di-mapping di `imports` field
`package.json` -- otomatis resolve ke paket `glpk.js` di browser (Vite) dan
`glpk.js/node` saat dites lewat Node (`npm run test:aleph` /
`npm run test:stress`), tanpa perlu ubah kode apapun.
