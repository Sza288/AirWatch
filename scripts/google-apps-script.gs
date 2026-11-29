/**
 * AirWatch Jakarta — Kolektor & Pembaca Hasil Usability Testing (ISO 9241-11 + SUS)
 *
 * Cara update deployment + pasang PIN rahasia (±1 menit):
 * 1. Di editor Google Apps Script Anda, ganti seluruh kode dengan file ini lalu Ctrl + S.
 * 2. Klik ikon roda gigi (Project Settings) di sidebar kiri -> gulir ke "Script Properties".
 * 3. Klik "Add script property" dua kali:
 *    - Property: ADMIN_PIN
 *      Value   : <isi PIN rahasia pilihan Anda sendiri, JANGAN pernah commit ke GitHub>
 *    - Property: SPREADSHEET_ID
 *      Value   : <ID Google Spreadsheet hasil uji, dari URL docs.google.com/spreadsheets/d/<ID>/edit>
 *    Lalu klik "Save script properties".
 * 4. Klik Deploy -> Manage deployments -> ikoan pensil (Edit) -> Version: "New version" -> Deploy.
 *    (URL Web App /exec tetap sama!)
 */

var SHEET_NAME = "Hasil_Uji_Kinerja";

function getAdminPin_() {
  var pin = PropertiesService.getScriptProperties().getProperty("ADMIN_PIN");
  return pin ? String(pin).trim() : "";
}

function getSpreadsheetId_() {
  var id = PropertiesService.getScriptProperties().getProperty("SPREADSHEET_ID");
  return id ? String(id).trim() : "";
}

function getSpreadsheet_() {
  var id = getSpreadsheetId_();
  if (!id) {
    throw new Error(
      "SPREADSHEET_ID belum diatur di Project Settings -> Script Properties."
    );
  }
  return SpreadsheetApp.openById(id);
}

var COLUMNS = [
  "timestamp",
  "respondent_id",
  "persona",
  "nama",
  "nim",
  "t1_answer",
  "t1_correct",
  "t1_gave_up",
  "t1_time_sec",
  "t1_clicks",
  "t1_errors",
  "t1_filter_ok",
  "t1_filter_history",
  "t1_tooltip_used",
  "t2_answer",
  "t2_correct",
  "t2_gave_up",
  "t2_time_sec",
  "t2_clicks",
  "t2_errors",
  "t2_filter_ok",
  "t2_filter_history",
  "t2_tooltip_used",
  "t3_answer",
  "t3_correct",
  "t3_gave_up",
  "t3_time_sec",
  "t3_clicks",
  "t3_errors",
  "t3_filter_ok",
  "t3_filter_history",
  "t3_tooltip_used",
  "t4_answer",
  "t4_correct",
  "t4_gave_up",
  "t4_time_sec",
  "t4_clicks",
  "t4_errors",
  "t4_filter_ok",
  "t4_filter_history",
  "t4_tooltip_used",
  "t5_answer",
  "t5_correct",
  "t5_gave_up",
  "t5_time_sec",
  "t5_clicks",
  "t5_errors",
  "t5_filter_ok",
  "t5_filter_history",
  "t5_tooltip_used",
  "t6_answer",
  "t6_correct",
  "t6_gave_up",
  "t6_time_sec",
  "t6_clicks",
  "t6_errors",
  "t6_filter_ok",
  "t6_filter_history",
  "t6_tooltip_used",
  "t7_answer",
  "t7_correct",
  "t7_gave_up",
  "t7_time_sec",
  "t7_clicks",
  "t7_errors",
  "t7_filter_ok",
  "t7_filter_history",
  "t7_tooltip_used",
  "completion_rate_pct",
  "avg_time_sec",
  "total_errors",
  "total_tooltip_uses",
  "sus_q1",
  "sus_q2",
  "sus_q3",
  "sus_q4",
  "sus_q5",
  "sus_q6",
  "sus_q7",
  "sus_q8",
  "sus_q9",
  "sus_q10",
  "sus_score",
  "sus_grade",
  "feedback",
  "device_type",
  "viewport",
  "pernyataan_sukarela",
];

function jsonOut_(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(
    ContentService.MimeType.JSON
  );
}

function sameColumns_(headers, expected) {
  if (headers.length !== expected.length) return false;
  for (var i = 0; i < expected.length; i++) {
    if (String(headers[i] || "").trim() !== expected[i]) return false;
  }
  return true;
}

function migrateSheetColumns_(sheet) {
  var lastRow = sheet.getLastRow();
  var lastCol = sheet.getLastColumn();
  var headers = lastCol > 0
    ? sheet.getRange(1, 1, 1, lastCol).getValues()[0].map(function (h) {
        return String(h || "").trim();
      })
    : [];
  if (sameColumns_(headers, COLUMNS)) return;

  var oldRows = lastRow > 1
    ? sheet.getRange(2, 1, lastRow - 1, lastCol).getValues()
    : [];
  var positions = COLUMNS.map(function (col) {
    return headers.indexOf(col);
  });
  var newRows = oldRows.map(function (row) {
    return positions.map(function (pos) {
      return pos >= 0 ? row[pos] : "";
    });
  });

  sheet
    .getRange(1, 1, Math.max(lastRow, 1), Math.max(lastCol, COLUMNS.length))
    .clearContent();
  sheet.getRange(1, 1, 1, COLUMNS.length).setValues([COLUMNS]);
  if (newRows.length > 0) {
    sheet.getRange(2, 1, newRows.length, COLUMNS.length).setValues(newRows);
  }
  sheet.setFrozenRows(1);
  sheet.getRange(1, 1, 1, COLUMNS.length).setFontWeight("bold");
}

function getOrCreateSheet_() {
  var ss = getSpreadsheet_();
  var sheet = ss.getSheetByName(SHEET_NAME);
  if (!sheet) {
    sheet = ss.insertSheet(SHEET_NAME);
  }
  if (sheet.getLastRow() === 0) {
    sheet.appendRow(COLUMNS);
    sheet.setFrozenRows(1);
    sheet.getRange(1, 1, 1, COLUMNS.length).setFontWeight("bold");
  } else {
    migrateSheetColumns_(sheet);
  }
  return sheet;
}

function readAllRows_() {
  var ss = getSpreadsheet_();
  var sheet = ss.getSheetByName(SHEET_NAME);
  if (!sheet || sheet.getLastRow() < 2) {
    return [];
  }
  var values = sheet.getDataRange().getValues();
  var headers = values[0].map(function (h) {
    return String(h).trim();
  });
  var rows = [];
  for (var r = 1; r < values.length; r++) {
    var raw = values[r];
    var obj = {};
    var hasAny = false;
    for (var c = 0; c < headers.length; c++) {
      var key = headers[c];
      if (!key) continue;
      var val = raw[c];
      if (val instanceof Date) {
        val = val.toISOString();
      }
      if (val !== "" && val !== null && val !== undefined) {
        hasAny = true;
      }
      obj[key] = val;
    }
    if (hasAny) {
      rows.push(obj);
    }
  }
  return rows;
}

function hasRespondentId_(sheet, respondentId) {
  if (!respondentId || sheet.getLastRow() < 2) return false;
  var headers = sheet
    .getRange(1, 1, 1, sheet.getLastColumn())
    .getValues()[0]
    .map(function (h) {
      return String(h).trim();
    });
  var idCol = headers.indexOf("respondent_id") + 1;
  if (idCol <= 0) return false;
  var ids = sheet.getRange(2, idCol, sheet.getLastRow() - 1, 1).getValues();
  for (var i = 0; i < ids.length; i++) {
    if (String(ids[i][0]).trim() === String(respondentId).trim()) {
      return true;
    }
  }
  return false;
}

function doGet(e) {
  var params = (e && e.parameter) || {};
  if (params.action === "list") {
    var expectedPin = getAdminPin_();
    if (!expectedPin) {
      return jsonOut_({
        ok: false,
        error:
          "ADMIN_PIN belum diatur di Project Settings -> Script Properties pada Google Apps Script.",
      });
    }
    if (String(params.pin || "").trim() !== expectedPin) {
      return jsonOut_({ ok: false, error: "PIN tidak sesuai." });
    }
    try {
      var rows = readAllRows_();
      return jsonOut_({
        ok: true,
        service: "AirWatch Usability Collector",
        version: 5,
        count: rows.length,
        rows: rows,
      });
    } catch (err) {
      return jsonOut_({ ok: false, error: String(err) });
    }
  }
  return jsonOut_({
    ok: true,
        service: "AirWatch Usability Collector",
    version: 5,
  });
}

function doPost(e) {
  var lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    var payload = JSON.parse(e.postData.contents);
    var sheet = getOrCreateSheet_();
    if (payload.respondent_id && hasRespondentId_(sheet, payload.respondent_id)) {
      return jsonOut_({
        ok: true,
        duplicate: true,
        respondent_id: payload.respondent_id,
      });
    }
    var row = COLUMNS.map(function (col) {
      var val = payload[col];
      return val === undefined || val === null ? "" : val;
    });
    sheet.appendRow(row);
    return jsonOut_({
      ok: true,
      respondent_id: payload.respondent_id || "",
    });
  } catch (err) {
    return jsonOut_({ ok: false, error: String(err) });
  } finally {
    lock.releaseLock();
  }
}
