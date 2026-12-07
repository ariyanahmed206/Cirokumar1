/**
 * চিরকুমার সংঘ বাংলাদেশ — Google Sheets Database Web App
 *
 * সেটআপ নির্দেশিকা:
 * ১. একটি নতুন Google Sheet খুলুন।
 * ২. Extensions -> Apps Script এ যান।
 * ৩. এই সম্পূর্ণ কোডটি পেস্ট করে Save করুন।
 * ৪. (ঐচ্ছিক কিন্তু নিরাপদ) Project Settings -> Script Properties এ গিয়ে
 *    `API_SECRET` নামে একটি শক্তিশালী সিক্রেট সেট করুন (Vercel এর GOOGLE_SHEET_SECRET এর সাথে মিল রেখে)।
 * ৫. আগের Web App URL ও deployment ধরে রাখতে:
 *    Deploy -> Manage deployments -> Edit (পেন্সিল) -> Version: New version -> Deploy।
 *    নতুন deployment তৈরি করবেন না।
 * ৬. আগের Web App URL এবং API_SECRET অপরিবর্তিত রাখুন।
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
  admin_users: ["id", "username", "passwordHash", "role", "createdAt"],
  recycle_bin: ["id", "tableName", "recordId", "label", "payload", "deletedBy", "deletedAt"],
  admin_sessions: ["tokenHash", "userId", "username", "expiresAt", "createdAt"]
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
    sheet.getRange(1, 1, 1, headers.length).setNumberFormat("@");
    sheet.getRange(1, 1, 1, headers.length).setValues([headers]);
    sheet.setFrozenRows(1);
    return sheet;
  }

  // Safe schema migration: append only missing headers. Never clear or move
  // existing columns, so rows written by an older version remain intact.
  var lastColumn = Math.max(sheet.getLastColumn(), 1);
  var existing = sheet.getRange(1, 1, 1, lastColumn).getDisplayValues()[0];
  var missing = headers.filter(function (header) {
    return existing.indexOf(header) === -1;
  });
  if (missing.length) {
    var startColumn = lastColumn + 1;
    sheet.getRange(1, startColumn, 1, missing.length).setNumberFormat("@");
    sheet.getRange(1, startColumn, 1, missing.length).setValues([missing]);
  }
  if (sheet.getFrozenRows() < 1) sheet.setFrozenRows(1);
  return sheet;
}

function readTable(ss, tableName) {
  var headers = SHEET_SCHEMAS[tableName];
  var sheet = getOrCreateSheet(ss, tableName);
  var lastRow = sheet.getLastRow();
  if (lastRow <= 1) return [];
  var lastColumn = Math.max(sheet.getLastColumn(), 1);
  var actualHeaders = sheet.getRange(1, 1, 1, lastColumn).getDisplayValues()[0];
  var values = sheet.getRange(2, 1, lastRow - 1, lastColumn).getDisplayValues();
  var rows = [];
  for (var i = 0; i < values.length; i++) {
    var rowVals = values[i];
    var obj = {};
    var hasAny = false;
    for (var j = 0; j < headers.length; j++) {
      var columnIndex = actualHeaders.indexOf(headers[j]);
      var raw = columnIndex === -1 ? "" : rowVals[columnIndex];
      var val = raw === undefined || raw === null ? "" : String(raw);
      if (val !== "") hasAny = true;
      obj[headers[j]] = val;
    }
    if (hasAny) rows.push(obj);
  }
  return rows;
}

function writeTable(ss, tableName, rows) {
  var headers = SHEET_SCHEMAS[tableName];
  var sheet = getOrCreateSheet(ss, tableName);
  var lastColumn = Math.max(sheet.getLastColumn(), 1);
  var actualHeaders = sheet.getRange(1, 1, 1, lastColumn).getDisplayValues()[0];
  var lastRow = sheet.getLastRow();

  // Update only columns owned by this API table. Do not call clearContents()
  // on the whole sheet: unrelated/legacy columns and their data must survive.
  for (var j = 0; j < headers.length; j++) {
    var columnIndex = actualHeaders.indexOf(headers[j]);
    if (columnIndex === -1) throw new Error("Missing column: " + headers[j]);
    var column = columnIndex + 1;
    if (lastRow > 1) {
      sheet.getRange(2, column, lastRow - 1, 1).clearContent();
    }
    if (rows.length) {
      var values = [];
      for (var i = 0; i < rows.length; i++) {
        var raw = (rows[i] || {})[headers[j]];
        var str = raw === undefined || raw === null ? "" : String(raw);
        if (str.length > 48000) str = str.slice(0, 48000);
        values.push([str]);
      }
      var range = sheet.getRange(2, column, values.length, 1);
      range.setNumberFormat("@");
      range.setValues(values);
    }
  }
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
