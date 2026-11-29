# AirWatch Jakarta — Dashboard ISPU + Sistem Uji Usability

Dashboard pemantauan **Indeks Standar Pencemar Udara (ISPU) DKI Jakarta** (2024–2025), plus halaman pengujian usability task user (ISO 9241-11 + SUS). Dashboard dibangun tanpa framework dan tanpa build step; visual memakai SVG yang dirender langsung, dan data ISPU tertanam inline sehingga halaman dashboard bisa dibuka langsung tanpa server.

## Cara menjalankan

Dashboard `index.html` bisa dibuka langsung (double-click / `file://`) karena data tertanam di `js/airwatch.js`.

Halaman pengujian `uji.html` memakai ES module dan fetch ke Google Sheets, jadi harus dijalankan melalui server lokal:

```bash
python3 -m http.server 8000
# atau
python -m http.server 8000
```

Buka:

- `http://localhost:8000/` — dashboard AirWatch Jakarta.
- `http://localhost:8000/uji.html` — form pengujian task user.
- `http://localhost:8000/uji.html#?admin=1` — panel peneliti (rekap hasil).

Tes angka acuan dan logika task:

```bash
npm test
# atau
node tests/uji.test.js
```

Butuh Node.js 18+ (package memakai `"type": "module"`).

## Struktur folder

```text
MetroScope-main/
├── index.html                 # dashboard AirWatch Jakarta (utama)
├── uji.html                   # form pengujian usability
├── css/
│   ├── airwatch.css           # gaya dashboard AirWatch (di-scope .airwatch)
│   └── uji.css                # gaya halaman pengujian (intro, dock, SUS, admin)
├── js/
│   ├── airwatch.js            # modul dashboard AirWatch (window.renderAirwatch + data inline)
│   ├── uji-core.js            # task, SUS, skema CSV, agregasi hasil
│   └── uji.js                 # alur pengujian (intro+persona → task → SUS → selesai → admin)
├── scripts/
│   └── google-apps-script.gs  # kolektor/pembaca hasil ke Google Sheets
├── tests/
│   └── uji.test.js
├── package.json
└── README.md
```

## Fitur dashboard

- Filter **Periode** (semua / tahunan / bulanan) dan **Stasiun** (semua / DKI1–DKI5), tombol reset.
- 3 kartu ringkasan: jumlah dan persentase pengamatan ISPU > 100, serta jumlah bulan dengan kenaikan rata-rata.
- 4 visual:
  1. Tren rata-rata ISPU bulanan + ambang Tidak Sehat (100) + lonjakan terbesar.
  2. Perbandingan bulan yang sama 2024 vs 2025.
  3. Rata-rata dan maksimum ISPU per stasiun.
  4. Persentase pengamatan Tidak Sehat ke atas per stasiun.
- Tooltip nilai eksak pada setiap titik, batang, dan segmen.
- Responsif untuk laptop dan HP.

## Data dan angka acuan

Dataset: `Satu Data Jakarta — Dataset ISPU DKI Jakarta 2024–2025 (hasil cleaning)`.

| Metrik | Nilai |
|---|---|
| Observasi valid | 3480 (dari 3500 baris, 20 ISPU kosong diabaikan) |
| Pengamatan ISPU > 100 | 344 |
| Persentase ISPU > 100 | 9,9% |
| Observasi 2024 | 1824 |
| Observasi 2025 | 1656 |
| Rata-rata ISPU DKI4 (Lubang Buaya) | 70,8 |
| Stasiun paling sering Tidak Sehat ke atas | Kebon Jeruk (16,3%) |

## 7 task usability

Persona dipilih di awal pengujian: **Publik** hanya mengerjakan Task 1, 4, dan 7; **Internal** mengerjakan ketujuh task. Nomor task tetap sesuai tabel ini agar kolom `t1`–`t7` di Sheets konsisten; task yang tidak dikerjakan dikosongkan (`""`) dan tidak ikut dihitung dalam rekap per-task.

| # | Task | Jawaban acuan | Filter yang diuji |
|---|---|---|---|
| 1 | Puncak ISPU tahun 2024 | Agustus; 89,7 poin; selisih 33,3 poin | Periode = 2024 |
| 2 | Lonjakan ISPU tahun 2025 | Juni 94,8; lonjakan Mei +18,0 poin (+27,3%) | Periode = 2025 |
| 3 | Selisih terbesar 2024 vs 2025 | November; 71,4 vs 55,4; selisih 16,0; 2024 lebih buruk | Semua periode |
| 4 | Stasiun rata-rata tertinggi | Kebon Jeruk 76,6; maksimum tertinggi Jagakarsa 202; tidak sama | Semua stasiun |
| 5 | Frekuensi pencemaran tertinggi | Kebon Jeruk 16,3%; +6,4 vs rata-rata; terendah Jagakarsa 4,9% | Semua periode/stasiun |
| 6 | Perubahan info lewat filter | DKI1 333 valid/31 di atas 100/9,3%; DKI5 332/47/14,2% | Periode 2025, DKI1 vs DKI5 |
| 7 | Kombinasi filter bulanan & stasiun | Lubang Buaya 93,0 | Mei 2025, semua stasiun lalu DKI4 |

Metrik interaksi lengkap (klik, error, status filter, tooltip per task, tipe perangkat, viewport) tetap dicatat di cache lokal browser, tetapi tidak ikut diekspor ke format ringkas di bawah.

## Skema CSV hasil uji

Satu baris per responden dengan urutan kolom persis:

```text
timestamp persona nama nim
t1_answer t1_correct t1_gave_up t1_time_sec t1_filter_history
t2_answer t2_correct t2_gave_up t2_time_sec
t3_answer t3_correct t3_gave_up t3_time_sec t3_filter_history
t4_answer t4_correct t4_gave_up t4_time_sec
t5_answer t5_correct t5_gave_up t5_time_sec
t6_answer t6_correct t6_gave_up t6_time_sec
t7_answer t7_correct t7_gave_up t7_time_sec
completion_rate_pct avg_time_sec total_tooltip_uses
sus_q1 sus_q2 sus_q3 sus_q4 sus_q5 sus_q6 sus_q7 sus_q8 sus_q9 sus_q10
sus_score sus_grade feedback pernyataan_sukarela
```

Dedup pengiriman memakai kombinasi `nim` + `timestamp` karena `respondent_id` tidak ada di format ini.

## Integrasi Google Sheets

`scripts/google-apps-script.gs` menerima hasil pengujian ke sheet `Hasil_Uji_Kinerja` dengan urutan kolom sama seperti skema CSV di atas. Sebelum dipakai, deploy ulang skrip di Google Apps Script dan atur `ADMIN_PIN` di Script Properties. URL webhook dipasang di `js/uji.js` (konstanta `GOOGLE_SHEETS_WEBHOOK_URL`).
