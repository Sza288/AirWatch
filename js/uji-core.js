export const CONSENT_TEXT =
  "Saya menyatakan bahwa saya telah mengerti tujuan pelaksanaan pengujian ini dan setuju untuk terlibat secara sukarela.";

export const SUS_ITEMS = [
  "Saya berpikir akan sering menggunakan dashboard ini.",
  "Saya merasa dashboard ini terlalu rumit.",
  "Saya merasa dashboard ini mudah digunakan.",
  "Saya membutuhkan bantuan orang yang ahli untuk dapat menggunakan dashboard ini.",
  "Saya merasa fitur-fitur dashboard ini (filter, grafik, kartu KPI, tooltip) terpadu dengan baik.",
  "Saya merasa ada terlalu banyak ketidakkonsistenan pada dashboard ini.",
  "Saya membayangkan kebanyakan orang akan belajar menggunakan dashboard ini dengan sangat cepat.",
  "Saya merasa dashboard ini sangat membingungkan untuk digunakan.",
  "Saya merasa sangat percaya diri saat menggunakan dashboard ini.",
  "Saya perlu belajar banyak hal terlebih dahulu sebelum dapat menggunakan dashboard ini dengan baik.",
];

export const STATIONS = [
  "Bundaran HI",
  "Kelapa Gading",
  "Jagakarsa",
  "Lubang Buaya",
  "Kebon Jeruk",
];

export const MONTH_OPTIONS = [
  "Januari",
  "Februari",
  "Maret",
  "April",
  "Mei",
  "Juni",
  "Juli",
  "Agustus",
  "September",
  "Oktober",
  "November",
  "Desember",
];

export const STATION_OPTIONS = [
  "DKI1 – Bundaran HI",
  "DKI2 – Kelapa Gading",
  "DKI3 – Jagakarsa",
  "DKI4 – Lubang Buaya",
  "DKI5 – Kebon Jeruk",
];

function parseNumber(value) {
  const cleaned = String(value ?? "")
    .replace(/[^\d,.\-]/g, "")
    .replace(",", ".");
  const num = Number(cleaned);
  return Number.isFinite(num) ? num : NaN;
}

function near(value, target, tolerance = 0.1) {
  return !Number.isNaN(value) && Math.abs(value - target) <= tolerance;
}

function evaluateFields(task, answers) {
  const values = answers && typeof answers === "object" ? answers : {};
  const fields = {};
  let allCorrect = true;
  for (const field of task.fields) {
    const raw = values[field.key];
    let ok;
    if (field.type === "choice") {
      ok = String(raw ?? "").trim() === field.answer;
    } else {
      ok = near(parseNumber(raw), field.value, field.tol ?? 0.1);
    }
    fields[field.key] = ok;
    if (!ok) allCorrect = false;
  }
  return { allCorrect, fields };
}

function buildAnswerText(task, answers) {
  const values = answers && typeof answers === "object" ? answers : {};
  return task.fields
    .map((field) => {
      const raw = String(values[field.key] ?? "").trim();
      return `${field.shortLabel || field.label}: ${raw || "-"}`;
    })
    .join(" | ");
}

export const TASKS = [
  {
    id: "t1",
    number: 1,
    shortTitle: "Bulan ISPU tertinggi 2024",
    component: "Tren Rata-Rata ISPU Bulanan",
    instruction:
      "Pada filter Periode pilih Tahun 2024 dan biarkan Stasiun pada Semua Stasiun. Amati grafik Tren Rata-Rata ISPU Bulanan, lalu tentukan bulan dengan rata-rata ISPU tertinggi dan nilai tertingginya (sesuai angka yang tampil di grafik).",
    requiredPeriod: "2024",
    requiredStation: "all",
    requiresFilterAction: true,
    ensureStartPeriod: "all",
    ensureStartStation: "all",
    fields: [
      {
        key: "peakMonth",
        shortLabel: "Bulan puncak",
        label: "Bulan dengan rata-rata ISPU tertinggi",
        type: "choice",
        options: MONTH_OPTIONS,
        answer: "Agustus",
      },
      {
        key: "peakValue",
        shortLabel: "Nilai puncak",
        label: "Nilai rata-rata ISPU tertinggi",
        type: "number",
        unit: "poin",
        value: 89.7,
        tol: 0.7,
      },
    ],
    evaluate({ answers, currentPeriod, currentStation }) {
      const { allCorrect, fields } = evaluateFields(this, answers);
      const filterOk =
        currentPeriod === this.requiredPeriod &&
        currentStation === this.requiredStation;
      return {
        correct: allCorrect && filterOk,
        filterOk,
        fields,
        answerText: buildAnswerText(this, answers),
      };
    },
  },
  {
    id: "t2",
    number: 2,
    shortTitle: "Lonjakan ISPU paling tajam 2025",
    component: "Tren Rata-Rata ISPU Bulanan",
    instruction:
      "Ubah filter Periode menjadi Tahun 2025 dan biarkan Stasiun pada Semua Stasiun. Amati grafik Tren Rata-Rata ISPU Bulanan (anotasi dan tooltip), lalu tentukan bulan dengan lonjakan paling tajam dibanding bulan sebelumnya dan berapa poin kenaikannya.",
    requiredPeriod: "2025",
    requiredStation: "all",
    requiresFilterAction: true,
    ensureStartPeriod: "2024",
    ensureStartStation: "all",
    fields: [
      {
        key: "jumpMonth",
        shortLabel: "Bulan lonjakan",
        label: "Bulan dengan lonjakan paling tajam",
        type: "choice",
        options: MONTH_OPTIONS,
        answer: "Mei",
      },
      {
        key: "jumpPoints",
        shortLabel: "Kenaikan",
        label: "Besar kenaikan",
        type: "number",
        unit: "poin",
        value: 17.98,
        tol: 0.1,
      },
    ],
    evaluate({ answers, currentPeriod, currentStation }) {
      const { allCorrect, fields } = evaluateFields(this, answers);
      const filterOk =
        currentPeriod === this.requiredPeriod &&
        currentStation === this.requiredStation;
      return {
        correct: allCorrect && filterOk,
        filterOk,
        fields,
        answerText: buildAnswerText(this, answers),
      };
    },
  },
  {
    id: "t3",
    number: 3,
    shortTitle: "Selisih terbesar 2024 vs 2025",
    component: "Perbandingan Bulan Sama: 2024 vs 2025",
    instruction:
      "Ubah filter Periode menjadi Semua Periode dan biarkan Stasiun pada Semua Stasiun. Amati grafik Perbandingan Bulan Sama: 2024 vs 2025, lalu tentukan bulan dengan selisih terbesar dan tahun mana yang nilainya lebih tinggi.",
    requiredPeriod: "all",
    requiredStation: "all",
    requiresFilterAction: true,
    ensureStartPeriod: "2025",
    ensureStartStation: "all",
    fields: [
      {
        key: "month",
        shortLabel: "Bulan",
        label: "Bulan dengan selisih terbesar",
        type: "choice",
        options: MONTH_OPTIONS,
        answer: "November",
      },
      {
        key: "higherYear",
        shortLabel: "Tahun lebih tinggi",
        label: "Tahun dengan nilai lebih tinggi",
        type: "choice",
        options: ["2024", "2025"],
        answer: "2024",
      },
    ],
    evaluate({ answers, currentPeriod, currentStation }) {
      const { allCorrect, fields } = evaluateFields(this, answers);
      const filterOk =
        currentPeriod === this.requiredPeriod &&
        currentStation === this.requiredStation;
      return {
        correct: allCorrect && filterOk,
        filterOk,
        fields,
        answerText: buildAnswerText(this, answers),
      };
    },
  },
  {
    id: "t4",
    number: 4,
    shortTitle: "Membaca kartu ringkasan (KPI)",
    component: "Kartu Ringkasan (KPI)",
    instruction:
      "Biarkan filter Periode Semua Periode dan Stasiun Semua Stasiun. Lihat kartu KPI Pengamatan ISPU > 100 dan Persentase ISPU > 100, lalu tentukan jumlah pengamatan ISPU di atas 100 dan persentasenya dari seluruh pengamatan.",
    requiredPeriod: "all",
    requiredStation: "all",
    requiresFilterAction: false,
    ensureStartPeriod: "all",
    ensureStartStation: "all",
    fields: [
      {
        key: "aboveCount",
        shortLabel: "Jumlah >100",
        label: "Jumlah pengamatan ISPU > 100",
        type: "number",
        unit: "observasi",
        value: 344,
        tol: 0,
      },
      {
        key: "abovePct",
        shortLabel: "Persentase >100",
        label: "Persentase ISPU > 100",
        type: "number",
        unit: "%",
        value: 9.9,
        tol: 0.1,
      },
    ],
    evaluate({ answers, currentPeriod, currentStation }) {
      const { allCorrect, fields } = evaluateFields(this, answers);
      const filterOk =
        currentPeriod === this.requiredPeriod &&
        currentStation === this.requiredStation;
      return {
        correct: allCorrect && filterOk,
        filterOk,
        fields,
        answerText: buildAnswerText(this, answers),
      };
    },
  },
  {
    id: "t5",
    number: 5,
    shortTitle: "Membaca kartu ringkasan tren (KPI)",
    component: "Kartu Ringkasan (KPI)",
    instruction:
      "Biarkan filter Periode Semua Periode dan Stasiun Semua Stasiun. Lihat kartu KPI Bulan dengan kenaikan rata-rata, lalu tentukan berapa bulan yang rata-rata ISPU-nya naik dibanding bulan sebelumnya dan dari berapa perbandingan bulan.",
    requiredPeriod: "all",
    requiredStation: "all",
    requiresFilterAction: false,
    ensureStartPeriod: "all",
    ensureStartStation: "all",
    fields: [
      {
        key: "increaseCount",
        shortLabel: "Bulan naik",
        label: "Bulan dengan rata-rata ISPU naik",
        type: "number",
        unit: "bulan",
        value: 10,
        tol: 0,
      },
      {
        key: "comparisonCount",
        shortLabel: "Total perbandingan",
        label: "Total perbandingan bulan berurutan",
        type: "number",
        unit: "perbandingan",
        value: 22,
        tol: 0,
      },
    ],
    evaluate({ answers, currentPeriod, currentStation }) {
      const { allCorrect, fields } = evaluateFields(this, answers);
      const filterOk =
        currentPeriod === this.requiredPeriod &&
        currentStation === this.requiredStation;
      return {
        correct: allCorrect && filterOk,
        filterOk,
        fields,
        answerText: buildAnswerText(this, answers),
      };
    },
  },
  {
    id: "t6",
    number: 6,
    shortTitle: "Stasiun dengan ISPU tertinggi",
    component: "Rata-Rata dan Maksimum ISPU per Stasiun",
    instruction:
      "Biarkan filter Periode Semua Periode dan Stasiun Semua Stasiun. Lihat grafik Rata-Rata dan Maksimum ISPU per Stasiun, lalu tentukan stasiun dengan rata-rata ISPU tertinggi dan stasiun dengan nilai maksimum tertinggi.",
    requiredPeriod: "all",
    requiredStation: "all",
    requiresFilterAction: false,
    ensureStartPeriod: "all",
    ensureStartStation: "all",
    fields: [
      {
        key: "topAvg",
        shortLabel: "Rata-rata tertinggi",
        label: "Stasiun dengan rata-rata ISPU tertinggi",
        type: "choice",
        options: STATION_OPTIONS,
        answer: "DKI5 – Kebon Jeruk",
      },
      {
        key: "topMax",
        shortLabel: "Maksimum tertinggi",
        label: "Stasiun dengan nilai maksimum tertinggi",
        type: "choice",
        options: STATION_OPTIONS,
        answer: "DKI3 – Jagakarsa",
      },
    ],
    evaluate({ answers, currentPeriod, currentStation }) {
      const { allCorrect, fields } = evaluateFields(this, answers);
      const filterOk =
        currentPeriod === this.requiredPeriod &&
        currentStation === this.requiredStation;
      return {
        correct: allCorrect && filterOk,
        filterOk,
        fields,
        answerText: buildAnswerText(this, answers),
      };
    },
  },
  {
    id: "t7",
    number: 7,
    shortTitle: "Stasiun paling sering Tidak Sehat",
    component: "Seberapa Sering Tidak Sehat ke Atas, per Stasiun",
    instruction:
      "Biarkan filter Periode Semua Periode dan Stasiun Semua Stasiun. Lihat grafik Seberapa Sering Tidak Sehat ke Atas, per Stasiun, lalu tentukan stasiun dengan persentase tertinggi dan berapa persentasenya.",
    requiredPeriod: "all",
    requiredStation: "all",
    requiresFilterAction: false,
    ensureStartPeriod: "all",
    ensureStartStation: "all",
    fields: [
      {
        key: "topStation",
        shortLabel: "Tertinggi",
        label: "Stasiun dengan persentase tertinggi",
        type: "choice",
        options: STATION_OPTIONS,
        answer: "DKI5 – Kebon Jeruk",
      },
      {
        key: "topPct",
        shortLabel: "Persentase",
        label: "Persentasenya",
        type: "number",
        unit: "%",
        value: 16.3,
        tol: 0.3,
      },
    ],
    evaluate({ answers, currentPeriod, currentStation }) {
      const { allCorrect, fields } = evaluateFields(this, answers);
      const filterOk =
        currentPeriod === this.requiredPeriod &&
        currentStation === this.requiredStation;
      return {
        correct: allCorrect && filterOk,
        filterOk,
        fields,
        answerText: buildAnswerText(this, answers),
      };
    },
  },
];

export const TASK_FIELD_SUFFIXES = [
  "answer",
  "correct",
  "gave_up",
  "time_sec",
  "clicks",
  "errors",
  "filter_ok",
  "filter_history",
  "tooltip_used",
];

export const PERSONAS = {
  Publik: {
    label: "Publik",
    hint: "3 task singkat: 1, 4, dan 7",
    taskIds: ["t1", "t4", "t7"],
  },
  Internal: {
    label: "Internal",
    hint: "Seluruh 7 task",
    taskIds: TASKS.map((task) => task.id),
  },
};

export const PERSONA_OPTIONS = Object.keys(PERSONAS);

export function tasksForPersona(persona) {
  const selected = PERSONAS[persona] || PERSONAS.Internal;
  return TASKS.filter((task) => selected.taskIds.includes(task.id));
}

const SHEET_TASK_FIELDS = {
  t1: ["answer", "correct", "gave_up", "time_sec", "filter_history"],
  t2: ["answer", "correct", "gave_up", "time_sec"],
  t3: ["answer", "correct", "gave_up", "time_sec", "filter_history"],
  t4: ["answer", "correct", "gave_up", "time_sec"],
  t5: ["answer", "correct", "gave_up", "time_sec"],
  t6: ["answer", "correct", "gave_up", "time_sec"],
  t7: ["answer", "correct", "gave_up", "time_sec"],
};

export const CSV_COLUMNS = [
  "timestamp",
  "persona",
  "nama",
  "nim",
  ...TASKS.flatMap((task) =>
    SHEET_TASK_FIELDS[task.id].map((suffix) => `${task.id}_${suffix}`)
  ),
  "completion_rate_pct",
  "avg_time_sec",
  "total_tooltip_uses",
  ...SUS_ITEMS.map((_, index) => `sus_q${index + 1}`),
  "sus_score",
  "sus_grade",
  "feedback",
  "pernyataan_sukarela",
];

export function detectDeviceType({ width, coarsePointer = false }) {
  if (width <= 768) return "mobile";
  if (width <= 1024 && coarsePointer) return "tablet";
  return "desktop";
}

export function computeSusScore(answers) {
  if (!Array.isArray(answers) || answers.length !== 10) {
    throw new Error("SUS membutuhkan tepat 10 jawaban (skala 1–5).");
  }
  let total = 0;
  for (let i = 0; i < 10; i += 1) {
    const val = Number(answers[i]);
    if (!Number.isInteger(val) || val < 1 || val > 5) {
      throw new Error(`Jawaban SUS nomor ${i + 1} harus bilangan bulat 1–5.`);
    }
    total += i % 2 === 0 ? val - 1 : 5 - val;
  }
  return Number((total * 2.5).toFixed(1));
}

export function susGrade(score) {
  if (score >= 80.3) return "A";
  if (score >= 75) return "B";
  if (score >= 68) return "C";
  if (score >= 51) return "D";
  return "F";
}

export function isFilterError(task, period, station) {
  if (!task) return false;
  if (task.multiStep) return false;
  return period !== task.requiredPeriod || station !== task.requiredStation;
}

export function buildSessionRecord({
  timestamp,
  respondentId,
  persona = "Internal",
  respondent,
  taskLogs,
  susAnswers,
  feedback,
  deviceType,
  viewport,
}) {
  const susScore = computeSusScore(susAnswers);
  const record = {
    timestamp,
    respondent_id: respondentId,
    persona: PERSONAS[persona] ? persona : "Internal",
    nama: String(respondent?.nama ?? "").trim(),
    nim: String(respondent?.nim ?? "").trim(),
  };
  const activeTasks = tasksForPersona(record.persona);
  const activeIds = new Set(activeTasks.map((task) => task.id));

  let correctCount = 0;
  let totalTime = 0;
  let totalErrors = 0;
  let totalTooltipUses = 0;

  for (const task of TASKS) {
    if (!activeIds.has(task.id)) {
      for (const suffix of TASK_FIELD_SUFFIXES) {
        record[`${task.id}_${suffix}`] = "";
      }
      continue;
    }
    const log = taskLogs[task.id] || {};
    const correct = log.correct ? 1 : 0;
    const gaveUp = log.gaveUp ? 1 : 0;
    const timeSec = Number((Number(log.timeSec) || 0).toFixed(2));
    const clicks = Number(log.clicks) || 0;
    const errors = Number(log.errors) || 0;
    const filterOk = log.filterOk ? 1 : 0;
    const tooltipUsed = Number(log.tooltipUsed) || 0;

    correctCount += correct;
    totalTime += timeSec;
    totalErrors += errors;
    totalTooltipUses += tooltipUsed;

    record[`${task.id}_answer`] = String(log.answerText ?? "-");
    record[`${task.id}_correct`] = correct;
    record[`${task.id}_gave_up`] = gaveUp;
    record[`${task.id}_time_sec`] = timeSec;
    record[`${task.id}_clicks`] = clicks;
    record[`${task.id}_errors`] = errors;
    record[`${task.id}_filter_ok`] = filterOk;
    record[`${task.id}_filter_history`] = Array.isArray(log.filterHistory)
      ? log.filterHistory.join(">")
      : "";
    record[`${task.id}_tooltip_used`] = tooltipUsed;
  }

  record.completion_rate_pct = Number(
    ((correctCount / activeTasks.length) * 100).toFixed(1)
  );
  record.avg_time_sec = Number((totalTime / activeTasks.length).toFixed(2));
  record.total_errors = totalErrors;
  record.total_tooltip_uses = totalTooltipUses;

  for (let i = 0; i < 10; i += 1) {
    record[`sus_q${i + 1}`] = Number(susAnswers[i]);
  }
  record.sus_score = susScore;
  record.sus_grade = susGrade(susScore);
  record.feedback = String(feedback ?? "").trim();
  record.device_type = String(deviceType ?? "desktop");
  record.viewport = String(viewport ?? "");
  record.pernyataan_sukarela = respondent?.consent ? "Setuju" : "Tidak";

  return record;
}

export function csvEscape(value) {
  const str = value === null || value === undefined ? "" : String(value);
  if (/[",\r\n]/.test(str)) {
    return `"${str.replaceAll('"', '""')}"`;
  }
  return str;
}

export function recordsToCsv(records) {
  const header = CSV_COLUMNS.map(csvEscape).join(",");
  const lines = records.map((record) =>
    CSV_COLUMNS.map((col) => csvEscape(record[col])).join(",")
  );
  return `\uFEFF${[header, ...lines].join("\r\n")}\r\n`;
}

function sessionKey(row) {
  if (!row || typeof row !== "object") return "";
  const nim = String(row.nim ?? "").trim();
  const timestamp = String(row.timestamp ?? "").trim();
  if (nim && timestamp) return `${nim}|${timestamp}`;
  return String(row.respondent_id ?? "").trim();
}

export function mergeSessions(cloudRows = [], localRows = []) {
  const byId = new Map();
  const cloudKeys = new Set();

  for (const row of cloudRows) {
    if (!row || typeof row !== "object") continue;
    const key = sessionKey(row) || `cloud-${byId.size}`;
    if (sessionKey(row)) cloudKeys.add(key);
    byId.set(key, { ...row, _source: "sheets" });
  }

  const unsyncedLocal = [];
  for (const row of localRows) {
    if (!row || typeof row !== "object") continue;
    const key = sessionKey(row) || `local-${byId.size}`;
    if (sessionKey(row) && cloudKeys.has(key)) continue;
    if (!byId.has(key)) {
      byId.set(key, { ...row, _source: "lokal" });
      unsyncedLocal.push(row);
    }
  }

  const merged = [...byId.values()].sort((a, b) =>
    String(b.timestamp ?? "").localeCompare(String(a.timestamp ?? ""))
  );

  return { merged, unsyncedLocal };
}

export function summarizeSessions(records = []) {
  const count = records.length;
  const deviceCounts = { desktop: 0, mobile: 0, tablet: 0 };

  if (count === 0) {
    return {
      count: 0,
      deviceCounts,
      personaCounts: { Publik: 0, Internal: 0 },
      avgCompletionPct: 0,
      passCompletion: false,
      avgTimeSec: 0,
      passTime: false,
      avgErrorsPerUser: 0,
      totalErrors: 0,
      totalTooltipUses: 0,
      avgSusScore: 0,
      avgSusGrade: "-",
      passSus: false,
      perTask: TASKS.map((task) => ({
        id: task.id,
        number: task.number,
        shortTitle: task.shortTitle,
        component: task.component,
        assignedCount: 0,
        completionPct: 0,
        avgTimeSec: 0,
        totalErrors: 0,
        gaveUpCount: 0,
        tooltipCount: 0,
      })),
    };
  }

  let sumCompletion = 0;
  let sumAvgTime = 0;
  let sumErrors = 0;
  let sumTooltip = 0;
  let sumSus = 0;
  const personaCounts = { Publik: 0, Internal: 0 };

  for (const row of records) {
    const dev = String(row.device_type || "desktop").toLowerCase();
    if (dev === "mobile") deviceCounts.mobile += 1;
    else if (dev === "tablet") deviceCounts.tablet += 1;
    else deviceCounts.desktop += 1;

    const persona = PERSONAS[row.persona] ? row.persona : "Internal";
    personaCounts[persona] += 1;

    sumCompletion += Number(row.completion_rate_pct) || 0;
    sumAvgTime += Number(row.avg_time_sec) || 0;
    sumErrors += Number(row.total_errors) || 0;
    sumTooltip += Number(row.total_tooltip_uses) || 0;
    sumSus += Number(row.sus_score) || 0;
  }

  const avgCompletionPct = Number((sumCompletion / count).toFixed(1));
  const avgTimeSec = Number((sumAvgTime / count).toFixed(2));
  const avgErrorsPerUser = Number((sumErrors / count).toFixed(2));
  const avgSusScore = Number((sumSus / count).toFixed(1));

  const perTask = TASKS.map((task) => {
    let assigned = 0;
    let correct = 0;
    let timeSum = 0;
    let errors = 0;
    let gaveUp = 0;
    let tooltip = 0;
    for (const row of records) {
      const raw = row[`${task.id}_correct`];
      if (raw === "" || raw === undefined || raw === null) continue;
      assigned += 1;
      correct += Number(raw) ? 1 : 0;
      timeSum += Number(row[`${task.id}_time_sec`]) || 0;
      errors += Number(row[`${task.id}_errors`]) || 0;
      gaveUp += Number(row[`${task.id}_gave_up`]) ? 1 : 0;
      tooltip += Number(row[`${task.id}_tooltip_used`]) || 0;
    }
    return {
      id: task.id,
      number: task.number,
      shortTitle: task.shortTitle,
      component: task.component,
      assignedCount: assigned,
      completionPct: Number(((assigned ? correct / assigned : 0) * 100).toFixed(1)),
      avgTimeSec: Number((assigned ? timeSum / assigned : 0).toFixed(2)),
      totalErrors: errors,
      gaveUpCount: gaveUp,
      tooltipCount: tooltip,
    };
  });

  return {
    count,
    deviceCounts,
    personaCounts,
    avgCompletionPct,
    passCompletion: avgCompletionPct >= 90,
    avgTimeSec,
    passTime: avgTimeSec <= 30,
    avgErrorsPerUser,
    totalErrors: sumErrors,
    totalTooltipUses: sumTooltip,
    avgSusScore,
    avgSusGrade: susGrade(avgSusScore),
    passSus: avgSusScore >= 75,
    perTask,
  };
}
