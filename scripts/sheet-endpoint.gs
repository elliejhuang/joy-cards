/**
 * Joy Cards — submission endpoint.
 *
 * Receives "Suggest a Joy Card" submissions from the site and appends them to a
 * "Submissions" tab, using the same column names as the VOL 1 / VOL 2 tabs so a good
 * one can be promoted into a volume by copying the row across.
 *
 * ── Setup (about two minutes, all in your browser) ────────────────────────────
 *  1. Open the Joy Cards sheet → Extensions → Apps Script. (Or start a new project at
 *     script.google.com — SPREADSHEET_ID below points it at the sheet either way.)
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

// The sheet the Submissions tab lives in — the long id in its URL, between /d/ and /edit.
// Set, so this script works from ANY Apps Script project that can open the sheet (including
// a standalone one at script.google.com), not just one opened from the sheet's own menu.
// Leave empty to use whichever sheet the script is attached to.
const SPREADSHEET_ID = '1KPUY3t0U-SJiM3dF0SQIxViNHMQ00qQ1EL5lgAmvVLo'

const TAB = 'Submissions'
const SECRET = '' // leave empty for no check; see note above

const COLUMNS = ['Submitted at', 'Title', 'Author', 'Instructions', 'Benefits', 'Pro Tips', 'Email']

// Header names the site's fields are recognised by (compared lower-case, trimmed). If the
// Submissions tab already exists with its own column order, each submission is placed by
// matching these against the tab's header row — so reordering or renaming columns in the
// sheet doesn't scramble where the answers land.
const ALIASES = {
  submitted: ['submitted at', 'timestamp', 'submitted', 'date'],
  title: ['title', 'card title', 'card name', 'name your card'],
  author: ['author', 'name', 'your name', 'submitted by'],
  instructions: ['instructions'],
  benefits: ['benefits'],
  tips: ['pro tips', 'pro tip', 'tips'],
  email: ['email', 'email address'],
}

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
      sheet.appendRow(rowFor(sheet, body))
    } finally {
      lock.releaseLock()
    }

    return json({ ok: true })
  } catch (err) {
    return json({ ok: false, error: String(err) })
  }
}

/** Visiting the URL in a browser gives a quick "is this live, and is it the right tab?" answer. */
function doGet() {
  const doc = book()
  const found = findTab(doc)
  return json({
    ok: true,
    endpoint: 'joy-cards submissions',
    spreadsheet: doc.getName(),
    // Every tab in the spreadsheet, and which one submissions will be written to. If
    // "writesTo" is null, the tab doesn't exist yet and the first submission creates it.
    tabs: doc.getSheets().map((s) => s.getName()),
    writesTo: found ? found.getName() : null,
    columns: found && found.getLastColumn() > 0 ? found.getRange(1, 1, 1, found.getLastColumn()).getValues()[0] : null,
  })
}

function book() {
  return SPREADSHEET_ID ? SpreadsheetApp.openById(SPREADSHEET_ID) : SpreadsheetApp.getActiveSpreadsheet()
}

/** The Submissions tab, matched ignoring case and stray spaces ("submissions" is fine). */
function findTab(doc) {
  const want = TAB.toLowerCase()
  return doc.getSheets().find((s) => s.getName().trim().toLowerCase() === want) || null
}

function tab() {
  const doc = book()
  let sheet = findTab(doc)
  if (!sheet) sheet = doc.insertSheet(TAB)
  // New, or an existing tab that was left empty: give it the standard header row.
  if (sheet.getLastColumn() === 0) {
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

/** One submission as a row, laid out to match whatever header row the tab already has. */
function rowFor(sheet, body) {
  const values = {
    submitted: new Date(),
    title: body.title || '',
    author: body.name || '',
    instructions: body.instructions || '',
    benefits: body.benefits || '',
    tips: body.tips || '',
    email: body.email || '',
  }
  const headers = sheet.getRange(1, 1, 1, sheet.getLastColumn()).getValues()[0]
  const row = headers.map((h) => {
    const name = String(h).trim().toLowerCase()
    const key = Object.keys(ALIASES).find((k) => ALIASES[k].indexOf(name) !== -1)
    return key ? values[key] : ''
  })
  // No recognisable headers at all: fall back to the standard order rather than writing blanks.
  return row.some((v) => v !== '') ? row : [values.submitted, values.title, values.author, values.instructions, values.benefits, values.tips, values.email]
}

function json(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON)
}
