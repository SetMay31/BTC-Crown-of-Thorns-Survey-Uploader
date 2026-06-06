/**
 * Crown of Thorns Starfish (COTS) SCUBA Survey — Google Sheets sync endpoint.
 *
 * Appends one row per COTS to the master "COT data" Google Sheet, matching the
 * sheet's existing row-1 headers (mapped by name, so column order is tolerated).
 * Rows are appended in order; the "COT number" and "Calculation" columns are
 * left blank for the team to manage.
 *
 * This is a STANDALONE script (not bound) — it opens the target sheet by ID, so
 * you can keep it in its own Apps Script project.
 *
 * SETUP
 *  1. Go to https://script.google.com → New project.
 *  2. Replace the default code with this whole file.
 *  3. Confirm SPREADSHEET_ID + SHEET_GID below point at the master sheet (they
 *     are pre-filled from the URL you provided).
 *  4. Keep SYNC_SECRET identical to the one in app.js.
 *  5. Deploy → New deployment → Type: Web app
 *       - Execute as: Me
 *       - Who has access: Anyone
 *     Run it once from the editor first (Run ▸ doGet) to grant the Sheets
 *     authorization prompt.
 *     Copy the deployment URL (ends in /exec) and paste it into the app's
 *     Settings (⚙) — or bake it into DEFAULT_SYNC_URL in app.js.
 *
 * Payload shape (POST, JSON body as text/plain):
 *   {
 *     secret: "...",
 *     headers: [ ...exact sheet column headers in order... ],
 *     rows: [ { "<header>": value, ... }, ... ]
 *   }
 */

// Master "COT data" spreadsheet (native Google Sheet) and the target tab's gid.
const SPREADSHEET_ID = "1EYkc0VKeyRUhscjnCyvt4DROUCd9I-zxYQiDnFdhYsw";
const SHEET_GID = 86191514;

// Shared secret token — must match SYNC_SECRET in app.js. Rotate by
// regenerating, updating both files, redeploying and bumping sw.js
// CACHE_VERSION.
const SYNC_SECRET = "c0f3a71b-5d28-46e9-8b14-2a7f9c3e6d40-cots1";

function doPost(e) {
  // Serialise concurrent submissions so two devices never interleave writes.
  const lock = LockService.getScriptLock();
  try {
    lock.waitLock(30000);
  } catch (lockErr) {
    return jsonResponse({ ok: false, error: "Server busy, try again" });
  }
  try {
    const body = JSON.parse(e.postData.contents);
    if (!body || body.secret !== SYNC_SECRET) {
      return jsonResponse({ ok: false, error: "Unauthorized" });
    }
    if (!body.rows || !body.rows.length) {
      return jsonResponse({ ok: false, error: "No rows in payload" });
    }

    const sheet = getTargetSheet();
    if (!sheet) return jsonResponse({ ok: false, error: "Data tab not found" });

    const headers = sheet.getRange(1, 1, 1, sheet.getLastColumn()).getValues()[0]
      .map(function (h) { return String(h).trim(); });

    const newRows = body.rows.map(function (rowObj) {
      return headers.map(function (h) {
        var v = rowObj[h];
        return (v === undefined || v === null) ? "" : v;
      });
    });

    // Bulk append in one write for speed.
    var startRow = sheet.getLastRow() + 1;
    sheet.getRange(startRow, 1, newRows.length, headers.length).setValues(newRows);

    return jsonResponse({ ok: true, written: newRows.length });
  } catch (err) {
    return jsonResponse({ ok: false, error: err && err.message ? err.message : String(err) });
  } finally {
    lock.releaseLock();
  }
}

function doGet() {
  // Also a quick auth/health check — run this once from the editor to authorize.
  var sheet = getTargetSheet();
  return jsonResponse({
    ok: true,
    service: "Crown of Thorns Survey sync",
    tab: sheet ? sheet.getName() : null,
    rows: sheet ? sheet.getLastRow() : null,
  });
}

/** Open the master sheet by ID and return the tab whose gid matches SHEET_GID
 *  (falls back to the first sheet). */
function getTargetSheet() {
  const ss = SpreadsheetApp.openById(SPREADSHEET_ID);
  const sheets = ss.getSheets();
  for (var i = 0; i < sheets.length; i++) {
    if (sheets[i].getSheetId() === SHEET_GID) return sheets[i];
  }
  return sheets.length ? sheets[0] : null;
}

function jsonResponse(obj) {
  return ContentService
    .createTextOutput(JSON.stringify(obj))
    .setMimeType(ContentService.MimeType.JSON);
}
