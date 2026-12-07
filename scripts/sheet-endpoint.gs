/**
 * Joy Cards — submission endpoint.
 *
 * Receives "Suggest a Joy Card" submissions from the site and appends them to a
 * "Submissions" tab, using the same column names as the VOL 1 / VOL 2 tabs so a good
 * one can be promoted into a volume by copying the row across.
 *
 * ── Setup (about two minutes, all in your browser) ────────────────────────────
 *  1. Open the Joy Cards sheet → Extensions → Apps Script.
 *  2. Delete whatever is in Code.gs and paste this whole file in. Save.
 *  3. Deploy → New deployment → gear icon → Web app.
 *       Execute as:         Me
 *       Who has access:     Anyone                 ← must be "Anyone", not "Anyone with Google account"
 *  4. Deploy, grant the permissions it asks for, and copy the Web app URL
 *     (it looks like https://script.google.com/macros/s/AKfy…/exec).
 *  5. Put that URL in the site's env as VITE_SHEET_ENDPOINT — locally in .env.local,
 *     and in Vercel under Project → Settings → Environment Variables. Redeploy.
 *
 * Re-deploying after an edit: Deploy → Manage deployments → pencil → Version: New
 * version. Keeping the same deployment keeps the same URL.
 *
 * Note on access: "Anyone" means anyone who knows the URL can POST to it. It can only
 * ever append a row to this one tab, so the worst case is junk rows, not data loss.
 * If that starts happening, add a shared secret: set SECRET below to any string, put
 * the same value in VITE_SHEET_SECRET, and the site will send it with each request.
 */

const TAB = 'Submissions'
const SECRET = '' // leave empty for no check; see note above

const COLUMNS = ['Submitted at', 'Title', 'Author', 'Instructions', 'Benefits', 'Pro Tips', 'Email']

function doPost(e) {
  try {
    const body = JSON.parse(e.postData.contents)

    if (SECRET && body.secret !== SECRET) {
      return json({ ok: false, error: 'bad secret' })
    }

    // One writer at a time, so two people submitting at once can't land on the same row.
    const lock = LockService.getScriptLock()
    lock.waitLock(20000)
    try {
      const sheet = tab()
      sheet.appendRow([
        new Date(),
        body.title || '',
        body.name || '',
        body.instructions || '',
        body.benefits || '',
        body.tips || '',
        body.email || '',
      ])
    } finally {
      lock.releaseLock()
    }

    return json({ ok: true })
  } catch (err) {
    return json({ ok: false, error: String(err) })
  }
}

/** Visiting the URL in a browser gives a quick "is this live?" answer. */
function doGet() {
  return json({ ok: true, endpoint: 'joy-cards submissions', tab: TAB })
}

function tab() {
  const doc = SpreadsheetApp.getActiveSpreadsheet()
  let sheet = doc.getSheetByName(TAB)
  if (!sheet) {
    sheet = doc.insertSheet(TAB)
    sheet.appendRow(COLUMNS)
    sheet.setFrozenRows(1)
    sheet.getRange(1, 1, 1, COLUMNS.length).setFontWeight('bold')
    // Instructions/Benefits/Pro Tips are paragraphs — give them room and let them wrap.
    sheet.setColumnWidth(4, 420)
    sheet.setColumnWidth(5, 300)
    sheet.setColumnWidth(6, 300)
    sheet.getRange(1, 1, sheet.getMaxRows(), COLUMNS.length).setVerticalAlignment('top').setWrap(true)
  }
  return sheet
}

function json(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON)
}
