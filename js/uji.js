import {
  CONSENT_TEXT,
  TASKS,
  SUS_ITEMS,
  PERSONAS,
  PERSONA_OPTIONS,
  tasksForPersona,
  isFilterError,
  detectDeviceType,
  buildSessionRecord,
  recordsToCsv,
  mergeSessions,
  summarizeSessions,
} from "./uji-core.js";

function esc(value) {
  return String(value)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

// Tempel URL Web App Google Apps Script Anda di bawah ini setelah deploy
// (panduan & skrip lengkap ada di scripts/google-apps-script.gs).
// Verifikasi PIN peneliti dilakukan sepenuhnya di sisi server Apps Script.
const GOOGLE_SHEETS_WEBHOOK_URL =
  "https://script.google.com/macros/s/AKfycbwxebzH5xBqV-a0k-xBKenapxNEgHLoAT0xCIAzUuHqUvhgOuNyhpiLVEdJ5D0JjDgU/exec";

const STORAGE_KEY = "airwatch_uji_sessions_v1";
const RESUME_KEY = "airwatch_uji_resume_v1";

function saveResume(state) {
  try {
    localStorage.setItem(RESUME_KEY, JSON.stringify(state));
  } catch {
    // ignore storage errors
  }
}

function loadResume() {
  try {
    const raw = localStorage.getItem(RESUME_KEY);
    const parsed = raw ? JSON.parse(raw) : null;
    return parsed && typeof parsed === "object" ? parsed : null;
  } catch {
    return null;
  }
}

function clearResume() {
  try {
    localStorage.removeItem(RESUME_KEY);
  } catch {
    // ignore storage errors
  }
}

function isAdminRoute() {
  const raw = window.location.hash.replace(/^#/, "");
  const query = raw.includes("?") ? raw.slice(raw.indexOf("?") + 1) : "";
  return new URLSearchParams(query).get("admin") === "1";
}

function generateRespondentId() {
  const now = new Date();
  const stamp = [
    now.getFullYear(),
    String(now.getMonth() + 1).padStart(2, "0"),
    String(now.getDate()).padStart(2, "0"),
    String(now.getHours()).padStart(2, "0"),
    String(now.getMinutes()).padStart(2, "0"),
    String(now.getSeconds()).padStart(2, "0"),
  ].join("");
  const rand = Math.random().toString(36).slice(2, 6).toUpperCase();
  return `AW-${stamp}-${rand}`;
}

function loadSavedSessions() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function saveSessionLocally(record) {
  try {
    const sessions = loadSavedSessions();
    sessions.push(record);
    localStorage.setItem(STORAGE_KEY, JSON.stringify(sessions));
    return sessions;
  } catch {
    return [record];
  }
}

function triggerCsvDownload(records, filename) {
  const csv = recordsToCsv(records);
  const blob = new Blob([csv], { type: "text/csv;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

async function submitToGoogleSheets(record) {
  if (!GOOGLE_SHEETS_WEBHOOK_URL) {
    return { status: "unconfigured" };
  }
  const body = JSON.stringify(record);
  try {
    const response = await fetch(GOOGLE_SHEETS_WEBHOOK_URL, {
      method: "POST",
      headers: { "Content-Type": "text/plain;charset=utf-8" },
      body,
    });
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    const text = await response.text();
    if (text) {
      let json = null;
      try {
        json = JSON.parse(text);
      } catch {
        json = null;
      }
      if (json && json.ok === false) {
        return { status: "failed", message: json.error || "Apps Script error" };
      }
    }
    return { status: "sent" };
  } catch {
    try {
      await fetch(GOOGLE_SHEETS_WEBHOOK_URL, {
        method: "POST",
        mode: "no-cors",
        headers: { "Content-Type": "text/plain;charset=utf-8" },
        body,
      });
      return { status: "sent_opaque" };
    } catch (error) {
      return { status: "failed", message: error.message };
    }
  }
}

async function fetchCloudSessions(pin) {
  if (!GOOGLE_SHEETS_WEBHOOK_URL) {
    return { status: "unconfigured", rows: [] };
  }
  const url = `${GOOGLE_SHEETS_WEBHOOK_URL}?action=list&pin=${encodeURIComponent(
    pin
  )}&_t=${Date.now()}`;
  try {
    const response = await fetch(url, { method: "GET" });
    if (!response.ok) {
      return {
        status: "error",
        message: `HTTP ${response.status}`,
        rows: [],
      };
    }
    const json = await response.json();
    if (json && json.ok === false) {
      return {
        status: "invalid_pin",
        message: json.error || "PIN tidak sesuai.",
        rows: [],
      };
    }
    if (json && Array.isArray(json.rows)) {
      return { status: "ok", rows: json.rows };
    }
    return {
      status: "needs_upgrade",
      message:
        "Apps Script masih versi lama (belum mendukung pembacaan data). Perbarui kode di Apps Script lalu Deploy -> Manage deployments -> Edit -> New version.",
      rows: [],
    };
  } catch (error) {
    return {
      status: "error",
      message: error.message || "Gagal menghubungi Google Sheets.",
      rows: [],
    };
  }
}

function renderTaskAnswerControl(task, draft) {
  const answers = draft && typeof draft === "object" ? draft : {};
  return `
    <div class="uji-answer-compound">
      ${task.fields
        .map((field) => {
          const value = answers[field.key] ?? "";
          if (field.type === "choice") {
            return `
              <label class="uji-inline-field">
                <span>${esc(field.label)}</span>
                <select class="uji-select" data-uji-field="${esc(field.key)}">
                  <option value="">Pilih…</option>
                  ${field.options
                    .map(
                      (option) =>
                        `<option value="${esc(option)}" ${
                          value === option ? "selected" : ""
                        }>${esc(option)}</option>`
                    )
                    .join("")}
                </select>
              </label>
            `;
          }
          const unitLabel = field.unit ? ` (${esc(field.unit)})` : "";
          return `
            <label class="uji-inline-field">
              <span>${esc(field.label)}${unitLabel}</span>
              <input
                type="text"
                inputmode="decimal"
                data-uji-field="${esc(field.key)}"
                placeholder="isi angka"
                value="${esc(value)}"
              />
            </label>
          `;
        })
        .join("")}
    </div>
  `;
}

function isAnswerReady(task, draft) {
  if (!draft || typeof draft !== "object") return false;
  return task.fields.every(
    (field) => String(draft[field.key] ?? "").trim() !== ""
  );
}

export function render(root) {
  const adminRoute = isAdminRoute();
  const resume = adminRoute ? null : loadResume();

  let stage = adminRoute
    ? "admin"
    : ["intro", "tasks", "sus"].includes(resume?.stage)
      ? resume.stage
      : "intro"; // intro | tasks | sus | done | admin
  let adminUnlocked = false;
  let adminPinInput = "";
  let adminLoading = false;
  let adminSyncing = false;
  let cloudRows = [];
  let cloudState = { status: "idle", message: "" };
  let confirmClearLocal = false;
  let respondent =
    resume?.respondent && typeof resume.respondent === "object"
      ? {
          nama: String(resume.respondent.nama ?? ""),
          nim: String(resume.respondent.nim ?? ""),
          consent: Boolean(resume.respondent.consent),
        }
      : { nama: "", nim: "", consent: false };
  let respondentId = resume?.respondentId || generateRespondentId();
  let persona =
    resume?.persona && PERSONA_OPTIONS.includes(resume.persona)
      ? resume.persona
      : ["tasks", "sus"].includes(stage)
        ? "Internal"
        : "";
  let activeTasks = tasksForPersona(persona);

  let taskIndex = Number.isInteger(resume?.taskIndex)
    ? Math.min(
        Math.max(resume.taskIndex, 0),
        Math.max(activeTasks.length - 1, 0)
      )
    : 0;
  let taskPhase = "ready"; // ready | active
  let dockCollapsed = false;
  let draftAnswer = null;
  let confirmGiveUp = false;

  let taskStartMs = 0;
  let taskTimerInterval = null;
  let activeTracker = null;
  const taskLogs =
    resume?.taskLogs && typeof resume.taskLogs === "object"
      ? resume.taskLogs
      : {};

  let dashboardController = null;
  let stageClickHandler = null;
  let dockEl = null;

  let susAnswers = Array.isArray(resume?.susAnswers)
    ? Array.from({ length: 10 }, (_, i) =>
        Number.isInteger(resume.susAnswers[i]) ? resume.susAnswers[i] : null
      )
    : Array(10).fill(null);
  let feedbackText = String(resume?.feedbackText ?? "");
  let finalRecord = null;
  let savedSessions = loadSavedSessions();
  let uploadResult = null;

  function persistResume() {
    if (stage === "admin") return;
    saveResume({
      stage,
      persona,
      taskIndex,
      respondent,
      respondentId,
      taskLogs,
      susAnswers,
      feedbackText,
    });
  }

  function removeDock() {
    if (dockEl) {
      dockEl.remove();
      dockEl = null;
    }
    document.body.classList.remove("has-uji-dock");
  }

  function destroyDashboard() {
    if (stageClickHandler) {
      document.removeEventListener("click", stageClickHandler, true);
      stageClickHandler = null;
    }
    if (dashboardController) {
      dashboardController.destroy();
      dashboardController = null;
    }
  }

  function stopTaskTimer() {
    if (taskTimerInterval) {
      clearInterval(taskTimerInterval);
      taskTimerInterval = null;
    }
  }

  function ensureTaskTimer() {
    stopTaskTimer();
    const timerEl = dockEl ? dockEl.querySelector("#uji-task-timer") : null;
    if (!timerEl) return;
    const update = () => {
      const ms = Math.max(0, performance.now() - taskStartMs);
      const totalSec = Math.floor(ms / 1000);
      const mm = String(Math.floor(totalSec / 60)).padStart(2, "0");
      const ss = String(totalSec % 60).padStart(2, "0");
      timerEl.textContent = `${mm}:${ss}`;
    };
    update();
    taskTimerInterval = setInterval(update, 250);
  }

  function resetAll() {
    removeDock();
    destroyDashboard();
    stopTaskTimer();
    clearResume();
    stage = "intro";
    respondent = { nama: "", nim: "", consent: false };
    respondentId = generateRespondentId();
    persona = "";
    activeTasks = tasksForPersona(persona);
    taskIndex = 0;
    taskPhase = "ready";
    dockCollapsed = false;
    draftAnswer = null;
    confirmGiveUp = false;
    taskStartMs = 0;
    activeTracker = null;
    for (const key of Object.keys(taskLogs)) delete taskLogs[key];
    susAnswers = Array(10).fill(null);
    feedbackText = "";
    finalRecord = null;
    uploadResult = null;
    renderCurrentStage();
  }

  function startTaskSession() {
    const task = activeTasks[taskIndex];
    if (dashboardController) {
      if (
        task.ensureStartPeriod !== undefined &&
        dashboardController.getPeriod() !== task.ensureStartPeriod
      ) {
        dashboardController.setPeriod(task.ensureStartPeriod);
      }
      if (
        task.ensureStartStation !== undefined &&
        dashboardController.getStation() !== task.ensureStartStation
      ) {
        dashboardController.setStation(task.ensureStartStation);
      }
    }

    taskPhase = "active";
    dockCollapsed = window.innerWidth <= 760;
    confirmGiveUp = false;
    draftAnswer = {};

    activeTracker = {
      clicks: 0,
      errors: 0,
      usedRequiredFilter: false,
      filterHistory: [],
      tooltipUsed: 0,
    };
    taskStartMs = performance.now();

    const stageWrap = root.querySelector("#uji-dashboard-wrap");
    if (stageWrap) {
      stageWrap.classList.remove("is-locked");
      stageWrap.removeAttribute("aria-hidden");
    }
    const lockNote = root.querySelector("#uji-lock-banner");
    if (lockNote) lockNote.hidden = true;

    renderDock();
  }

  function finishCurrentTask({ gaveUp = false }) {
    const task = activeTasks[taskIndex];
    const elapsedSec = Math.max(0, (performance.now() - taskStartMs) / 1000);
    stopTaskTimer();
    const currentPeriod = dashboardController
      ? dashboardController.getPeriod()
      : "all";
    const currentStation = dashboardController
      ? dashboardController.getStation()
      : "all";

    const tracker = activeTracker || {
      clicks: 0,
      errors: 0,
      usedRequiredFilter: false,
      filterHistory: [],
      tooltipUsed: 0,
    };

    let correct = false;
    let filterOk = false;
    let answerText = "MENYERAH";
    let errors = tracker.errors;

    if (gaveUp) {
      errors += 1;
    } else {
      const evaluation = task.evaluate({
        answers: draftAnswer,
        usedRequiredFilter: tracker.usedRequiredFilter,
        currentPeriod,
        currentStation,
      });
      correct = evaluation.correct;
      filterOk = evaluation.filterOk;
      answerText = evaluation.answerText;
      if (!filterOk) errors += 1;
      if (!correct) errors += 1;
    }

    taskLogs[task.id] = {
      answerText,
      correct,
      gaveUp,
      timeSec: elapsedSec,
      clicks: tracker.clicks,
      errors,
      filterOk,
      filterHistory: tracker.filterHistory,
      tooltipUsed: tracker.tooltipUsed,
    };

    activeTracker = null;
    confirmGiveUp = false;

    if (taskIndex + 1 < activeTasks.length) {
      taskIndex += 1;
      taskPhase = "ready";
      dockCollapsed = false;
      draftAnswer = null;

      const nextTask = activeTasks[taskIndex];
      if (dashboardController) {
        if (
          nextTask.ensureStartPeriod !== undefined &&
          dashboardController.getPeriod() !== nextTask.ensureStartPeriod
        ) {
          dashboardController.setPeriod(nextTask.ensureStartPeriod);
        }
        if (
          nextTask.ensureStartStation !== undefined &&
          dashboardController.getStation() !== nextTask.ensureStartStation
        ) {
          dashboardController.setStation(nextTask.ensureStartStation);
        }
      }

      const stageWrap = root.querySelector("#uji-dashboard-wrap");
      if (stageWrap) {
        stageWrap.classList.add("is-locked");
        stageWrap.setAttribute("aria-hidden", "true");
      }
      const lockNote = root.querySelector("#uji-lock-banner");
      if (lockNote) {
        lockNote.innerHTML = `<strong>Panel dashboard siap di bawah.</strong> Baca instruksi <em>Task ${nextTask.number}</em> pada panel bawah, lalu tekan <strong>Mulai Task ${nextTask.number}</strong> untuk mulai berinteraksi.`;
        lockNote.hidden = false;
      }

      window.scrollTo({ top: 0, behavior: "smooth" });
      persistResume();
      renderDock();
    } else {
      stage = "sus";
      removeDock();
      destroyDashboard();
      window.scrollTo({ top: 0, behavior: "smooth" });
      persistResume();
      renderCurrentStage();
    }
  }

  function renderDock() {
    if (!dockEl) {
      dockEl = document.createElement("aside");
      dockEl.className = "uji-dock";
      dockEl.setAttribute("role", "region");
      dockEl.setAttribute("aria-label", "Panel tugas pengujian");
      document.body.appendChild(dockEl);
      document.body.classList.add("has-uji-dock");
    }

    const task = activeTasks[taskIndex];
    const progressDots = activeTasks.map(
      (item, idx) => `
        <span
          class="uji-step-dot ${
            idx < taskIndex
              ? "is-done"
              : idx === taskIndex
              ? "is-current"
              : ""
          }"
          title="Task ${item.number}"
        ></span>
      `
    ).join("");

    if (taskPhase === "ready") {
      dockEl.classList.remove("is-collapsed");
      dockEl.classList.add("is-ready");
      dockEl.innerHTML = `
        <div class="uji-dock-inner wrap">
          <div class="uji-dock-top">
            <div class="uji-dock-meta">
              <span class="uji-badge">Task ${task.number} dari ${activeTasks.length}</span>
              <span class="uji-task-name">${esc(task.shortTitle)}</span>
              <div class="uji-step-dots" aria-hidden="true">${progressDots}</div>
            </div>
            <span class="uji-status-chip">Baca instruksi terlebih dahulu</span>
          </div>
          <p class="uji-instruction">${esc(task.instruction)}</p>
          <div class="uji-dock-actions">
            <button type="button" class="uji-btn uji-btn-primary" data-uji-start-task>
              Mulai Task ${task.number} →
            </button>
          </div>
        </div>
      `;

      dockEl
        .querySelector("[data-uji-start-task]")
        .addEventListener("click", () => startTaskSession());
      return;
    }

    dockEl.classList.remove("is-ready");
    dockEl.classList.toggle("is-collapsed", dockCollapsed);

    const readyToSubmit = isAnswerReady(task, draftAnswer);

    dockEl.innerHTML = `
      <div class="uji-dock-inner wrap">
        <div class="uji-dock-top">
          <div class="uji-dock-meta">
            <span class="uji-badge">Task ${task.number} dari ${activeTasks.length}</span>
            <span class="uji-task-name">${esc(task.shortTitle)}</span>
            <div class="uji-step-dots" aria-hidden="true">${progressDots}</div>
          </div>
          <div class="uji-dock-top-right">
            <span class="uji-timer" id="uji-task-timer" title="Waktu pengerjaan (time on completion)">00:00</span>
            <span class="uji-status-chip is-live">Sedang mengerjakan</span>
            <button type="button" class="uji-btn ${dockCollapsed ? "uji-btn-primary" : "uji-btn-ghost"}" data-uji-toggle-dock aria-expanded="${String(!dockCollapsed)}">
              ${dockCollapsed ? "Isi Jawaban ▲" : "Lipat panel ▼"}
            </button>
          </div>
        </div>

        ${
          dockCollapsed
            ? `<p class="uji-collapsed-hint">${esc(task.instruction)}</p>`
            : `
              <p class="uji-instruction">${esc(task.instruction)}</p>
              <div class="uji-answer-area">
                ${renderTaskAnswerControl(task, draftAnswer)}
              </div>
              <div class="uji-dock-actions">
                <button
                  type="button"
                  class="uji-btn uji-btn-primary"
                  data-uji-submit-task
                  ${readyToSubmit ? "" : "disabled"}
                >
                  ${
                    taskIndex + 1 < activeTasks.length
                      ? `Kirim & Lanjut ke Task ${activeTasks[taskIndex + 1].number} →`
                      : "Kirim & Lanjut ke Kuesioner SUS →"
                  }
                </button>
                ${
                  confirmGiveUp
                    ? `
                      <div class="uji-giveup-confirm" role="alert">
                        <span>Yakin tidak menemukan jawabannya?</span>
                        <button type="button" class="uji-btn uji-btn-danger" data-uji-giveup-yes>Ya, lewati task ini</button>
                        <button type="button" class="uji-btn uji-btn-ghost" data-uji-giveup-no>Batal</button>
                      </div>
                    `
                    : `<button type="button" class="uji-btn uji-btn-danger" data-uji-giveup>Menyerah / Tidak ketemu</button>`
                }
              </div>
            `
        }
      </div>
    `;

    ensureTaskTimer();

    dockEl
      .querySelector("[data-uji-toggle-dock]")
      .addEventListener("click", () => {
        dockCollapsed = !dockCollapsed;
        renderDock();
      });

    if (dockCollapsed) return;

    const submitBtn = dockEl.querySelector("[data-uji-submit-task]");
    const syncSubmitState = () => {
      if (submitBtn) submitBtn.disabled = !isAnswerReady(task, draftAnswer);
    };

    dockEl.querySelectorAll("[data-uji-field]").forEach((fieldEl) => {
      const key = fieldEl.getAttribute("data-uji-field");
      const updateField = () => {
        if (!draftAnswer || typeof draftAnswer !== "object") draftAnswer = {};
        draftAnswer[key] = fieldEl.value;
        syncSubmitState();
      };
      fieldEl.addEventListener("input", updateField);
      fieldEl.addEventListener("change", updateField);
    });

    if (submitBtn) {
      submitBtn.addEventListener("click", () => {
        if (!isAnswerReady(task, draftAnswer)) return;
        finishCurrentTask({ gaveUp: false });
      });
    }

    const giveUpBtn = dockEl.querySelector("[data-uji-giveup]");
    if (giveUpBtn) {
      giveUpBtn.addEventListener("click", () => {
        confirmGiveUp = true;
        renderDock();
      });
    }

    const giveUpYes = dockEl.querySelector("[data-uji-giveup-yes]");
    if (giveUpYes) {
      giveUpYes.addEventListener("click", () => finishCurrentTask({ gaveUp: true }));
    }

    const giveUpNo = dockEl.querySelector("[data-uji-giveup-no]");
    if (giveUpNo) {
      giveUpNo.addEventListener("click", () => {
        confirmGiveUp = false;
        renderDock();
      });
    }
  }

  function renderIntroStage() {
    removeDock();
    destroyDashboard();
    root.innerHTML = `
      <section class="uji-shell">
        <div class="panel uji-card">
          <span class="uji-kicker">Pengujian Kinerja Dashboard · ISO 9241-11</span>
          <h1 class="uji-title">Uji Usability Dashboard AirWatch Jakarta</h1>
          <p class="uji-lead">
            Terima kasih atas kesediaan Anda untuk mencoba dan mengevaluasi dashboard
            <strong>AirWatch Jakarta — Pemantauan ISPU DKI Jakarta</strong>.
            Jumlah task menyesuaikan peran Anda: <strong>Publik mengerjakan 3 task (1, 4, 7)</strong>,
            sedangkan <strong>Internal mengerjakan seluruh 7 task</strong>. Setelah task selesai,
            Anda melanjutkan dengan <strong>10 butir kuesioner</strong> dengan durasi sekitar 4–5 menit.
          </p>

          <div class="uji-callout">
            <strong>Fokus penilaian kami terletak pada kemudahan penggunaan sistem.</strong>
            Lakukan setiap instruksi dengan santai. Apabila informasi dirasa sulit ditemukan, silakan klik tombol menyerah.
          </div>

          <div class="uji-guide">
            <h2>Panduan singkat interaksi dashboard</h2>
            <ul>
              <li>Anda dapat mengakses halaman ini lewat <strong>ponsel maupun laptop/komputer</strong>, meski layar laptop/komputer jauh lebih ideal agar detail visualisasi data dapat diamati secara optimal.</li>
              <li>Sesuaikan filter <strong>Periode</strong> dan <strong>Stasiun</strong> di area atas untuk memperbarui tampilan seluruh metrik serta grafik secara bersamaan.</li>
              <li>Gerakkan kursor (di komputer) atau sentuh langsung (di ponsel) pada titik, batang, maupun potongan grafik guna memunculkan angka detail melalui tooltip.</li>
              <li>Proses pengerjaan berlangsung sepenuhnya di halaman ini tanpa perlu membuka tab baru. Manfaatkan opsi <strong>Lipat panel</strong> / <strong>Isi Jawaban</strong> di bagian bawah layar kapan pun Anda membutuhkan ruang pandang grafik yang lebih luas.</li>
            </ul>
          </div>

          <form class="uji-form" id="uji-intro-form" novalidate>
            <div class="uji-form-grid">
              <label class="uji-field" for="uji-persona">
                <span>Peran Responden <em>*</em></span>
                <select id="uji-persona" name="persona" class="uji-select" required>
                  <option value="">Pilih persona…</option>
                  ${PERSONA_OPTIONS.map(
                    (key) =>
                      `<option value="${esc(key)}" ${
                        persona === key ? "selected" : ""
                      }>${esc(key)} — ${esc(PERSONAS[key].hint)}</option>`
                  ).join("")}
                </select>
              </label>
              <label class="uji-field" for="uji-nama">
                <span>Nama <em>*</em></span>
                <input id="uji-nama" name="nama" type="text" required placeholder="Contoh: Gojo Satoru" value="${esc(respondent.nama)}" />
              </label>
              <label class="uji-field" for="uji-nim">
                <span>NIM <em>*</em></span>
                <input id="uji-nim" name="nim" type="text" required placeholder="Contoh: 24060124130067" value="${esc(respondent.nim)}" />
              </label>
            </div>

            <div class="uji-consent-block">
              <span class="uji-consent-title">Lembar Persetujuan Sukarela <em>*</em></span>
              <label class="uji-consent-box" id="uji-consent-box" for="uji-consent">
                <input
                  id="uji-consent"
                  name="consent"
                  type="checkbox"
                  required
                  ${respondent.consent ? "checked" : ""}
                />
                <span>${esc(CONSENT_TEXT)}</span>
              </label>
            </div>

            <p class="uji-form-error" id="uji-intro-error" role="alert" hidden></p>
            <div class="uji-form-actions">
              <button type="submit" class="uji-btn uji-btn-primary">
                Mulai Pengujian →
              </button>
            </div>
          </form>
        </div>
      </section>
    `;

    const form = root.querySelector("#uji-intro-form");
    const errEl = root.querySelector("#uji-intro-error");
    const consentInput = form.elements.consent;
    const consentBox = root.querySelector("#uji-consent-box");

    consentInput.addEventListener("change", () => {
      if (consentInput.checked) {
        consentBox?.classList.remove("is-missing");
      }
    });

    form.addEventListener("submit", (event) => {
      event.preventDefault();
      const selectedPersona = form.elements.persona.value;
      const nama = form.elements.nama.value.trim();
      const nim = form.elements.nim.value.trim();
      const consent = Boolean(consentInput.checked);
      if (!PERSONAS[selectedPersona]) {
        errEl.textContent =
          "Mohon pilih peran responden (Publik atau Internal) terlebih dahulu.";
        errEl.hidden = false;
        form.elements.persona.focus();
        return;
      }
      if (!nama || !nim) {
        errEl.textContent = "Mohon isi Nama dan NIM terlebih dahulu.";
        errEl.hidden = false;
        return;
      }
      if (!consent) {
        consentBox?.classList.add("is-missing");
        errEl.textContent =
          "Mohon centang Lembar Persetujuan Sukarela terlebih dahulu untuk melanjutkan pengujian.";
        errEl.hidden = false;
        consentInput.focus();
        return;
      }
      consentBox?.classList.remove("is-missing");
      persona = selectedPersona;
      activeTasks = tasksForPersona(persona);
      respondent = { nama, nim, consent: true };
      stage = "tasks";
      taskIndex = 0;
      taskPhase = "ready";
      persistResume();
      renderCurrentStage();
    });
  }

  function renderTasksStage() {
    destroyDashboard();
    root.innerHTML = `
      <div class="uji-lock-banner" id="uji-lock-banner">
        <strong>Panel dashboard siap di bawah.</strong> Baca instruksi <em>Task ${activeTasks[taskIndex].number}</em> pada panel bawah, lalu tekan <strong>Mulai Task ${activeTasks[taskIndex].number}</strong> untuk mulai berinteraksi.
      </div>
      <div id="uji-dashboard-wrap" class="uji-dashboard-wrap is-locked" aria-hidden="true"></div>
    `;

    const dashWrap = root.querySelector("#uji-dashboard-wrap");

    dashboardController = window.renderAirwatch(dashWrap, {
      onFilterChange({ period, station }) {
        if (taskPhase !== "active" || !activeTracker) return;
        const task = activeTasks[taskIndex];
        activeTracker.filterHistory.push(`${period}|${station}`);
        if (period === task.requiredPeriod && station === task.requiredStation) {
          activeTracker.usedRequiredFilter = true;
        } else if (isFilterError(task, period, station)) {
          activeTracker.errors += 1;
        }
      },
      onTooltip() {
        if (taskPhase !== "active" || !activeTracker) return;
        activeTracker.tooltipUsed += 1;
      },
    });

    stageClickHandler = (event) => {
      if (taskPhase !== "active" || !activeTracker) return;
      if (!dashWrap.contains(event.target)) return;
      activeTracker.clicks += 1;
    };
    document.addEventListener("click", stageClickHandler, true);

    renderDock();
  }

  function renderSusStage() {
    removeDock();
    destroyDashboard();
    root.innerHTML = `
      <section class="uji-shell">
        <div class="panel uji-card">
          <span class="uji-kicker">Tahap Akhir · System Usability Scale (SUS)</span>
          <h1 class="uji-title">Kuesioner Pengalaman Penggunaan</h1>
          <p class="uji-lead">
            Seluruh ${activeTasks.length} tugas telah selesai. Mohon berikan penilaian singkat Anda terhadap dashboard AirWatch Jakarta
            dari skala <strong>1 (Sangat Tidak Setuju)</strong> hingga <strong>5 (Sangat Setuju)</strong>.
          </p>

          <div class="uji-sus-scale-note" aria-hidden="true">
            <span><strong>1</strong> = Sangat Tidak Setuju</span>
            <span><strong>3</strong> = Netral</span>
            <span><strong>5</strong> = Sangat Setuju</span>
          </div>

          <form class="uji-sus-form" id="uji-sus-form" novalidate>
            <div class="uji-sus-list">
              ${SUS_ITEMS.map(
                (statement, idx) => `
                  <div class="uji-sus-item" data-sus-row="${idx}" role="group" aria-labelledby="sus-q-${idx + 1}">
                    <p class="uji-sus-question" id="sus-q-${idx + 1}">
                      <span class="uji-sus-num">${idx + 1}.</span>
                      <span class="uji-sus-text">${esc(statement)}</span>
                    </p>
                    <div class="uji-likert" role="radiogroup" aria-labelledby="sus-q-${idx + 1}">
                      ${[1, 2, 3, 4, 5]
                        .map(
                          (score) => `
                            <label class="uji-likert-option ${
                              susAnswers[idx] === score ? "is-selected" : ""
                            }">
                              <input
                                type="radio"
                                name="sus_q${idx + 1}"
                                value="${score}"
                                ${susAnswers[idx] === score ? "checked" : ""}
                              />
                              <span class="uji-likert-num">${score}</span>
                              ${
                                score === 1
                                  ? '<span class="uji-likert-cap">Sangat tidak setuju</span>'
                                  : score === 5
                                  ? '<span class="uji-likert-cap">Sangat setuju</span>'
                                  : '<span class="uji-likert-cap">&nbsp;</span>'
                              }
                            </label>
                          `
                        )
                        .join("")}
                    </div>
                  </div>
                `
              ).join("")}
            </div>

            <label class="uji-field uji-feedback-field" for="uji-feedback">
              <span>Bagian, grafik, atau filter mana yang paling membingungkan saat mengerjakan tugas tadi? <span class="muted">(Opsional)</span></span>
              <textarea
                id="uji-feedback"
                name="feedback"
                rows="3"
                placeholder="Contoh: Grafik tren awalnya agak sulit dibaca, tooltip tidak langsung terlihat, dll."
              >${esc(feedbackText)}</textarea>
            </label>

            <p class="uji-form-error" id="uji-sus-error" role="alert" hidden></p>

            <div class="uji-form-actions">
              <button type="submit" class="uji-btn uji-btn-primary" id="uji-sus-submit">
                Selesaikan &amp; Kirim Hasil →
              </button>
            </div>
          </form>
        </div>
      </section>
    `;

    const form = root.querySelector("#uji-sus-form");
    const errEl = root.querySelector("#uji-sus-error");

    form.querySelectorAll('input[type="radio"]').forEach((radio) => {
      radio.addEventListener("change", () => {
        const row = radio.closest("[data-sus-row]");
        const idx = Number(row.dataset.susRow);
        susAnswers[idx] = Number(radio.value);
        row.classList.remove("is-missing");
        row
          .querySelectorAll(".uji-likert-option")
          .forEach((opt) =>
            opt.classList.toggle(
              "is-selected",
              opt.querySelector("input").checked
            )
          );
        persistResume();
      });
    });

    const feedbackField = form.elements.feedback;
    feedbackField?.addEventListener("input", () => {
      feedbackText = feedbackField.value.trim();
      persistResume();
    });

    form.addEventListener("submit", async (event) => {
      event.preventDefault();
      feedbackText = form.elements.feedback.value.trim();

      const missingIndices = [];
      susAnswers.forEach((val, idx) => {
        const row = form.querySelector(`[data-sus-row="${idx}"]`);
        if (val === null) {
          missingIndices.push(idx + 1);
          row?.classList.add("is-missing");
        } else {
          row?.classList.remove("is-missing");
        }
      });

      if (missingIndices.length > 0) {
        errEl.textContent = `Mohon lengkapi pernyataan nomor: ${missingIndices.join(", ")}.`;
        errEl.hidden = false;
        const firstMissing = form.querySelector(
          `[data-sus-row="${missingIndices[0] - 1}"]`
        );
        firstMissing?.scrollIntoView({ behavior: "smooth", block: "center" });
        return;
      }

      const submitBtn = form.querySelector("#uji-sus-submit");
      submitBtn.disabled = true;
      submitBtn.textContent = "Menyimpan hasil…";

      const coarsePointer =
        typeof window.matchMedia === "function" &&
        window.matchMedia("(pointer: coarse)").matches;
      finalRecord = buildSessionRecord({
        timestamp: new Date().toISOString(),
        respondentId,
        persona,
        respondent,
        taskLogs,
        susAnswers,
        feedback: feedbackText,
        deviceType: detectDeviceType({
          width: window.innerWidth,
          coarsePointer,
        }),
        viewport: `${window.innerWidth}x${window.innerHeight}`,
      });

      savedSessions = saveSessionLocally(finalRecord);
      uploadResult = await submitToGoogleSheets(finalRecord);

      stage = "done";
      clearResume();
      window.scrollTo({ top: 0, behavior: "smooth" });
      renderCurrentStage();
    });
  }

  function renderDoneStage() {
    removeDock();
    destroyDashboard();

    const retryHtml =
      uploadResult?.status === "failed"
        ? `
          <div class="uji-status-box is-warn" role="alert">
            Koneksi sempat terganggu saat mengirim jawaban. Tekan tombol di bawah untuk mencoba mengirim ulang.
          </div>
          <div class="uji-form-actions">
            <button type="button" class="uji-btn uji-btn-primary" data-uji-retry>Kirim Ulang</button>
          </div>
        `
        : "";

    root.innerHTML = `
      <section class="uji-shell">
        <div class="panel uji-card uji-done-card">
          <span class="uji-kicker">Pengujian Selesai</span>
          <h1 class="uji-title">Terima Kasih, ${esc(finalRecord.nama)}!</h1>
          <p class="uji-lead">
            Seluruh jawaban dan masukan Anda telah berhasil dicatat. Terima kasih telah berpartisipasi
            dalam pengujian dashboard <strong>AirWatch Jakarta</strong>. Anda sudah dapat menutup halaman ini.
          </p>
          ${retryHtml}
        </div>
      </section>
    `;

    root.querySelector("[data-uji-retry]")?.addEventListener("click", async (event) => {
      const btn = event.currentTarget;
      btn.disabled = true;
      btn.textContent = "Mengirim ulang…";
      uploadResult = await submitToGoogleSheets(finalRecord);
      renderDoneStage();
    });
  }

  async function refreshAdminCloud(pinToUse) {
    adminLoading = true;
    renderAdminStage();
    const result = await fetchCloudSessions(pinToUse);
    adminLoading = false;
    if (result.status === "ok") {
      cloudRows = result.rows;
      cloudState = { status: "ok", message: "" };
    } else if (result.status === "invalid_pin") {
      adminUnlocked = false;
      adminPinInput = "";
      cloudState = { status: "invalid_pin", message: result.message };
    } else {
      cloudState = { status: result.status, message: result.message || "" };
    }
    renderAdminStage();
  }

  function renderAdminStage() {
    removeDock();
    destroyDashboard();
    savedSessions = loadSavedSessions();

    if (!adminUnlocked) {
      const showCloudErr =
        cloudState.status === "invalid_pin" ||
        cloudState.status === "needs_upgrade" ||
        cloudState.status === "error" ||
        cloudState.status === "unconfigured";

      root.innerHTML = `
        <section class="uji-shell">
          <div class="panel uji-card">
            <span class="uji-kicker">Khusus Peneliti · Rekap Hasil</span>
            <h1 class="uji-title">Masuk Panel Hasil Pengujian</h1>
            <p class="uji-lead">
              Halaman ini khusus peneliti untuk melihat ringkasan metrik ISO 9241-11, skor SUS,
              rincian tiap task, serta mengunduh seluruh hasil responden. Verifikasi PIN dilakukan
              langsung oleh server Google Apps Script.
            </p>
            <form class="uji-form" id="uji-admin-form" novalidate>
              <label class="uji-field" for="uji-admin-pin">
                <span>PIN Peneliti</span>
                <input id="uji-admin-pin" name="pin" type="password" required placeholder="Masukkan PIN peneliti" autocomplete="current-password" />
              </label>
              <p class="uji-form-error" id="uji-admin-error" role="alert" ${
                showCloudErr ? "" : "hidden"
              }>${esc(cloudState.message || "")}</p>
              <div class="uji-form-actions">
                <button type="submit" class="uji-btn uji-btn-primary" id="uji-admin-login-btn">Buka Rekap →</button>
              </div>
            </form>
          </div>
        </section>
      `;

      const form = root.querySelector("#uji-admin-form");
      const errEl = root.querySelector("#uji-admin-error");
      const loginBtn = root.querySelector("#uji-admin-login-btn");
      form.addEventListener("submit", async (event) => {
        event.preventDefault();
        const entered = form.elements.pin.value.trim();
        if (!entered) {
          errEl.textContent = "Masukkan PIN terlebih dahulu.";
          errEl.hidden = false;
          return;
        }
        errEl.hidden = true;
        loginBtn.disabled = true;
        loginBtn.textContent = "Memverifikasi PIN ke server…";

        const result = await fetchCloudSessions(entered);
        if (result.status === "ok") {
          adminPinInput = entered;
          adminUnlocked = true;
          cloudRows = result.rows;
          cloudState = { status: "ok", message: "" };
          renderAdminStage();
          return;
        }

        loginBtn.disabled = false;
        loginBtn.textContent = "Buka Rekap →";
        if (result.status === "invalid_pin") {
          errEl.textContent = result.message || "PIN tidak sesuai.";
        } else if (result.status === "needs_upgrade") {
          errEl.textContent =
            "Apps Script belum diperbarui atau ADMIN_PIN belum diatur di Script Properties Apps Script.";
        } else if (result.status === "unconfigured") {
          errEl.textContent = "URL Google Apps Script belum terpasang.";
        } else {
          errEl.textContent = `Gagal memverifikasi PIN ke server (${
            result.message || "masalah koneksi"
          }). Coba lagi.`;
        }
        errEl.hidden = false;
      });
      return;
    }

    const { merged, unsyncedLocal } = mergeSessions(cloudRows, savedSessions);
    const summary = summarizeSessions(merged);
    const n = summary.count;

    let cloudBanner = "";
    if (adminLoading) {
      cloudBanner = `<div class="uji-status-box" role="status">Memuat data terbaru dari Google Sheets…</div>`;
    } else if (cloudState.status === "ok") {
      cloudBanner = `<div class="uji-status-box is-success" role="status"><strong>Tersinkron dengan Google Sheets</strong> (${cloudRows.length} data dari Google Sheets${
        unsyncedLocal.length
          ? `, +${unsyncedLocal.length} data lokal belum terkirim`
          : ""
      }).</div>`;
    } else if (cloudState.status === "needs_upgrade") {
      cloudBanner = `<div class="uji-status-box is-warn" role="alert"><strong>Apps Script perlu diperbarui untuk baca data otomatis.</strong> ${esc(
        cloudState.message
      )}</div>`;
    } else if (cloudState.status === "error") {
      cloudBanner = `<div class="uji-status-box is-warn" role="alert"><strong>Gagal memuat dari Google Sheets (${esc(
        cloudState.message
      )}).</strong> Menampilkan data lokal perangkat ini terlebih dahulu.</div>`;
    } else if (!GOOGLE_SHEETS_WEBHOOK_URL) {
      cloudBanner = `<div class="uji-status-box is-warn">Webhook Google Sheets belum dipasang. Menampilkan data lokal browser ini saja.</div>`;
    }

    const targetPill = (pass, label) =>
      `<span class="uji-target-pill ${pass ? "is-pass" : "is-fail"}">${esc(
        label
      )}</span>`;

    const deviceText = `${summary.deviceCounts.desktop} laptop · ${summary.deviceCounts.mobile} HP${
      summary.deviceCounts.tablet ? ` · ${summary.deviceCounts.tablet} tablet` : ""
    } · ${summary.personaCounts.Publik} publik · ${summary.personaCounts.Internal} internal`;

    root.innerHTML = `
      <section class="uji-shell uji-admin-shell">
        <div class="panel uji-card">
          <span class="uji-kicker">Panel Peneliti · AirWatch Jakarta</span>
          <h1 class="uji-title">Rekap Hasil Pengujian Kinerja (ISO 9241-11)</h1>
          ${cloudBanner}

          <div class="uji-done-meta uji-admin-kpis">
            <div>
              <span class="muted">Total Responden</span>
              <strong>${n} / 20</strong>
              <span class="uji-kpi-sub">${esc(deviceText)}</span>
            </div>
            <div>
              <span class="muted">Effectiveness (Completion)</span>
              <strong>${summary.avgCompletionPct}%</strong>
              <span class="uji-kpi-sub">${
                n > 0
                  ? targetPill(
                      summary.passCompletion,
                      summary.passCompletion ? "Lulus (≥ 90%)" : "Di bawah 90%"
                    )
                  : "Target ≥ 90%"
              }</span>
            </div>
            <div>
              <span class="muted">Efficiency (Time &amp; Error)</span>
              <strong>${summary.avgTimeSec} dtk</strong>
              <span class="uji-kpi-sub">${
                n > 0
                  ? `${targetPill(
                      summary.passTime,
                      summary.passTime ? "Lulus (≤ 30 dtk)" : "Di atas 30 dtk"
                    )} · ${summary.avgErrorsPerUser} err/org`
                  : "Target ≤ 30 dtk/task"
              }</span>
            </div>
            <div>
              <span class="muted">Satisfaction (SUS)</span>
              <strong>${summary.avgSusScore} ${
                n > 0 ? `(Grade ${esc(summary.avgSusGrade)})` : ""
              }</strong>
              <span class="uji-kpi-sub">${
                n > 0
                  ? targetPill(
                      summary.passSus,
                      summary.passSus ? "Lulus (≥ 75)" : "Di bawah 75"
                    )
                  : "Target ≥ 75 (Grade B)"
              }</span>
            </div>
          </div>

          <div class="uji-form-actions">
            <button type="button" class="uji-btn uji-btn-primary" data-admin-refresh ${
              adminLoading ? "disabled" : ""
            }>
              ${adminLoading ? "Memuat…" : "Muat Ulang dari Google Sheets"}
            </button>
            <button type="button" class="uji-btn uji-btn-secondary" data-admin-download ${
              n === 0 ? "disabled" : ""
            }>
              Unduh Rekap CSV (${n} responden)
            </button>
            ${
              unsyncedLocal.length > 0 && GOOGLE_SHEETS_WEBHOOK_URL
                ? `<button type="button" class="uji-btn uji-btn-secondary" data-admin-sync-local ${
                    adminSyncing ? "disabled" : ""
                  }>
                    ${
                      adminSyncing
                        ? "Mengirim ke Google Sheets…"
                        : `Kirim ${unsyncedLocal.length} Data Lokal ke Google Sheets`
                    }
                  </button>`
                : ""
            }
            <a class="uji-btn uji-btn-ghost" href="uji.html">Buka Form Pengujian</a>
            ${
              savedSessions.length > 0
                ? confirmClearLocal
                  ? `
                    <div class="uji-giveup-confirm" role="alert">
                      <span>Hapus cache lokal (${savedSessions.length}) di browser ini? (Data di Google Sheets tetap aman)</span>
                      <button type="button" class="uji-btn uji-btn-danger" data-admin-clear-yes>Ya, hapus lokal</button>
                      <button type="button" class="uji-btn uji-btn-ghost" data-admin-clear-no>Batal</button>
                    </div>
                  `
                  : `<button type="button" class="uji-btn uji-btn-muted" data-admin-clear>Hapus Cache Lokal</button>`
                : ""
            }
          </div>

          ${
            n === 0
              ? `<p class="empty-state" style="margin-top:18px">Belum ada data pengujian yang tercatat.</p>`
              : `
                <h2 class="uji-admin-section-title">Ringkasan Per Task (Diagnosis Komponen)</h2>
                <div class="table-wrap">
                  <table>
                    <thead>
                      <tr>
                        <th scope="col">Task</th>
                        <th scope="col">Komponen</th>
                        <th scope="col" class="num">Responden</th>
                        <th scope="col" class="num">Completion</th>
                        <th scope="col" class="num">Rata-rata Waktu</th>
                        <th scope="col" class="num">Total Error</th>
                        <th scope="col" class="num">Menyerah</th>
                        <th scope="col" class="num">Pakai Tooltip</th>
                      </tr>
                    </thead>
                    <tbody>
                      ${summary.perTask
                        .map(
                          (item) => `
                            <tr>
                              <td><strong>Task ${item.number}</strong> · ${esc(item.shortTitle)}</td>
                              <td>${esc(item.component)}</td>
                              <td class="num">${item.assignedCount}</td>
                              <td class="num">${item.completionPct}%</td>
                              <td class="num">${item.avgTimeSec} dtk</td>
                              <td class="num">${item.totalErrors}</td>
                              <td class="num">${item.gaveUpCount}</td>
                              <td class="num">${item.tooltipCount}×</td>
                            </tr>
                          `
                        )
                        .join("")}
                    </tbody>
                  </table>
                </div>

                <h2 class="uji-admin-section-title">Daftar Responden (${n})</h2>
                <div class="table-wrap">
                  <table>
                    <thead>
                      <tr>
                        <th scope="col">ID Responden</th>
                        <th scope="col">Nama</th>
                        <th scope="col">NIM</th>
                        <th scope="col">Persona</th>
                        <th scope="col">Perangkat</th>
                        ${TASKS.map(
                          (task) =>
                            `<th scope="col" class="num">T${task.number}</th>`
                        ).join("")}
                        <th scope="col" class="num">Completion</th>
                        <th scope="col" class="num">Avg Time</th>
                        <th scope="col" class="num">Errors</th>
                        <th scope="col" class="num">Tooltip</th>
                        <th scope="col" class="num">SUS</th>
                        <th scope="col">Masukan</th>
                        <th scope="col">Sumber</th>
                      </tr>
                    </thead>
                    <tbody>
                      ${merged
                        .map((item) => {
                          const taskCell = (tid) => {
                            const raw = item[`${tid}_correct`];
                            if (raw === "" || raw === undefined || raw === null) {
                              return `<td class="num nowrap">–</td>`;
                            }
                            const ok = Number(raw) === 1;
                            const gaveUp = Number(item[`${tid}_gave_up`]) === 1;
                            const sec = item[`${tid}_time_sec`] ?? "-";
                            const mark = ok ? "✓" : gaveUp ? "✕ (menyerah)" : "✕";
                            return `<td class="num nowrap">${mark} ${esc(sec)}s</td>`;
                          };
                          return `
                            <tr>
                              <td class="nowrap"><code>${esc(item.respondent_id || "-")}</code></td>
                              <td>${esc(item.nama || "-")}</td>
                              <td class="nowrap">${esc(item.nim || "-")}</td>
                              <td>${esc(item.persona || "-")}</td>
                              <td>${esc(item.device_type || "-")}</td>
                              ${TASKS.map((task) => taskCell(task.id)).join("")}
                              <td class="num">${esc(item.completion_rate_pct ?? 0)}%</td>
                              <td class="num">${esc(item.avg_time_sec ?? 0)} dtk</td>
                              <td class="num">${esc(item.total_errors ?? 0)}</td>
                              <td class="num">${esc(item.total_tooltip_uses ?? 0)}×</td>
                              <td class="num"><strong>${esc(item.sus_score ?? "-")}</strong> (${esc(item.sus_grade || "-")})</td>
                              <td>${esc(item.feedback || "-")}</td>
                              <td><span class="uji-source-tag ${
                                item._source === "sheets" ? "is-cloud" : "is-local"
                              }">${item._source === "sheets" ? "Sheets" : "Lokal"}</span></td>
                            </tr>
                          `;
                        })
                        .join("")}
                    </tbody>
                  </table>
                </div>
              `
          }
        </div>
      </section>
    `;

    root.querySelector("[data-admin-refresh]")?.addEventListener("click", () => {
      refreshAdminCloud(adminPinInput);
    });

    root.querySelector("[data-admin-download]")?.addEventListener("click", () => {
      if (merged.length === 0) return;
      triggerCsvDownload(
        merged,
        `airwatch-uji-rekap-${merged.length}-responden.csv`
      );
    });

    root
      .querySelector("[data-admin-sync-local]")
      ?.addEventListener("click", async () => {
        if (unsyncedLocal.length === 0) return;
        adminSyncing = true;
        renderAdminStage();
        for (const rec of unsyncedLocal) {
          await submitToGoogleSheets(rec);
        }
        adminSyncing = false;
        await refreshAdminCloud(adminPinInput);
      });

    root.querySelector("[data-admin-clear]")?.addEventListener("click", () => {
      confirmClearLocal = true;
      renderAdminStage();
    });

    root.querySelector("[data-admin-clear-no]")?.addEventListener("click", () => {
      confirmClearLocal = false;
      renderAdminStage();
    });

    root.querySelector("[data-admin-clear-yes]")?.addEventListener("click", () => {
      try {
        localStorage.removeItem(STORAGE_KEY);
      } catch {
        // ignore storage errors
      }
      confirmClearLocal = false;
      renderAdminStage();
    });
  }

  function renderCurrentStage() {
    if (stage === "admin") renderAdminStage();
    else if (stage === "intro") renderIntroStage();
    else if (stage === "tasks") renderTasksStage();
    else if (stage === "sus") renderSusStage();
    else renderDoneStage();
  }

  renderCurrentStage();

  return function cleanup() {
    removeDock();
    destroyDashboard();
    stopTaskTimer();
  };
}
