import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  TASKS,
  SUS_ITEMS,
  CSV_COLUMNS,
  tasksForPersona,
  computeSusScore,
  susGrade,
  isFilterError,
  detectDeviceType,
  buildSessionRecord,
  recordsToCsv,
  mergeSessions,
  summarizeSessions,
} from "../js/uji-core.js";

const EXPECTED_SHEET_COLUMNS = [
  "timestamp",
  "persona",
  "nama",
  "nim",
  "t1_answer",
  "t1_correct",
  "t1_gave_up",
  "t1_time_sec",
  "t1_filter_history",
  "t2_answer",
  "t2_correct",
  "t2_gave_up",
  "t2_time_sec",
  "t3_answer",
  "t3_correct",
  "t3_gave_up",
  "t3_time_sec",
  "t3_filter_history",
  "t4_answer",
  "t4_correct",
  "t4_gave_up",
  "t4_time_sec",
  "t5_answer",
  "t5_correct",
  "t5_gave_up",
  "t5_time_sec",
  "t6_answer",
  "t6_correct",
  "t6_gave_up",
  "t6_time_sec",
  "t7_answer",
  "t7_correct",
  "t7_gave_up",
  "t7_time_sec",
  "completion_rate_pct",
  "avg_time_sec",
  "total_tooltip_uses",
  ...Array.from({ length: 10 }, (_, index) => `sus_q${index + 1}`),
  "sus_score",
  "sus_grade",
  "feedback",
  "pernyataan_sukarela",
];

let passed = 0;
const failures = [];

function check(name, actual, expected) {
  try {
    assert.deepEqual(actual, expected);
    passed += 1;
    console.log(`PASS ${name}`);
  } catch {
    failures.push(name);
    console.log(
      `FAIL ${name}\n     got:      ${JSON.stringify(actual)}\n     expected: ${JSON.stringify(expected)}`
    );
  }
}

check("jumlah task = 7", TASKS.length, 7);
check("jumlah pernyataan SUS = 10", SUS_ITEMS.length, 10);
check(
  "persona Publik = task 1, 4, 7",
  tasksForPersona("Publik").map((task) => task.id),
  ["t1", "t4", "t7"]
);
check("persona Internal = 7 task", tasksForPersona("Internal").length, 7);

// SUS scoring checks
check("SUS sempurna = 100", computeSusScore([5, 1, 5, 1, 5, 1, 5, 1, 5, 1]), 100);
check("SUS netral = 50", computeSusScore([3, 3, 3, 3, 3, 3, 3, 3, 3, 3]), 50);
check("SUS terendah = 0", computeSusScore([1, 5, 1, 5, 1, 5, 1, 5, 1, 5]), 0);
check("SUS 75 = Grade B", susGrade(75), "B");
check("SUS 82.5 = Grade A", susGrade(82.5), "A");
check("SUS 70 = Grade C", susGrade(70), "C");

// Task evaluation checks
check(
  "Task 1 benar (Agustus, 89,7)",
  TASKS[0].evaluate({
    answers: { peakMonth: "Agustus", peakValue: "89,7" },
    currentPeriod: "2024",
    currentStation: "all",
  }).correct,
  true
);
check(
  "Task 1 salah nilai puncak",
  TASKS[0].evaluate({
    answers: { peakMonth: "Agustus", peakValue: "80" },
    currentPeriod: "2024",
    currentStation: "all",
  }).correct,
  false
);
check(
  "Task 2 benar (lonjakan Mei 18,0)",
  TASKS[1].evaluate({
    answers: { jumpMonth: "Mei", jumpPoints: "18,0" },
    currentPeriod: "2025",
    currentStation: "all",
  }).correct,
  true
);
check(
  "Task 2 gagal bila filter belum 2025",
  TASKS[1].evaluate({
    answers: { jumpMonth: "Mei", jumpPoints: "18,0" },
    currentPeriod: "all",
    currentStation: "all",
  }).correct,
  false
);
check(
  "Task 3 benar (November, 2024 lebih tinggi)",
  TASKS[2].evaluate({
    answers: { month: "November", higherYear: "2024" },
    currentPeriod: "all",
    currentStation: "all",
  }).correct,
  true
);
check(
  "Task 4 benar (344, 9,9%)",
  TASKS[3].evaluate({
    answers: { aboveCount: "344", abovePct: "9,9" },
    currentPeriod: "all",
    currentStation: "all",
  }).correct,
  true
);
check(
  "Task 5 benar (10 dari 22 perbandingan)",
  TASKS[4].evaluate({
    answers: { increaseCount: "10", comparisonCount: "22" },
    currentPeriod: "all",
    currentStation: "all",
  }).correct,
  true
);
check(
  "Task 6 benar (Kebon Jeruk vs Jagakarsa)",
  TASKS[5].evaluate({
    answers: {
      topAvg: "DKI5 – Kebon Jeruk",
      topMax: "DKI3 – Jagakarsa",
    },
    currentPeriod: "all",
    currentStation: "all",
  }).correct,
  true
);
check(
  "Task 7 benar (Kebon Jeruk 16,3%)",
  TASKS[6].evaluate({
    answers: { topStation: "DKI5 – Kebon Jeruk", topPct: "16,3" },
    currentPeriod: "all",
    currentStation: "all",
  }).correct,
  true
);

// Filter error helper
check("Task 1 periode 2024 bukan error", isFilterError(TASKS[0], "2024", "all"), false);
check("Task 1 periode 2025 dihitung error", isFilterError(TASKS[0], "2025", "all"), true);
check("Task 4 filter Semua Periode bukan error", isFilterError(TASKS[3], "all", "all"), false);
check("Task 6 stasiun bukan all dihitung error", isFilterError(TASKS[5], "all", "DKI1"), true);

// Device detection helper
check("detectDeviceType 390px = mobile", detectDeviceType({ width: 390, coarsePointer: true }), "mobile");
check("detectDeviceType 820px touch = tablet", detectDeviceType({ width: 820, coarsePointer: true }), "tablet");
check("detectDeviceType 1440px desktop = desktop", detectDeviceType({ width: 1440, coarsePointer: false }), "desktop");

// Session record + CSV output
const sampleRecord = buildSessionRecord({
  timestamp: "2026-11-25T10:00:00.000Z",
  respondentId: "AW-TEST-01",
  respondent: { nama: "Budi, S.Kom", nim: "24060124130001", consent: true },
  taskLogs: {
    t1: { answerText: "Bulan puncak: Agustus | Nilai puncak: 89,7 | Selisih: 33,3", correct: true, gaveUp: false, timeSec: 12.345, clicks: 2, errors: 0, filterOk: true, filterHistory: [], tooltipUsed: 1 },
    t2: { answerText: "Bulan puncak: Juni", correct: true, gaveUp: false, timeSec: 16.5, clicks: 3, errors: 0, filterOk: true, filterHistory: ["2024|all", "2025|all"], tooltipUsed: 2 },
    t3: { answerText: "Bulan: November", correct: true, gaveUp: false, timeSec: 19.2, clicks: 4, errors: 1, filterOk: true, filterHistory: ["2025|all", "all|all"], tooltipUsed: 0 },
    t4: { answerText: "Rata-rata tertinggi: DKI5", correct: true, gaveUp: false, timeSec: 22.1, clicks: 5, errors: 0, filterOk: true, filterHistory: [], tooltipUsed: 1 },
    t5: { answerText: "Tertinggi: DKI5", correct: true, gaveUp: false, timeSec: 20, clicks: 3, errors: 0, filterOk: true, filterHistory: [], tooltipUsed: 0 },
    t6: { answerText: "Valid DKI1: 333", correct: true, gaveUp: false, timeSec: 30, clicks: 6, errors: 0, filterOk: true, filterHistory: ["all|all", "2025|all", "2025|DKI1", "2025|DKI5"], tooltipUsed: 0 },
    t7: { answerText: "Stasiun tertinggi: DKI4", correct: true, gaveUp: false, timeSec: 24, clicks: 4, errors: 0, filterOk: true, filterHistory: ["2025|DKI5", "2025-05|DKI5", "2025-05|all", "2025-05|DKI4"], tooltipUsed: 0 },
  },
  susAnswers: [4, 2, 5, 1, 4, 2, 5, 1, 4, 2],
  feedback: 'Tooltip "Perbesar" tidak ada, tetapi tooltip grafik cukup membantu',
  deviceType: "mobile",
  viewport: "390x844",
});

check("device_type tersimpan = mobile", sampleRecord.device_type, "mobile");
check("pernyataan_sukarela tersimpan = Setuju", sampleRecord.pernyataan_sukarela, "Setuju");
check("completion_rate_pct = 100", sampleRecord.completion_rate_pct, 100);
check("total_errors = 1", sampleRecord.total_errors, 1);
check("total_tooltip_uses = 4", sampleRecord.total_tooltip_uses, 4);
check("t2_tooltip_used = 2", sampleRecord.t2_tooltip_used, 2);
check("sus_score sampel = 85", sampleRecord.sus_score, 85);
check("sus_grade sampel = A", sampleRecord.sus_grade, "A");

const publicRecord = buildSessionRecord({
  timestamp: "2026-11-25T12:00:00.000Z",
  respondentId: "AW-PUBLIC-01",
  persona: "Publik",
  respondent: { nama: "Andi", nim: "24060124130003", consent: true },
  taskLogs: {
    t1: { answerText: "Agustus", correct: true, timeSec: 4 },
    t4: { answerText: "344", correct: true, timeSec: 5 },
    t7: { answerText: "Kebon Jeruk", correct: true, timeSec: 6 },
  },
  susAnswers: [4, 2, 4, 2, 4, 2, 4, 2, 4, 2],
  feedback: "",
  deviceType: "mobile",
  viewport: "390x844",
});
check("persona Publik tersimpan", publicRecord.persona, "Publik");
check("completion Publik dari 3 task", publicRecord.completion_rate_pct, 100);
check("avg time Publik dari 3 task", publicRecord.avg_time_sec, 5);
check("task yang tidak dikerjakan dikosongkan", publicRecord.t2_correct, "");
check("task Publik tetap tercatat", publicRecord.t7_correct, 1);

const mixedSummary = summarizeSessions([sampleRecord, publicRecord]);
check("rekap persona", mixedSummary.personaCounts, { Publik: 1, Internal: 1 });
check("Task 1 diikuti 2 responden", mixedSummary.perTask[0].assignedCount, 2);
check("Task 2 hanya diikuti Internal", mixedSummary.perTask[1].assignedCount, 1);
check("Task 2 completion dari Internal", mixedSummary.perTask[1].completionPct, 100);

const csv = recordsToCsv([sampleRecord]);
const csvLines = csv.replace(/^\uFEFF/, "").trim().split("\r\n");
check("CSV memiliki header + 1 baris data", csvLines.length, 2);
check("CSV header cocok dengan CSV_COLUMNS", csvLines[0], CSV_COLUMNS.join(","));
check("CSV escape koma & kutip ganda aman", csvLines[1].includes('"Budi, S.Kom"') && csvLines[1].includes('"Tooltip ""Perbesar"" tidak ada, tetapi tooltip grafik cukup membantu"'), true);

const gasSource = readFileSync(
  new URL("../scripts/google-apps-script.gs", import.meta.url),
  "utf8"
);
const gasColumns = [
  ...gasSource
    .match(/var COLUMNS = \[([\s\S]*?)\];/)[1]
    .matchAll(/"([a-z0-9_]+)"/g),
].map((match) => match[1]);
check("skema CSV sesuai format Sheets", CSV_COLUMNS, EXPECTED_SHEET_COLUMNS);
check("skema Apps Script sesuai format Sheets", gasColumns, EXPECTED_SHEET_COLUMNS);

// Merge & summary checks
const secondRecord = buildSessionRecord({
  timestamp: "2026-11-25T11:00:00.000Z",
  respondentId: "AW-TEST-02",
  respondent: { nama: "Siti", nim: "24060124130002" },
  taskLogs: {
    t1: { answerText: "Agustus", correct: true, gaveUp: false, timeSec: 10, clicks: 1, errors: 0, filterOk: true, filterHistory: [], tooltipUsed: 0 },
    t2: { answerText: "Juni", correct: true, gaveUp: false, timeSec: 12, clicks: 2, errors: 0, filterOk: true, filterHistory: ["2024|all", "2025|all"], tooltipUsed: 1 },
    t3: { answerText: "Oktober", correct: false, gaveUp: false, timeSec: 28, clicks: 4, errors: 2, filterOk: false, filterHistory: ["2025|all"], tooltipUsed: 1 },
    t4: { answerText: "DKI5", correct: true, gaveUp: false, timeSec: 18, clicks: 3, errors: 0, filterOk: true, filterHistory: [], tooltipUsed: 1 },
    t5: { answerText: "DKI2", correct: false, gaveUp: false, timeSec: 21, clicks: 3, errors: 1, filterOk: true, filterHistory: [], tooltipUsed: 0 },
    t6: { answerText: "DKI5", correct: true, gaveUp: false, timeSec: 26, clicks: 5, errors: 0, filterOk: true, filterHistory: ["2025|DKI1", "2025|DKI5"], tooltipUsed: 1 },
    t7: { answerText: "DKI4", correct: true, gaveUp: false, timeSec: 20, clicks: 3, errors: 0, filterOk: true, filterHistory: ["2025-05|all", "2025-05|DKI4"], tooltipUsed: 0 },
  },
  susAnswers: [4, 2, 4, 2, 4, 2, 4, 2, 4, 2],
  feedback: "",
  deviceType: "desktop",
  viewport: "1440x900",
});

const { merged, unsyncedLocal } = mergeSessions([sampleRecord], [sampleRecord, secondRecord]);
check("mergeSessions dedup respondent_id", merged.length, 2);
check("mergeSessions urut terbaru dulu", merged[0].respondent_id, "AW-TEST-02");
check("mergeSessions mendeteksi 1 data lokal belum sinkron", unsyncedLocal.length, 1);

const cloudWithoutId = {
  timestamp: "2026-11-26T10:00:00.000Z",
  nim: "24060124130009",
  persona: "Publik",
  t1_correct: 1,
};
const localWithoutId = { ...cloudWithoutId, respondent_id: "AW-X" };
const dedupWithoutId = mergeSessions([cloudWithoutId], [localWithoutId]);
check("dedup tanpa respondent_id memakai nim+timestamp", dedupWithoutId.unsyncedLocal.length, 0);
check("dedup tanpa respondent_id tetap 1 baris", dedupWithoutId.merged.length, 1);

const summary = summarizeSessions(merged);
check("summary count = 2", summary.count, 2);
check("summary avgCompletionPct = 85.7", summary.avgCompletionPct, 85.7);
check("summary passCompletion = false (<90%)", summary.passCompletion, false);
check("summary avgSusScore = 80", summary.avgSusScore, 80);
check("summary passSus = true (>=75)", summary.passSus, true);
check("summary deviceCounts", summary.deviceCounts, { desktop: 1, mobile: 1, tablet: 0 });
check("summary perTask[2] (Task 3) completion = 50%", summary.perTask[2].completionPct, 50);
check("summary totalTooltipUses = 8", summary.totalTooltipUses, 8);

console.log(`\n${passed}/${passed + failures.length} checks passed`);
if (failures.length > 0) process.exit(1);
