/**
 * চিরকুমার সংঘ বাংলাদেশ — Google Sheets Database Web App (v2 - Backward Compatible RBAC & Recycle Bin)
 *
 * আপডেট নির্দেশিকা (পুরোনো ডেটা অক্ষুণ্ণ রেখে):
 * ১. আপনার Google Sheet → Extensions → Apps Script খুলুন।
 * ২. এই সম্পূর্ণ কোডটি পেস্ট করে Save করুন।
 * ৩. Deploy → Manage deployments → Edit (কলম আইকন) → Version: New version → Deploy।
 *    (এতে আপনার আগের Web App URL ও API_SECRET একই থাকবে, পুরোনো কোনো ডেটা মুছবে না।)
 */

var SHEET_SCHEMAS = {
  members: [
    "id",
    "memberNumber",
    "name",
    "age",
    "profession",
    "area",
    "education",
    "phone",
    "email",
    "hobbies",
    "about",
    "photo",
    "photoVisibility",
    "createdAt"
  ],
  committees: ["id", "name", "description", "orderIndex", "createdAt"],
  committee_members: [
    "id",
    "committeeId",
    "memberId",
    "name",
    "position",
    "photo",
    "orderIndex",
    "createdAt"
  ],
  events: ["id", "title", "date", "time", "location", "description", "createdAt"],
  notices: ["id", "title", "date", "content", "createdAt"],
  notifications: ["id", "title", "message", "type", "createdAt"],
  donations: [
    "id",
    "donorName",
    "phone",
    "method",
    "amount",
    "transactionId",
    "note",
    "status",
    "createdAt"
  ],
  messages: ["id", "name", "email", "message", "createdAt"],
  settings: ["key", "value"],
  admin_users: ["id", "username", "passwordHash", "role", "status", "createdAt"],
  admin_sessions: ["tokenHash", "userId", "username", "role", "expiresAt", "createdAt"],
  recycle_bin: [
    "id",
    "entityType",
    "entityId",
    "title",
    "dataJson",
    "deletedBy",
    "deletedByRole",
    "deletedAt"
  ]
};

function jsonResponse(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(
    ContentService.MimeType.JSON
  );
}

function verifySecret(provided) {
  var expected = PropertiesService.getScriptProperties().getProperty("API_SECRET");
  if (!expected) return true;
  return String(provided || "") === String(expected);
}

function getOrCreateSheet(ss, tableName) {
  var headers = SHEET_SCHEMAS[tableName];
  if (!headers) throw new Error("Invalid table: " + tableName);
  var sheet = ss.getSheetByName(tableName);
  if (!sheet) {
    sheet = ss.insertSheet(tableName);
    var headerRange = sheet.getRange(1, 1, 1, headers.length);
    headerRange.setNumberFormat("@");
    headerRange.setValues([headers]);
    sheet.setFrozenRows(1);
  }
  return sheet;
}

/**
 * Backward-compatible header-mapped reader so existing sheets with fewer/reordered columns
 * preserve 100% of their old data during schema upgrades.
 */
function readTable(ss, tableName) {
  var schemaHeaders = SHEET_SCHEMAS[tableName];
  var sheet = getOrCreateSheet(ss, tableName);
  var lastRow = sheet.getLastRow();
  var lastCol = sheet.getLastColumn();
  if (lastRow <= 1 || lastCol < 1) return [];

  var actualHeaders = sheet.getRange(1, 1, 1, lastCol).getDisplayValues()[0];
  var headerIndexMap = {};
  for (var h = 0; h < actualHeaders.length; h++) {
    var key = String(actualHeaders[h] || "").trim();
    if (key) headerIndexMap[key] = h;
  }

  var values = sheet.getRange(2, 1, lastRow - 1, lastCol).getDisplayValues();
  var rows = [];
  for (var i = 0; i < values.length; i++) {
    var rowVals = values[i];
    var obj = {};
    var hasAny = false;
    for (var j = 0; j < schemaHeaders.length; j++) {
      var colName = schemaHeaders[j];
      var colIdx = headerIndexMap[colName];
      var val =
        colIdx !== undefined && rowVals[colIdx] !== undefined && rowVals[colIdx] !== null
          ? String(rowVals[colIdx])
          : "";
      if (val !== "") hasAny = true;
      obj[colName] = val;
    }
    if (hasAny) rows.push(obj);
  }
  return rows;
}

function writeTable(ss, tableName, rows) {
  var headers = SHEET_SCHEMAS[tableName];
  var sheet = getOrCreateSheet(ss, tableName);
  sheet.clearContents();
  var allRows = [headers];
  for (var i = 0; i < rows.length; i++) {
    var r = rows[i] || {};
    var line = [];
    for (var j = 0; j < headers.length; j++) {
      var raw = r[headers[j]];
      var str = raw === undefined || raw === null ? "" : String(raw);
      if (str.length > 48000) str = str.slice(0, 48000);
      line.push(str);
    }
    allRows.push(line);
  }
  var range = sheet.getRange(1, 1, allRows.length, headers.length);
  range.setNumberFormat("@");
  range.setValues(allRows);
  sheet.setFrozenRows(1);
}

function doGet(e) {
  try {
    var secret = (e && e.parameter && e.parameter.secret) || "";
    if (!verifySecret(secret)) {
      return jsonResponse({ ok: false, error: "Unauthorized" });
    }
    var action = (e && e.parameter && e.parameter.action) || "readAll";
    var ss = SpreadsheetApp.getActiveSpreadsheet();
    if (action === "readAll") {
      var data = {};
      var keys = Object.keys(SHEET_SCHEMAS);
      for (var i = 0; i < keys.length; i++) {
        data[keys[i]] = readTable(ss, keys[i]);
      }
      return jsonResponse({ ok: true, data: data });
    }
    if (action === "readTable") {
      var table = (e && e.parameter && e.parameter.table) || "";
      return jsonResponse({ ok: true, rows: readTable(ss, table) });
    }
    return jsonResponse({ ok: false, error: "Unknown action" });
  } catch (err) {
    return jsonResponse({ ok: false, error: String(err) });
  }
}

function doPost(e) {
  var lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    var payload = JSON.parse((e && e.postData && e.postData.contents) || "{}");
    if (!verifySecret(payload.secret)) {
      return jsonResponse({ ok: false, error: "Unauthorized" });
    }
    var ss = SpreadsheetApp.getActiveSpreadsheet();
    var action = payload.action;
    if (action === "readAll") {
      var data = {};
      var keys = Object.keys(SHEET_SCHEMAS);
      for (var i = 0; i < keys.length; i++) {
        data[keys[i]] = readTable(ss, keys[i]);
      }
      return jsonResponse({ ok: true, data: data });
    }
    if (action === "writeTable") {
      writeTable(ss, payload.table, payload.rows || []);
      return jsonResponse({ ok: true });
    }
    if (action === "writeAll") {
      var tables = payload.data || {};
      var tKeys = Object.keys(tables);
      for (var j = 0; j < tKeys.length; j++) {
        if (SHEET_SCHEMAS[tKeys[j]]) {
          writeTable(ss, tKeys[j], tables[tKeys[j]] || []);
        }
      }
      return jsonResponse({ ok: true });
    }
    return jsonResponse({ ok: false, error: "Unknown action" });
  } catch (err) {
    return jsonResponse({ ok: false, error: String(err) });
  } finally {
    lock.releaseLock();
  }
}
