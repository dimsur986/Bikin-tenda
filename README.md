# Bikin-tenda (Tent Studio V20.0 — Mobile Maker)

Aplikasi web *single-file* (`index.html`) untuk mendesain tenda 3D, membuat pola potong 2D (*pattern flattening* & *roll nesting*), menganalisis *rigging*/membran (FEA), hingga menyusun rencana manufaktur dan *Tech Pack*.

## Fitur Utama
- **32 tipe tenda** — mencakup `mid`, `tunnel`, `dome`, `dome2v`, `airbeam`, `bell`, `teepee`, `yurt`, `bivy`, `hammock`, `hexamid`, `halfpyramid`, `duplex`, `plexsolo`, `triplex`, `trailstar`, `lunarsolo`, `protrail`, `asymtrek`, `asymmetric`, `custom`, dan lainnya.
- **Preview 3D interaktif** — menggunakan Three.js r128 + OrbitControls (dengan *fallback* proyeksi SVG 2D saat offline / WebGL tidak tersedia).
- **Pola 2D & *Nesting*** — pemecahan panel, *seam/hem allowance*, dan pengemasan per lebar gulungan kain (*Web Worker*).
- **Rigging & FEA membran nonlinear (V16–V19)** — analisis *guyline*/jangkar, solver *total-Lagrangian* triangular membrane, serta optimisasi komparatif & uji pola balik.
- **Manufaktur & *Tech Pack* (V9–V20)** — BOM berat/biaya, panduan jahit langkah demi langkah, ventilasi/*storm flap*, dan *exploded preview*.
- **Ekspor**: `SVG`, `DXF`, `CSV`, `JSON`, dan laporan `HTML` (*cut guide* / *Tech Pack*).
- **Dwibahasa**: Indonesia & Inggris (`localStorage` key `tent-lang`).

## Cara Menjalankan
1. Buka `index.html` langsung di browser modern (atau jalankan lewat server statis lokal, misalnya `python3 -m http.server`).
2. Koneksi internet diperlukan saat memuat Three.js r128 & OrbitControls dari CDN (sudah dilindungi atribut SRI `integrity`). Jika offline, tampilan otomatis beralih ke *fallback* SVG 2D.

## Self-Test di Console Browser
Setelah aplikasi terbuka, fungsi diagnostik & *self-test* berikut tersedia di DevTools Console:
- `familySelfTest()` — validasi seluruh keluarga model tenda.
- `asymSelfTest()` — validasi geometri tenda asimetris (`asymtrek`).
- `precisionSelfTest()` — validasi *Precision Pattern Engineering* (V15).
- `rigSelfTest()` — validasi *rigging* & *guyline* (V16).
- `feaSelfTest()` / `fea18SelfTest()` — validasi kernel FEA membran nonlinear (V17–V18).
- `opt19SelfTest()` — validasi optimisasi komparatif (V19).
- `manufacturingSelfTest()` — validasi alur kerja manufaktur (V20).

## Catatan Perbaikan
- Menghapus blok `<style id="universalStyles">`, `<style id="fea17Styles">`, dan `<style id="opt19Styles">` yang sebelumnya tidak sengaja terinjeksi ke dalam string HTML hasil fungsi `report()`.
- Menyelamatkan `<style id="opt19Styles">` (sebelumnya hanya ada di dalam string JS `report()`, sehingga dialog optimisasi V19 tidak mendapat styling di halaman utama) dan memasukkannya ke `<head>`.
- Memindahkan seluruh 5 blok `<style>` dari bagian akhir file (setelah `</script>`) ke dalam `<head>` dengan ID yang jelas (`ppeStyles`, `universalStyles`, `rig16Styles`, `fea17Styles`, `opt19Styles`, `mfg20Styles`) tanpa duplikasi ID.
- Menambahkan *escaping* `esc(r[0])` pada rendering tabel BOM `#tpBom`.