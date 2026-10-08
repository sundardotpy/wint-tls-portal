/**
 * Roster sync: sends columns A to O of the "Roster CX Team" tab to the CX TL Portal, which reads the weeks and updates the roster.
 * Install: open the roster spreadsheet > Extensions > Apps Script > paste this file > run setup() once (see docs/ROSTER_SYNC.md).
 *
 * Script properties (Project settings > Script properties):
 *   ROSTER_SYNC_URL         https://wint-tls-portal.vercel.app/api/roster-sync/sheet
 *   SYNC_TOKEN              the same value as SYNC_TOKEN in Vercel
 *   PARENT_SPREADSHEET_ID   only when this script lives in a copy that pulls the roster with IMPORTRANGE: the id of the real
 *                           roster spreadsheet (the part between /d/ and /edit in its link). IMPORTRANGE copies text but not
 *                           colours, so the text and colours are read straight from that spreadsheet instead, and the
 *                           parent's cell colours and bold are copied onto this copy so it looks like the roster.
 */
const SHEET_NAME = 'Roster CX Team';
const LAST_COLUMN = 15; // A to O: this month and last month side by side
const WHITE = '#ffffff';

/** Adds a "Roster sync" menu to the spreadsheet. */
function onOpen() {
  SpreadsheetApp.getUi().createMenu('Roster sync')
    .addItem('Sync now', 'syncNow')
    .addItem('Force sync (replace the app\'s days with the sheet)', 'forceSync')
    .addToUi();
}

/** Run once: checks the properties and sets the sync to run every 10 minutes. */
function setup() {
  const p = PropertiesService.getScriptProperties();
  if (!p.getProperty('ROSTER_SYNC_URL') || !p.getProperty('SYNC_TOKEN')) {
    throw new Error('Add ROSTER_SYNC_URL and SYNC_TOKEN under Project settings > Script properties first.');
  }
  ScriptApp.getProjectTriggers().filter(function (t) { return t.getHandlerFunction() === 'syncNow'; }).forEach(ScriptApp.deleteTrigger);
  ScriptApp.newTrigger('syncNow').timeBased().everyMinutes(10).create();
  syncNow();
}

function syncNow() { sync_(false); }
function forceSync() { sync_(true); }

/** IMPORTRANGE brings the text only. This copies the parent's cell colours, font colours and bold onto this spreadsheet's tab. */
function mirrorFormatting_(parentRange) {
  try {
    const mine = SpreadsheetApp.getActive().getSheetByName(SHEET_NAME);
    if (!mine) return;
    const rows = Math.min(parentRange.getNumRows(), mine.getMaxRows());
    const target = mine.getRange(1, 1, rows, LAST_COLUMN);
    const cut = function (grid) { return grid.slice(0, rows); };
    target.setBackgrounds(cut(parentRange.getBackgrounds()));
    target.setFontColors(cut(parentRange.getFontColors()));
    target.setFontWeights(cut(parentRange.getFontWeights()));
  } catch (e) {
    Logger.log('Could not copy the formatting: ' + e.message); // the sync itself still goes ahead
  }
}

function sync_(force) {
  const props = PropertiesService.getScriptProperties();
  const url = props.getProperty('ROSTER_SYNC_URL');
  const token = props.getProperty('SYNC_TOKEN');
  const parentId = props.getProperty('PARENT_SPREADSHEET_ID');
  let book;
  try {
    book = parentId ? SpreadsheetApp.openById(parentId) : SpreadsheetApp.getActive();
  } catch (e) {
    throw new Error('Cannot open the roster spreadsheet ' + parentId + '. The account running this script needs at least view access to it. ' + e.message);
  }
  const sheet = book.getSheetByName(SHEET_NAME);
  if (!sheet) throw new Error('No tab called "' + SHEET_NAME + '" in ' + book.getName() + '.');

  // Text and colours come from the same spreadsheet, so they always belong together.
  // Only cells with text are sent: [row, column, text] plus the background colour when it is not white (leave, half day...).
  const range = sheet.getRange(1, 1, sheet.getLastRow(), LAST_COLUMN);
  const texts = range.getDisplayValues();
  const colours = range.getBackgrounds();
  const cells = [];
  for (let r = 0; r < texts.length; r++) {
    for (let c = 0; c < LAST_COLUMN; c++) {
      const t = texts[r][c];
      if (t === '') continue;
      cells.push(colours[r][c] === WHITE ? [r, c, t] : [r, c, t, colours[r][c]]);
    }
  }

  // In a copy that uses IMPORTRANGE, paint the parent's colours onto the copy so it looks like the roster.
  if (parentId) mirrorFormatting_(range);

  // Nothing changed since the last good sync: do not call the portal.
  const digest = Utilities.base64Encode(Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, JSON.stringify(cells)));
  if (!force && digest === props.getProperty('LAST_DIGEST')) { Logger.log('Sheet unchanged, nothing sent.'); return; }

  const res = UrlFetchApp.fetch(url, {
    method: 'post',
    contentType: 'application/json',
    headers: { Authorization: 'Bearer ' + token },
    payload: JSON.stringify({ source: 'apps-script', force: force, cells: cells }),
    muteHttpExceptions: true,
  });
  const code = res.getResponseCode();
  let body = {};
  try { body = JSON.parse(res.getContentText()); } catch (e) { /* not JSON */ }
  if (code !== 200 || !body.ok) {
    throw new Error('Roster sync failed (' + code + '): ' + (body.error || res.getContentText().slice(0, 300)));
  }
  props.setProperty('LAST_DIGEST', digest);

  const changed = (body.results || []).filter(function (d) { return !d.skipped; });
  const unknown = [].concat.apply([], changed.map(function (d) { return d.unknown; }));
  Logger.log('Synced ' + body.synced + ' day(s), ' + body.unchanged + ' unchanged. Unknown names: ' + (unknown.join(', ') || 'none'));
  SpreadsheetApp.getActive().toast('Synced ' + body.synced + ' day(s), ' + body.unchanged + ' unchanged' + (unknown.length ? '. Unknown names: ' + unknown.join(', ') : ''), 'Roster sync', 8);
}
