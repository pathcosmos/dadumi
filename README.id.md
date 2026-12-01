<p align="center"><img src="docs/images/logo.png" width="128" alt="Ikon Dadumi"></p>

# Dadumi (다듬이)

[English](README.en.md) · [한국어](README.md) · [日本語](README.ja.md) · [简体中文](README.zh-Hans.md) · [繁體中文](README.zh-Hant.md) · [Español](README.es.md) · [Français](README.fr.md) · [Deutsch](README.de.md) · [Português (Brasil)](README.pt-BR.md) · [Italiano](README.it.md) · [Русский](README.ru.md) · [Polski](README.pl.md) · [Nederlands](README.nl.md) · [Tiếng Việt](README.vi.md) · [ไทย](README.th.md) · **Bahasa Indonesia**

> **Cut. Refine. Create.** — editor video macOS yang ringan untuk memotong, merapikan, dan menyelesaikan video · by pathcosmos

**Gabungkan beberapa video, buang bagian yang tidak perlu, pasang musik sebagai pengganti suara asli, samakan warna secara otomatis, lalu enkode — semuanya di satu layar, dengan editor video macOS yang ringan.**

<p align="center">
  <a href="https://github.com/pathcosmos/dadumi/releases/latest"><img src="https://img.shields.io/github/v/release/pathcosmos/dadumi?label=unduh&style=for-the-badge" alt="Unduh versi terbaru"></a>
</p>

<p align="center"><b><a href="https://github.com/pathcosmos/dadumi/releases/latest">⬇ Unduh versi terbaru (.dmg)</a></b><br>Apple Silicon Mac · macOS 13 atau lebih baru · ditandatangani dengan Developer ID dan dinotarisasi Apple · gratis (MIT)</p>

Di halaman rilis, unduh `Dadumi_<version>_aarch64.dmg` di bagian **Assets**. ffmpeg sudah termasuk di dalam aplikasi, jadi tidak ada lagi yang perlu dipasang. Untuk cara memasang dan izin yang diminta saat pertama kali dibuka, lihat [Pemasangan dan peluncuran pertama](#pemasangan-dan-peluncuran-pertama).

Dadumi dibuat untuk pekerjaan berulang mengubah "banyak file rekaman → satu video siap unggah", misalnya rekaman perjalanan atau berkendara. Langkah-langkah yang selalu diulang di editor berat — membuat klip majemuk, memotong, menghapus trek suara, menyambung musik dan menyesuaikannya dengan durasi video, koreksi warna otomatis, menambahkan ke antrean render — cukup dengan beberapa klik.

![Jendela utama Dadumi](docs/images/main.jpg)

> Kiri: mode output, daftar klip (termasuk klip majemuk) dan daftar musik · Tengah: pratinjau yang sudah dikoreksi warnanya dan satu timeline (trek video dan musik) · Kanan: pengaturan output dan antrean enkode
>
> Tangkapan layar menampilkan UI berbahasa Korea. Aplikasi dapat ditampilkan dalam 16 bahasa — lihat [Bahasa](#bahasa).
>
> README ini diterjemahkan dari versi bahasa Korea dan Inggris dan belum ditinjau oleh penutur asli.

---

## Sekilas

| Yang biasa Anda lakukan (di editor pada umumnya) | Di Dadumi |
|---|---|
| Menaruh file di timeline lalu mengelompokkannya menjadi klip majemuk | Jatuhkan file dan file tersambung sesuai urutan; "Gabungkan Semua" menjadikannya satu klip |
| Memotong dengan pisau, menghapus, lalu menutup celah | Potong dengan `B` lalu tekan `Delete` — potongan berikutnya maju dengan sendirinya |
| Mengelompokkan lagi menjadi klip majemuk | Jalankan "Buat Klip Majemuk" lagi dan potongan yang terpisah tersambung |
| Menghapus trek suara asli | Secara bawaan suara asli dihapus dan hanya musik yang dipakai. Anda juga bisa mempertahankan suara asli dan mencampurnya dengan musik (dengan pengaturan volume) |
| Menyambung lagu dan memangkasnya sesuai durasi video | Musik mengisi video sesuai urutan daftar atau diacak (diulang jika perlu) dan dipotong di akhir video; pilih lagu awal; fade-in dan fade-out |
| Mengeklik tombol koreksi warna "Otomatis" | Satu koreksi tetap per klip (file atau klip majemuk), 6 gaya |
| Mengekspor setiap file secara terpisah | Mode output "Satu per klip" — satu video per klip dengan musik dan pengaturan yang sama |
| Menambahkan ke antrean render lalu mengenkode | Tambahkan ke Antrean → enkode hardware, kualitas disesuaikan otomatis untuk setiap video |

---

## Fitur

### 1. Pengeditan — satu timeline

- File video yang ditambahkan tersambung sesuai urutan menjadi satu timeline. Ubah urutan klip dengan ↑ ↓ di daftar.
- **Pisau (`B`)**: memisahkan potongan di posisi playhead.
- **Hapus ripple (`Delete`)**: menghapus potongan terpilih akan menarik potongan berikutnya ke depan sehingga langsung diputar setelahnya.
- **Potong rentang (`I` / `O`)**: tandai awal dan akhir, lalu hapus rentang itu saja sekaligus.
- **Pangkas potongan**: seret salah satu ujung potongan untuk mengubah durasinya.
- **Filmstrip**: setiap potongan di trek video menampilkan gambar kecil adegan-adegannya (strip tipis di atasnya tetap berwarna file). Arahkan penunjuk ke timeline untuk melihat adegan dan waktu di titik itu tepat di atasnya; ini juga tampil saat menyeret, jadi Anda tahu posisi Anda sebelum sumber 4K menyusul. Gambar dibuat di latar belakang dalam dua tahap saat file ditambahkan. Pertama, **bagian yang dipakai timeline** (ditambah 5 detik di sekitar setiap potongan) mendapat sekitar 40 gambar per file dengan melompat langsung ke waktu tersebut (15–25 detik per file, bahkan untuk sumber 4K 30 menit di kartu SD). Setelah semua file selesai tahap itu, seluruh file dibaca berurutan untuk satu gambar setiap 2 detik (hanya keyframe yang dibaca: sekitar 1 detik per menit 4K di SSD internal, lebih dari 20 menit untuk sumber 30 menit di kartu SD). Gambar langsung tampil begitu dibuat, dan titik yang belum punya gambar tetap berupa bilah warna klip biasa. Jika Anda merentangkan potongan ke bagian yang belum bergambar, bagian itu dibuat lebih dulu lagi. Gambar yang sudah jadi disimpan di folder cache aplikasi (`~/Library/Caches/com.pathcosmos.dadumi/thumbs`) sehingga langsung tampil lain kali. Yang tidak dipakai selama 60 hari, dan apa pun yang melebihi 1 GB, dihapus saat aplikasi dibuka.
- **Klip majemuk**: mengelompokkan potongan terpilih (bahkan dari beberapa file) atau seluruh timeline menjadi satu klip. Klip ini tampil sebagai satu baris di daftar sebelah kiri dan dipindahkan, dihapus, serta dikoreksi warnanya sebagai satu kesatuan. Memisahkan dan menghapus di dalamnya tetap bisa, dan menjalankan "Buat Klip Majemuk" lagi akan menyambung potongan yang terpisah. Ini penggabungan akhir untuk enkode, jadi **tidak dapat dipecah kembali** (hanya klip majemuk yang baru dibuat yang bisa dibatalkan); Dadumi menjelaskan apa yang akan berubah dan meminta konfirmasi terlebih dahulu.
- **Mode output**: dengan dua klip atau lebih, pilih di atas daftar sebelah kiri antara **Gabung jadi satu** (seluruh timeline menjadi satu video) dan **Satu per klip** (satu video per klip dengan musik dan pengaturan yang sama). Pilihan ini disimpan di file proyek, dan "Tambahkan ke Antrean" membuat tugas dengan cara ini. Setiap tugas di antrean menampilkan dari proyek mana dan dengan cara apa tugas itu dibuat (untuk Satu per klip, klip yang mana).
- Klik potongan untuk memilihnya, `Shift`/`⌘`-klik untuk memilih beberapa, klik kanan untuk menu.
- Kembalikan / Ulangi (`⌘Z` / `⇧⌘Z`).

![Filmstrip timeline dan pratinjau posisi](docs/images/timeline-preview.jpg)

> Setiap potongan di trek video menampilkan filmstrip adegan di titik itu (pita warna file di atas, klip majemuk terpilih bergaris tepi putih), dengan trek musik dan bentuk gelombangnya di bawah. Adegan dan waktu (0:55.21) di bawah penunjuk mouse tampil tepat di atas timeline

### 2. Musik — ganti atau campur suara asli, disesuaikan dengan durasi

![Panel musik dan timeline](docs/images/music.jpg)

> Acak dengan lagu awal (lagu 1), urutan putar sebenarnya (1 → 2), penyamaan kenyaringan per lagu (LUFS), catatan bahwa lagu 2 dipotong di 4:09 dan lagu 3 tidak dipakai, serta trek musik dengan bentuk gelombang di timeline

- Secara bawaan suara asli video dihapus dan hanya musik yang ditambahkan. Aktifkan **Pertahankan suara asli video** untuk mempertahankan suara asli dan mencampurnya dengan musik; atur volume masing-masing dari 0–200% (klik dua kali penggeser untuk 100%). Anda juga bisa mempertahankan suara asli saja tanpa musik. Bagian dari file sumber tanpa suara diisi dengan hening.
- Lagu disambung sesuai urutan daftar, dan jika musik lebih pendek dari video, musik **diulang dari lagu pertama untuk mengisinya** (dapat dimatikan).
- **Acak**: dengan dua lagu atau lebih, pilih "Urutan daftar / Acak". Acak mengocok semua lagu sekali per putaran, jadi setiap lagu lain diputar sekali sebelum sebuah lagu kembali, dan lagu yang sama tidak pernah diputar dua kali berturut-turut (dengan satu lagu, lagu itu diulang). Urutan acak disimpan di proyek, sehingga timeline, informasi, dan hasil enkode sama, dan panel musik menampilkan urutan putar sebenarnya. "Acak Ulang" membuat urutan baru. Dengan mode output "Satu per klip", setiap video mendapat urutan yang berbeda. Pemotongan sesuai durasi video bekerja sama seperti urutan daftar.
- **Lagu awal**: tombol "Awal" pada setiap lagu memilih lagu yang diputar paling awal. Baik urutan daftar maupun acak, video dimulai dengan lagu itu dan sisa putaran pertama diisi lagu-lagu lain (lagu awal tidak langsung kembali). Mulai putaran berikutnya, lagu awal diulang seperti lagu lainnya.
- Musik dipotong di akhir video. Bagian awal mendapat **fade-in** dan bagian akhir **fade-out**, masing-masing dengan durasinya sendiri dalam detik (bawaan fade-in 0 dtk · fade-out 3 dtk). Rentang fade ditampilkan lebih gelap di trek musik timeline.
- Aktifkan **Samakan kenyaringan setiap lagu** untuk mengukur kenyaringan setiap lagu dan membawa semuanya ke -16 LUFS. Daftar menampilkan seberapa banyak setiap lagu dinaikkan atau diturunkan, dan puncak keras pada lagu yang dinaikkan dibatasi agar tidak pecah (hingga +15 dB).
- Jika musik lebih panjang dari video, panel musik memberi tahu **lagu mana yang dipotong di waktu berapa** dan lagu mana yang tidak dipakai (setiap lagu ditandai "Dipotong di …" atau "Tidak dipakai"). Jika lebih pendek, panel memberi tahu berapa putaran musik diulang, atau, jika pengulangan dimatikan, berapa detik hening yang tersisa di akhir.
- Trek musik di bawah timeline menampilkan sampai mana setiap lagu berjalan dan **bentuk gelombangnya (kenyaringan)**. Lagu yang terpotong memiliki garis oranye di ujung kanannya. Bentuk gelombang butuh beberapa detik untuk dibuat pertama kali, lalu disimpan.
- Saat Anda menambahkan musik, **pemutaran pratinjau juga memutarnya**: lagu-lagu di trek musik timeline diputar di tempatnya, dengan fade, volume musik, dan penyamaan kenyaringan per lagu yang sama seperti enkode. Jika suara asli dihapus, Anda hanya mendengar musik; jika dipertahankan, Anda mendengar keduanya tercampur. Tanpa musik, Anda mendengar suara asli. (Pengaturan di atas 100% diturunkan bersama-sama di pratinjau agar keseimbangannya tetap sama; pembatasan puncak hanya ada di hasil enkode.)
- **Dengarkan lagu dari daftar musik**: tombol ▶ pada setiap lagu memutar lagu itu saja dari awal. Hanya satu lagu yang diputar dalam satu waktu (mengeklik lagu lain menghentikan yang pertama), dan mengeklik lagi (■) menghentikannya. Tombol nonaktif untuk lagu yang filenya hilang.
  - **Bilah kemajuan**: di bawah lagu yang sedang diputar, Anda melihat seluruh bentuk gelombangnya, bagian yang sudah diputar, dan waktunya (`0:14 / 2:30`). Klik bilah untuk melompat ke sana.
  - **Dengarkan potongan**: lagu yang terpotong saat video berakhir memiliki tombol "Dengarkan potongan di 0:30". Tombol ini memutar dari 10 detik sebelum titik potong (atau dari awal fade-out jika itu lebih panjang), dengan fade yang sama seperti enkode, dan berhenti di titik potong. Bilah menandai titik potong dengan garis oranye dan menggelapkan bagian setelahnya. Dengan begitu Anda bisa langsung memastikan lagu terakhir tidak berakhir janggal.
  - **Kenyaringan yang disamakan**: dengan "Samakan kenyaringan setiap lagu" aktif, setiap lagu diputar pada tingkat yang sudah disamakan. Pemutar tidak bisa melebihi 100%, jadi jika ada lagu yang perlu dinaikkan, semua lagu diturunkan dengan rasio yang sama dan selisih antarlagu tetap seperti di enkode.
  - **Terpisah dari pratinjau**: mendengarkan di daftar menjeda pratinjau utama, dan memutar pratinjau menghentikan daftar, jadi keduanya tidak pernah tumpang tindih.

![Mendengarkan lagu di daftar musik](docs/images/music-listen.jpg)

> Mendengarkan titik lagu 2 dipotong: tombol Berhenti dan bilah kemajuan berbentuk gelombang (garis putih = posisi 4:02, garis oranye = 4:09 tempat akhir video memotongnya, diredupkan setelahnya)

### 3. Warna — koreksi otomatis yang dianalisis per klip

![Perbandingan gaya warna](docs/images/color-compare.jpg)

> Adegan berkendara dengan langit biru dibandingkan antara aslinya dan 6 gaya, dirender dengan filter enkode yang sama persis. "Disarankan" memilih Hari Cerah untuk file ini. Karena mode output-nya "Satu per klip", Anda dapat memilih penerapannya (hanya file ini / semua)

- Saat Anda menambahkan file, Dadumi mengukur rentang kecerahan, kecerahan rata-rata, dan saturasi di beberapa titik, lalu membuat **koreksi tetap** (kontras, kecerahan, saturasi) untuk file itu. Koreksi ini tidak berkedip dari adegan ke adegan dan memiliki batas agar tidak berlebihan. **Klip majemuk memakai satu koreksi yang menimbang hasil ukur file-filenya menurut lama masing-masing dipakai.**
- **6 gaya**: Disarankan (otomatis) · Alami · Standar · Semarak · Hari Cerah · Malam. "Disarankan" memilih Malam untuk klip gelap (tidak menaikkan kecerahan sehingga noise tetap rendah), Hari Cerah jika langit biru terlihat jelas di bagian atas bingkai, dan Standar untuk sisanya.
- **Hari Cerah**: menaikkan saturasi biru dan biru langit serta sedikit menggelapkan, sehingga langit menjadi pekat dan kaya, dan warna lain sedikit lebih hidup. Gaya ini hanya memproses bidang kroma, jadi hampir secepat Standar.
- **Jendela Bandingkan Gaya Warna**: merender bingkai saat ini dalam setiap gaya dengan filter yang sama seperti encoder dan menampilkannya berdampingan. Dengan "Satu per klip", Anda memilih penerapannya: hanya file ini (klip majemuk ini) / klip dari potongan terpilih / semua. Dengan "Gabung jadi satu", gaya berlaku untuk semua (pengaturan proyek).
- **Gaya per klip**: jika mode output "Satu per klip", Anda dapat mengatur gaya untuk setiap klip (file atau klip majemuk) di daftar sebelah kiri atau memakai saran. Dengan "Gabung jadi satu", satu gaya dipakai agar tampilan hasilnya tidak bercampur, dan per klip Anda hanya dapat memilih "Tanpa koreksi" (gaya per klip yang diatur sebelumnya ditampilkan di daftar dan dapat dihapus).
- Kekuatan (0–100%), "Pratinjau koreksi" di pemutar, dan 3D LUT eksternal (`.cube`) juga didukung.

### 4. Enkode — akselerasi hardware dan kualitas otomatis

![Antrean enkode](docs/images/queue.jpg)

> Tiga tugas yang ditambahkan dengan "Satu per klip": setiap tugas menampilkan asalnya (proyek · Satu per klip n/3 · klip), kemajuan, sisa waktu, perkiraan ukuran, apakah dipecah untuk enkode paralel, dan hasil kualitas otomatis (VMAF 93.9, target tercapai)

- **Secara bawaan, hasil memiliki resolusi dan frame rate yang sama dengan sumber** (frame rate pecahan seperti 60000/1001 dipertahankan apa adanya). Anda dapat mengubahnya ke 4K, 1080p, 720p, atau frame rate lain jika perlu.
- **Kualitas otomatis (bawaan)**: memakai encoder HEVC (10-bit) hardware Apple Silicon. Saat tugas dimulai, Dadumi melakukan enkode uji pada beberapa bagian video dan mencari pengaturan yang mencapai kualitas target menggunakan **skor kualitas VMAF**. Tingkat kualitas: Seimbang (VMAF 93, batas rata-rata 60 Mbps) / Kualitas tinggi (VMAF 96, batas 90 Mbps).
- Mode lain: **Bitrate tetap** (H.265/H.264, hardware/perangkat lunak) dan **Perangkat lunak 2-pass (x265)**.
- **Antrean enkode**: tumpuk beberapa tugas dan tugas-tugas itu diproses bergiliran **setelah Anda menekan "Mulai Enkode"** (menambahkan tugas tidak memulainya, dan antrean berhenti lagi setelah semuanya selesai). Saat ada tugas yang menunggu dimulai, tab menampilkan "N menunggu". Kemajuan, sisa waktu, perkiraan ukuran file, jeda, batal, notifikasi saat selesai, Tampilkan di Finder. Antrean dipulihkan saat Anda membuka aplikasi lagi.
- **Akselerasi hardware**: decoding sumber juga berjalan di hardware (VideoToolbox), dan encoder hardware berjalan dalam mode yang mengutamakan kecepatan (diukur pada M4 Max 4K60: 1.85× → 2.33×, VMAF -0.2).
- **Lewati penskalaan yang tidak perlu**: saat file ditambahkan, rentang warnanya (limited/full), rasio aspek piksel, dan rotasinya dibaca. Jika sebuah klip sudah berukuran sama dengan output dan dipastikan limited range, berpiksel persegi, serta tidak dirotasi, klip dienkode tanpa scale/pad. Jika ada nilai yang tidak diketahui (termasuk file proyek lama), rantai lengkap dijalankan seperti sebelumnya. Gambarnya sama (ke-300 bingkai cocok pada output 10-bit limited range); rekaman asli kamera berupa full range, jadi ini tidak berlaku untuknya.
- **Tetap mengenkode saat Anda pergi**: Mac tidak tidur selama enkode (layar boleh mati), dan antrean berlanjut ke tugas berikutnya meskipun layar mati.
- **Pemilihan kecepatan otomatis**: selama pemeriksaan sistem, Dadumi mengukur throughput decoder dan encoder hardware Mac ini (sekitar 20 dtk) dan menyimpannya sebagai profil perangkat. Saat Anda menambahkan tugas, profil itu ditambah pengamatan singkat terhadap sumber (sekitar 2 dtk) menentukan menjadi berapa bagian (1–3) timeline dipecah untuk enkode paralel, dan kecepatan sebenarnya dari tugas yang selesai diingat untuk berikutnya. Untuk tugas berdurasi 5 menit atau lebih, Dadumi mengukur kecepatan enkode terpecah pada sumber sebenarnya alih-alih memperkirakannya (sekitar 8 dtk). Metode dengan kualitas yang sama dipakai otomatis jika setidaknya 15% lebih cepat; metode yang mengubah hasil (kualitas otomatis → bitrate tetap) ditawarkan dalam dialog pilihan jika jauh lebih cepat.
- **Aturan nama file**: `{name}`, `{project}`, `{file}`, `{date}` (tanggal rekam dari nama file seperti `VID_20261004_…`), `{today}`. Jika nama sudah dipakai, `_2`, `_3`… ditambahkan.
- Dadumi melihat chip, core, memori, dan encoder yang tersedia di Mac ini dan menerapkan **pengaturan yang direkomendasikan** secara otomatis.

![Dialog pemilihan kecepatan](docs/images/speed-plan.jpg)

> Saat menambahkan ke antrean, perkiraan waktu setiap metode ditampilkan dari hasil pengukuran di Mac ini. Metode tercepat dengan kualitas yang sama menjadi bawaan, dan metode yang mengubah hasil diberi tanda

### 5. Proyek dan pengaman

- **File proyek (`.dadumi`)**: simpan status pengeditan, musik, dan pengaturan output, lalu buka lagi. Daftar proyek terbaru. File `.minicut` dari nama sebelumnya (MiniCut) tetap bisa dibuka.
- **Simpan otomatis**: meskipun tidak disimpan, status pengeditan terakhir tetap tersimpan, jadi Anda bisa melanjutkan saat membuka aplikasi lagi.
- **Sumber yang hilang**: jika file sumber hilang karena drive eksternal dicabut atau file dipindahkan, file itu ditandai dan "Tautkan Ulang…" memungkinkan Anda menunjuk lokasi barunya. File yang diblokir macOS tidak ditampilkan sebagai hilang; membukanya akan memberi tahu tempat mengizinkan akses.
- **Pemeriksaan file proyek**: membuka file proyek akan memeriksa path sumber (hanya path absolut), frame rate, dan pengaturan output, sehingga file proyek yang Anda dapat dari orang lain tidak bisa menyelipkan perintah lain ke pemrosesan video (ffmpeg).
- **Preset**: simpan pengaturan output dan daftar musik dengan sebuah nama.
- **Perlindungan file output**: selama enkode, Dadumi menulis ke file sementara (`.part`) dan mengganti namanya ke nama akhir hanya jika berhasil. Meskipun aplikasi dipaksa keluar, proses ffmpeg dan file sementara yang tersisa dibersihkan. Keluar saat sedang mengenkode akan meminta konfirmasi.

### 6. Pemeriksaan sistem

![Pemeriksaan sistem](docs/images/self-check.jpg)

> Build rilis (v0.1.1, LGPL ffmpeg 9.0.2). Encoder perangkat lunak (x265 · x264) tidak disertakan, jadi hanya metode itu yang disembunyikan, dan notifikasi selesai ditampilkan mengikuti pengaturan macOS

Saat pertama kali dibuka (dan kapan saja dari Bantuan > Pemeriksaan Sistem…), aplikasi benar-benar menguji komponen yang dipakainya: menjalankan ffmpeg dan ffprobe, enkode uji H.265/H.264 dengan hardware, analisis kualitas (VMAF), penulisan ke folder output dan ruang kosong, serta performa enkode (throughput decoder dan encoder hardware). Metode enkode yang tidak dapat dipakai di Mac ini diblokir di pilihan, dan pengaturan yang direkomendasikan disesuaikan.

- **Folder output**: jika folder output berada di drive eksternal atau NAS, atau di folder Dokumen, Desktop, atau Unduhan, pemeriksaan otomatis saat dibuka tidak menyentuhnya agar tidak muncul permintaan izin begitu aplikasi dibuka. Folder seperti itu diperiksa saat Anda menjalankan pemeriksaan lagi atau menambah ke antrean. Jika drive tidak terhubung, akan ditampilkan "Drive tidak terhubung".
- **Notifikasi selesai**: diaktifkan dan dinonaktifkan di Pengaturan Sistem > Pemberitahuan > Dadumi di macOS. Aplikasi tidak dapat mengetahui apakah notifikasi aktif, jadi aplikasi mengarahkan Anda ke sana.

### 7. Izin macOS

- **Satu-satunya izin yang diperlukan adalah akses file dan folder**: folder Desktop, Dokumen, dan Unduhan, kartu SD dan drive eksternal (volume yang dapat dilepas), serta NAS (volume jaringan). Dadumi tidak memakai Akses Disk Penuh, Foto, kamera, mikrofon, perekaman layar, atau izin jaringan lokal.
- **Permintaan yang menjelaskan alasannya**: saat macOS meminta akses, ditampilkan mengapa Dadumi membutuhkannya (untuk membuka video dan musik yang Anda tambahkan, dan untuk menyimpan hasil ke folder output pilihan Anda), dalam 16 bahasa.
- **Langsung perbaiki**: jika sesuatu gagal karena akses diblokir, banner kesalahan, antrean enkode, dan pemeriksaan sistem menunjukkan tempat mengizinkannya dan tombol **"Buka Pengaturan"**, yang membuka Pengaturan Sistem > Privasi & Keamanan > File & Folder.
- **Tetap ada setelah pembaruan**: setiap versi ditandatangani dengan Developer ID yang sama, jadi memasang versi baru di atas versi lama tetap mempertahankan izin yang sudah Anda berikan.

---

## Bahasa

UI tersedia dalam 16 bahasa: 한국어 (bawaan) · English · 日本語 · 简体中文 · 繁體中文 · Español · Français · Deutsch · Português (Brasil) · Italiano · Русский · Polski · Nederlands · Tiếng Việt · ไทย · Bahasa Indonesia.

- Awalnya Dadumi mengikuti **bahasa macOS** (bahasa pertama di Pengaturan Sistem > Umum > Bahasa & Wilayah). Jika bahasa itu tidak didukung, Dadumi memakai bahasa Inggris.
- Untuk mengubahnya, pilih bahasa dari **menu bahasa di bilah atas**, atau dari **Tampilan > Bahasa (Language)** di bar menu. Bahasa langsung berubah (termasuk menu aplikasi) dan diingat untuk lain kali. Pilih **Otomatis (Bahasa Sistem)** untuk kembali mengikuti bahasa macOS.
- Bagian yang digambar oleh macOS sendiri, seperti tombol di panel Buka dan Simpan, mengikuti bahasa macOS. Alasan yang ditampilkan di permintaan akses folder dan drive macOS juga tersedia dalam ke-16 bahasa, jadi tampil dalam bahasa macOS.
- Catatan dan pesan kesalahan dari tugas yang sudah ada di antrean tetap dalam bahasa saat tugas itu dibuat.
- Terjemahan ada di `app/src/locales/<language>/*.json`; bahasa Korea (`ko`) adalah sumbernya. Terjemahan selain bahasa Korea belum ditinjau oleh penutur asli. Saat Anda mengubah teks, setiap bahasa harus memiliki kunci yang sama; uji katalog di `npx vitest run` menangkap kunci dan placeholder yang hilang.

---

## Pintasan keyboard

| Tombol | Tindakan |
|---|---|
| `Space` | Putar / Jeda (juga tombol ⏮ ▶ ⏭ di bawah pratinjau) |
| Tekan dan seret ke kiri/kanan di timeline | Memindahkan playhead (di mana saja pada penggaris waktu, trek video, atau trek musik). Menempel ke batas, awal, akhir, dan tanda I/O |
| Seret dengan `⌥` / dengan `⌘` | Gerakan halus pada kecepatan 1/10 / tanpa menempel |
| Usap dua jari ke kiri/kanan di trackpad | Menggeser playhead sedikit (dengan `⌥`: lebih halus) |
| Arahkan penunjuk ke timeline | Melihat adegan (gambar mini) dan waktu di titik itu |
| `←` / `→` | Maju/mundur satu bingkai (sesuai fps sumber; dengan `Shift`: 5 detik) |
| `Home` / `End` | Ke awal / akhir |
| `B` | Pisahkan di playhead |
| `Delete` | Hapus potongan terpilih (bagian berikutnya maju) |
| `I` / `O` | Awal / akhir rentang |
| `Esc` | Batalkan pilihan |
| `⌘Z` / `⇧⌘Z` | Kembalikan / Ulangi |
| `⌘N` / `⌘O` / `⌘S` / `⇧⌘S` | Proyek baru / Buka / Simpan / Simpan Sebagai |
| `⇧⌘I` / `⇧⌘M` | Tambah video / Tambah musik |
| `⌘E` | Tambahkan ke antrean (sesuai mode output) |
| `⌘/` | Pintasan dan Cara Penggunaan |

Pintasan tetap berfungsi meskipun sumber input lain (misalnya bahasa Korea) sedang aktif, karena pintasan mengikuti tombol fisik.

---

## Alur kerja

1. **Tambah File** atau seret file video ke jendela → file tersambung sesuai urutan di timeline
2. Potong bagian yang tidak diinginkan dengan `B` lalu tekan `Delete` (atau tandai rentang dengan `I`/`O` lalu potong rentang itu)
3. Jika ada beberapa klip, pilih **mode output** — Gabung jadi satu (satu video) / Satu per klip (satu video per klip)
4. **Tambah Musik** → musik otomatis mengisi durasi video dan dipotong di akhir (acak atau pilih lagu awal jika mau)
5. Periksa gaya warna — pilih di **Bandingkan Gaya Warna…** dan terapkan ke semua (dengan Satu per klip, Anda juga bisa mengaturnya per klip)
6. **Tambahkan ke Antrean** (`⌘E`) → tekan **Mulai Enkode** di antrean enkode, pantau kemajuannya, dan dapatkan notifikasi saat selesai

Format yang diterima: video `mp4 mov m4v mkv avi mts m2ts`, musik `mp3 wav m4a aac flac ogg aif aiff`.

---

## Persyaratan

- **Apple Silicon Mac** (arm64)
- **macOS 13 (Ventura) atau lebih baru** — untuk build yang menyertakan LGPL ffmpeg untuk distribusi ([docs/runtime-deps.md](docs/runtime-deps.md)). Build pengembangan lokal (yang menyalin ffmpeg dari Homebrew) hanya berjalan di versi macOS Mac tempat build itu dibuat atau yang lebih baru.
- Tidak ada lagi yang perlu dipasang. ffmpeg dan ffprobe sudah termasuk di dalam aplikasi.

## Pemasangan dan peluncuran pertama

1. Unduh `Dadumi_<version>_aarch64.dmg` dari [Releases](https://github.com/pathcosmos/dadumi/releases), buka, lalu seret Dadumi ke `Applications` (Aplikasi). Aplikasi ditandatangani dengan Developer ID dan dinotarisasi Apple, jadi peluncuran pertama hanya meminta sekali konfirmasi untuk aplikasi yang diunduh dari internet.
2. Saat pertama kali dibuka, pemeriksaan sistem terbuka dan mengukur kecepatan enkode hardware selama sekitar 20 detik (hanya menulis ke folder sementara).
3. **Izinkan akses file dan folder**: macOS bertanya saat pertama kali Dadumi membuka folder Desktop, Dokumen, atau Unduhan, kartu SD atau drive eksternal (volume yang dapat dilepas), atau NAS (volume jaringan). Klik Izinkan. Pembaruan mempertahankan izin ini.
   - Jika Anda mengeklik Jangan Izinkan, aktifkan di **Pengaturan Sistem > Privasi & Keamanan > File & Folder > Dadumi**. Jika sesuatu gagal karena akses diblokir, tombol "Buka Pengaturan" muncul di sebelah pesan kesalahan.
   - Dadumi tidak memakai Akses Disk Penuh, Foto, kamera, mikrofon, atau perekaman layar.
   - Jalankan tugas pertama dari kartu SD atau NAS saat layar tidak terkunci; tidak ada yang bisa menjawab permintaan izin di layar yang terkunci.
4. **Notifikasi selesai** diaktifkan dan dinonaktifkan di Pengaturan Sistem > Pemberitahuan > Dadumi di macOS.
5. **Pembaruan**: saat versi baru keluar, Dadumi menampilkan pemberitahuan di bagian atas tengah jendela ketika dibuka. Pembaruan dipasang lewat menu: di **Pembaruan > Periksa Pembaruan…** (atau **Pembaruan > Instal Dadumi 0.x…** jika versi baru sudah ditemukan), klik **Perbarui Sekarang** dan Dadumi mengunduh pembaruan, mengganti dirinya, lalu memulai ulang (yang sedang Anda edit dan antrean tetap ada). Dadumi tidak pernah mengunduh atau menginstal sendiri, dan saat enkode berjalan Anda bisa memperbarui setelah selesai. Versi 0.1.2 dan sebelumnya belum punya fitur ini, jadi ganti sekali dengan dmg.

## Membangun aplikasi

Alat pengembangan: Node.js + pnpm, Rust, Python 3. Build pengembangan lokal juga membutuhkan `ffmpeg` dari Homebrew.

```bash
cd app
pnpm install
```

```bash
pnpm build:app
```

`build:app` menyalin ffmpeg dari Homebrew beserta pustaka yang dibutuhkannya ke `src-tauri/resources` dengan `scripts/bundle-ffmpeg.py`, lalu membangun aplikasi (pengembangan lokal, GPL). Hasil: `app/src-tauri/target/release/bundle/macos/Dadumi.app`.

**Tanda tangan tetap (disarankan)**: build tanpa sertifikat mendapat tanda tangan ad-hoc, sehingga macOS bisa menganggap setiap build sebagai aplikasi yang berbeda.
Jika rantai kunci Anda memiliki sertifikat penandatanganan kode, berikan SHA-1 (atau namanya) di `APPLE_SIGNING_IDENTITY` saat membangun.
Aplikasi (`tauri build`) serta ffmpeg dan pustaka yang dibundel (`bundle-ffmpeg.py`) ditandatangani dengan sertifikat yang sama, dan designated requirement aplikasi
menjadi "bundle ID + nama sertifikat", sehingga aplikasi yang dibangun ulang dikenali sebagai aplikasi yang sama.

1. Buat sertifikat (sekali): di Xcode > Settings > Accounts, masuk dengan Apple ID Anda → pilih tim → Manage Certificates… → + → Apple Development. Apple ID gratis pun bisa.
2. Cari SHA-1: nilai 40 karakter di baris `Apple Development: <name> (<ID>)` dari perintah di bawah. Jika dua sertifikat memiliki nama yang sama, pakai SHA-1, bukan namanya.

```bash
security find-identity -v -p codesigning
```

```bash
APPLE_SIGNING_IDENTITY=<SHA-1> pnpm build:app
```

Build distribusi bekerja dengan cara yang sama (`APPLE_SIGNING_IDENTITY=<SHA-1> pnpm build:release`).
Sertifikat Apple Development untuk pengembangan di Mac Anda sendiri. Untuk mendistribusikan ke orang lain, Anda memerlukan sertifikat Developer ID dan notarisasi ([docs/distribution.md](docs/distribution.md)).
Periksa: `codesign -dvv app/src-tauri/target/release/bundle/macos/Dadumi.app` seharusnya menampilkan `Authority=Apple Development: …` dan `TeamIdentifier`.

**Build distribusi (macOS 13 atau lebih baru, LGPL ffmpeg)**: bangun aplikasi dan dmg untuk rilis GitHub dengan satu perintah.

```bash
pnpm build:release
```

Yang dilakukan `scripts/build-release.py`:
- Mengunduh LGPL ffmpeg dari rilis [ffmpeg-9.0.2-1](https://github.com/pathcosmos/dadumi/releases/tag/ffmpeg-9.0.2-1), memverifikasinya dengan `.sha256`-nya, lalu menambahkannya. File itu berasal dari workflow GitHub Actions "Build ffmpeg" (atau `scripts/build-ffmpeg.sh`). Untuk memakai file yang sudah Anda miliki, berikan `--prebuilt <tar.gz>`.
- Membangun aplikasi dan dmg di `app/src-tauri/target/dist/release/bundle/`, terpisah dari build pengembangan. Skrip ini tidak menimpa build pengembangan yang sedang berjalan, dan mengembalikan ffmpeg pengembangan (`src-tauri/resources`) setelah selesai.
- Memeriksa bahwa tanda tangan bundel utuh, bahwa ffmpeg berlisensi LGPL dan hanya memakai pustaka sistem, bahwa macOS minimum adalah 13, dan bahwa lisensi disertakan. Jika ada pemeriksaan yang gagal, skrip mencantumkan masalahnya dan keluar dengan galat.

Tanpa sertifikat, seluruh bundel mendapat tanda tangan ad-hoc (`signingIdentity: "-"` di `tauri.conf.json`). Karena tidak dinotarisasi, orang yang mengunduhnya harus mengeklik **Pengaturan Sistem > Privasi & Keamanan > Tetap Buka** sekali.

**Tanda tangan Developer ID dan notarisasi (setelah bergabung dengan Apple Developer Program, disarankan)**: membuat dmg yang terbuka tanpa peringatan.

1. Sertifikat (sekali): Xcode > Settings > Accounts > pilih tim > Manage Certificates… > + > **Developer ID Application**. Hanya Account Holder yang dapat membuatnya.
2. Akun notaris (sekali): buat kata sandi khusus app di appleid.apple.com > Sign-In and Security > App-Specific Passwords, lalu simpan di rantai kunci (perintahnya akan meminta kata sandi). Team ID Anda ada di developer.apple.com > Account > Membership.

```bash
xcrun notarytool store-credentials dadumi --apple-id <Apple ID> --team-id <Team ID>
```

3. Bangun, dengan memberikan SHA-1 dari sertifikat `Developer ID Application: …`:

```bash
APPLE_SIGNING_IDENTITY=<SHA-1> pnpm build:release
```

Aplikasi dan ffmpeg yang dibundel ditandatangani dengan hardened runtime dan secure timestamp (keduanya wajib untuk notarisasi), dan profil notaris diperiksa sebelum build dimulai. Jika pemeriksaan lolos, dmg ditandatangani, dikirim untuk notarisasi (biasanya beberapa menit), di-staple, lalu diperiksa dengan Gatekeeper untuk "Notarized Developer ID". Jika Apple menolaknya, skrip mencetak log dari Apple lalu keluar. Pakai `--notary-profile` untuk nama profil lain, atau `--no-notarize` untuk menguji penandatanganan saja.
Jangan mendistribusikan aplikasi yang dibangun dengan `pnpm build:app` (pengembangan lokal, GPL).

**File pembaruan otomatis**: saat notarisasi, skrip juga membuat `Dadumi_<versi>_aarch64.app.tar.gz`, `.sig`, dan `latest.json` di `release/bundle/updater/` (aplikasi dinotarisasi dan di-staple tersendiri, lalu diarsipkan dan ditandatangani). Salinan yang terpasang membaca `latest.json` dari rilis GitHub terbaru, jadi unggah ketiga file ini ke rilis bersama dmg. Kunci tanda tangan pembaruan terpisah dari sertifikat Apple: buat sekali (di bawah) dan masukkan isi file `.pub` ke `plugins.updater.pubkey` di `tauri.conf.json`. **Jika kunci hilang, Anda tidak bisa lagi mengirim pembaruan ke salinan yang terpasang**, jadi cadangkan. Path kunci: `--updater-key`; kata sandi: `TAURI_SIGNING_PRIVATE_KEY_PASSWORD` atau item rantai kunci `dadumi-updater`; tanpa file ini: `--no-updater` ([docs/distribution.md](docs/distribution.md), bagian 10, dalam bahasa Korea).

```bash
pnpm tauri signer generate -w ~/.tauri/dadumi-updater.key
```

Build LGPL tidak menyertakan x264 maupun x265, jadi mode "Perangkat lunak 2-pass" disembunyikan. Mode bawaan (kualitas otomatis HEVC hardware) tidak terpengaruh.

Jalankan dalam mode pengembangan:

```bash
pnpm tauri dev
```

## Pengujian

```bash
cd app && npx vitest run
```

```bash
cd app/src-tauri && cargo test
```

Pengujian yang mengenkode video sungguhan (`src/core/e2e*.test.ts`) hanya berjalan jika Anda memberikan path video contoh di variabel lingkungan.

## Struktur

```
app/
  src/core/         logika inti: pengeditan, tata letak musik, koreksi warna, penyusunan perintah, antrean, penyesuaian kualitas (dengan pengujian)
  src/components/   komponen UI (editor timeline, pengaturan output, antrean, perbandingan warna, pemeriksaan sistem)
  src/i18n/         pengaturan i18next, pemilihan bahasa, dan uji katalog
  src/locales/      teks UI per bahasa (ko = sumber; native.json dipakai oleh sisi Rust)
  src-tauri/        backend Rust (menjalankan ffmpeg dan kemajuannya, file, menu, penanganan keluar)
  scripts/          skrip pembundelan ffmpeg
docs/               rencana desain dan perbaikan, pemeriksaan distribusi dan publikasi, dependensi runtime (dalam bahasa Korea)
```

Dibangun dengan [Tauri 2](https://tauri.app) (Rust) + React + TypeScript + Vite dan [i18next](https://www.i18next.com); pemrosesan video oleh [FFmpeg](https://ffmpeg.org).

## Dokumen (dalam bahasa Korea)

- [docs/agents.en.md](docs/agents.en.md) (bahasa Inggris) — memakai Dadumi dari agen AI (Claude, Codex, …): menghubungkan server MCP, menyerahkan file dengan `open`, format file proyek (.dadumi), dan [JSON Schema](docs/dadumi-project.schema.json)-nya
- [docs/dev-setup.md](docs/dev-setup.md) — melanjutkan pengembangan di Mac lain: alat, build, pengujian, mode pengukuran dan mode uji
- [docs/encode-optimization-plan.md](docs/encode-optimization-plan.md) — pengukuran dan hasil performa enkode, teks tujuan untuk pekerjaan berikutnya (bagian 15)
- [docs/improvement-plan.md](docs/improvement-plan.md) — rencana perbaikan dan hasilnya
- [docs/distribution.md](docs/distribution.md) — distribusi lewat rilis GitHub dan App Store
- [docs/runtime-deps.md](docs/runtime-deps.md) — komponen yang dibutuhkan saat runtime dan cara ffmpeg disediakan
- [docs/publish-check.md](docs/publish-check.md) — pemeriksaan sebelum dipublikasikan, riset nama dan merek dagang

## Perubahan

Fitur yang terlihat oleh pengguna menurut tanggal (terbaru di atas). Riwayat lengkapnya ada di [README bahasa Korea](README.md#변경-이력).

### 2026-11-30
- **Panduan izin untuk pemasangan pertama**: saat macOS meminta akses ke folder atau drive, kini ditampilkan alasannya, dalam 16 bahasa (Info.plist dan `InfoPlist.strings`). Saat akses diblokir, pesan kesalahan, antrean, dan pemeriksaan sistem menunjukkan tempat mengizinkannya dan tombol "Buka Pengaturan". Pemeriksaan otomatis saat dibuka tidak lagi menyentuh folder output di drive eksternal, NAS, atau folder Dokumen, sehingga tidak muncul permintaan izin begitu aplikasi dibuka. Sumber yang diblokir macOS tidak lagi ditampilkan sebagai "sumber tidak ada", folder output di drive yang dicabut kini menampilkan "Drive tidak terhubung" alih-alih "izin ditolak", dan baris notifikasi di pemeriksaan sistem, yang dulu selalu menampilkan "Diizinkan", kini mengarahkan ke Pengaturan Sistem.
- **Build rilis**: `pnpm build:release` membangun dengan LGPL ffmpeg, memeriksa tanda tangan, lisensi, dan macOS minimum, serta melakukan notarisasi jika diberi sertifikat Developer ID. Rilis pertama: [v0.1.0](https://github.com/pathcosmos/dadumi/releases/tag/v0.1.0).
- **Pemeriksaan file proyek**: ekspresi frame rate, pengaturan, dan path sumber di file proyek diperiksa, sehingga file yang sengaja dimanipulasi tidak bisa menambahkan filter ffmpeg.
- **Dengarkan lagu dari daftar musik** ([#8](https://github.com/pathcosmos/dadumi/pull/8)): tombol ▶/■ pada setiap lagu memutar lagu itu saja, satu per satu.
  - Di bawah lagu yang sedang diputar, ada bilah kemajuan berbentuk gelombang dan waktunya; klik bilah untuk melompat.
  - Lagu yang terpotong di akhir video mendapat "Dengarkan potongan", yang memutar 10 detik sebelum titik potong dengan fade-out yang sama seperti enkode dan berhenti di titik potong, yang ditandai garis oranye di bilah.
  - Diputar pada kenyaringan yang disamakan jika "Samakan kenyaringan setiap lagu" aktif (semua lagu diturunkan dengan rasio yang sama jika ada yang akan melebihi 100%), dan daftar serta pratinjau utama saling menghentikan sehingga tidak pernah diputar bersamaan.
  - Teks baru dalam ke-16 bahasa.
- **Filmstrip** ([#5](https://github.com/pathcosmos/dadumi/pull/5), [#7](https://github.com/pathcosmos/dadumi/pull/7)): potongan di trek video menampilkan gambar adegan, dan mengarahkan penunjuk atau menyeret di timeline menampilkan adegan dan waktu di titik itu.
  - Satu kali jalan ffmpeg hanya membaca keyframe (decoding hardware, prioritas rendah) dan menulis satu gambar setiap 2 detik, di-cache per file (path, ukuran, waktu diubah). Set yang tidak dipakai selama 60 hari dan apa pun yang melebihi 1 GB dihapus saat aplikasi dibuka.
  - Selama gambar dibuat, gambar yang sudah jadi muncul setiap 1.5 detik. Sumber 30 menit di kartu SD butuh lebih dari 20 menit untuk selesai, dan sebelumnya tidak ada yang tampil sampai selesai.
  - **Bagian yang dipakai lebih dulu**: dulu gambar tetap dibuat dari awal file, jadi jika timeline memakai bagian akhir (misalnya menit ke-24), gambarnya baru muncul setelah lebih dari 20 menit dan potongan itu kosong gelap sampai saat itu. Kini bagian yang dipakai (5 detik di sekitar setiap potongan) mendapat sekitar 40 gambar per file lebih dulu dengan melompat langsung ke waktu tersebut (sekitar 0.6 dtk per gambar), dan pengisian berurutan berjalan setelah semua file selesai tahap ini. Dengan tiga sumber 4K 30 menit di kartu SD, bagian yang dipakai terisi dalam 15–25 detik per file, ketiganya dalam satu menit (sebelumnya: lebih dari 25 menit per file). Kedua tahap membaca sumber yang sama secara bersamaan memperlambat keduanya di kartu SD, jadi keduanya dijalankan bergantian.
  - Titik yang belum bergambar tetap berupa bilah warna klip, bukan kosong gelap.
  - Keluar dari aplikasi juga menghentikan ffmpeg yang membuat gambar.
- **Lewati penskalaan yang tidak perlu** ([#6](https://github.com/pathcosmos/dadumi/pull/6)): klip yang sudah sesuai dengan output (ukuran, limited range, piksel persegi, tanpa rotasi) dienkode tanpa scale/pad. Apa pun yang tidak diketahui tetap memakai rantai lengkap; nilainya disimpan di file proyek (dan dibaca lagi saat file ditautkan ulang). Enkode uji untuk pemeriksaan kualitas memakai filter yang sama.
- **Bahasa saat pertama dibuka** ([#7](https://github.com/pathcosmos/dadumi/pull/7)): layar pertama dan pemeriksaan sistem tidak lagi sekilas tampil dalam bahasa Korea; tanpa pilihan yang tersimpan, aplikasi dimulai dalam bahasa macOS (bahasa Inggris jika tidak didukung).
- **Tanda tangan tetap untuk build pengembangan**: dengan `APPLE_SIGNING_IDENTITY` diatur, ffmpeg, ffprobe, dan pustaka yang dibundel ditandatangani dengan sertifikat yang sama seperti aplikasi, sehingga macOS menganggap build ulang sebagai aplikasi yang sama (lihat [Membangun aplikasi](#membangun-aplikasi)).
- **Tidak ada sisa file di folder output NAS**: pemeriksaan penulisan folder output tidak lagi meninggalkan file `._.dadumi-check-…` di volume SMB.

### 2026-11-29
- **Menyeret playhead**: gerakan besar menampilkan keyframe terdekat lebih dulu sehingga sumber 4K pun langsung mengikuti, dan saat berhenti atau dilepas akan berhenti di bingkai yang tepat. Playhead menempel ke batas, awal, akhir, dan tanda I/O (`⌘`: nonaktif), `⌥` memberi gerakan halus berkecepatan 1/10, dan usapan trackpad menggesernya sedikit. Satu langkah tombol panah adalah satu bingkai sesuai fps sumber.
- **Musik di pratinjau**: dengan musik yang ditambahkan, pemutaran memutar musik yang diatur alih-alih suara asli (atau dicampur dengannya jika dipertahankan), di posisi, tingkat, dan fade yang sama seperti enkode.
- **Bahasa**: UI tersedia dalam 16 bahasa, mengikuti bahasa macOS secara bawaan, dan dapat diganti di bilah atas atau di Tampilan > Bahasa (Language).
- **Mode output**: setiap proyek memilih "Gabung jadi satu / Satu per klip", dan "Tambahkan ke Antrean" mengikutinya.
- **Gaya warna**: gaya per klip hanya dipilih dengan "Satu per klip". Gabung jadi satu memakai satu gaya, dengan hanya "Tanpa koreksi" per klip.
- **Asal tugas antrean**: setiap tugas menampilkan dari proyek dan mode mana tugas itu berasal, dan untuk Satu per klip, klip yang mana.
- **Musik acak**: lagu diacak sehingga lagu yang sama tidak pernah diputar dua kali berturut-turut; "Acak Ulang" membuat urutan baru. Dengan Satu per klip, setiap video mendapat urutan yang berbeda.
- **Lagu awal**: pilih lagu yang diputar paling awal, baik dalam urutan daftar maupun acak.
- **Pemilihan kecepatan untuk tugas panjang**: tugas berdurasi 5 menit atau lebih mengukur kecepatan enkode terpecah pada sumber sebenarnya (perkiraan dalam ±5% untuk tugas 30 menit di Mac mini M6).
- **Kemajuan Tambahkan ke Antrean**: setelah "Tambahkan ke Antrean" (⌘E), aplikasi menampilkan setiap langkah sampai tugas masuk antrean (uji kecepatan, pemeriksaan decode/baca/tulis, menunggu benchmark perangkat) dengan waktu berlalu, kemajuan, dan sisa waktu, lalu mengonfirmasi "✓ Ditambahkan ke antrean". Tombol dikunci selama penambahan, dan "Batal" langsung menghentikan pengukuran.
- **Bilah bawah tab antrean enkode**: menampilkan "▶ Mulai Enkode / ⏸ Jeda" dan "Bersihkan yang Selesai" alih-alih "Tambahkan ke Antrean". Batal dan hapus per tugas tetap ada di daftar.

## Lisensi dan pemberitahuan

- Kode Dadumi berlisensi [MIT License](LICENSE).
- FFmpeg yang disertakan dengan aplikasi berjalan sebagai program terpisah. Build distribusi memakai ffmpeg **LGPL** dan menyertakan teks lisensi serta informasi build (`Contents/Resources/licenses/`). ffmpeg Homebrew di build pengembangan lokal adalah **GPLv3** dengan x264 dan x265, jadi tidak dipakai untuk distribusi.
- Dadumi tidak berafiliasi dengan Blackmagic Design maupun DaVinci Resolve.

## Nama

"Dadumi" (다듬이) adalah alat tradisional Korea untuk memukul kain agar halus, dan katanya berasal dari "다듬다" (memangkas, merapikan). Aplikasi ini dinamai sesuai fungsinya: memotong dan menyambung video rekaman lalu merapikannya menjadi satu. Nama pengembangan awalnya adalah MiniCut (diganti karena sudah ada aplikasi dan proyek dengan nama itu; lihat [docs/publish-check.md](docs/publish-check.md) bagian 6).
