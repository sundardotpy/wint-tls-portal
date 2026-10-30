/**
 * Roster sync for the CX TL Portal. Lives in the spreadsheet that imports the roster (IMPORTRANGE) or in the roster itself.
 * Install: Extensions > Apps Script > paste this file > add the script properties below > run setup() once.
 *
 * Script properties (Project settings > Script properties):
 *   ROSTER_SYNC_URL         https://wint-tls-portal.vercel.app/api/roster-sync/sheet
 *   SYNC_TOKEN              the same value as SYNC_TOKEN in Vercel
 *   PARENT_SPREADSHEET_ID   only in a copy that uses IMPORTRANGE: the id of the real roster (the part of its link between /d/ and
 *                           /edit). IMPORTRANGE copies text but not colours, so text and colours are read from that spreadsheet.
 *
 * Triggers created by setup():
 *   every 30 minutes  copy the parent's colours and bold onto this copy, so it looks like the roster
 *   every hour        send the roster to the portal (nothing is sent when the sheet has not changed)
 *   every day 9:45    send the roster to the portal, replacing the days in the app with the sheet (DAILY_FORCE)
 */
const SHEET_NAME = 'Roster CX Team';
const LAST_COLUMN = 24;        // A to X: this month and last month side by side, with room for a month inserted at the left
const WHITE = '#ffffff';
const TIME_ZONE = 'Asia/Kolkata';
const DAILY_FORCE = true;      // true: the 9:45 run overwrites TL changes made in the app for those days. false: it only sends what changed.

/** Adds a "Roster sync" menu to the spreadsheet. */
function onOpen() {
  SpreadsheetApp.getUi().createMenu('Roster sync')
    .addItem('Copy formatting now', 'mirrorNow')
    .addItem('Send to portal now', 'syncNow')
    .addItem('Force send (replace the app\'s days with the sheet)', 'forceSync')
    .addToUi();
}

/** Run once: checks the properties, replaces the old triggers with the three above, and does a first sync. */
function setup() {
  const p = PropertiesService.getScriptProperties();
  if (!p.getProperty('ROSTER_SYNC_URL') || !p.getProperty('SYNC_TOKEN')) {
    throw new Error('Add ROSTER_SYNC_URL and SYNC_TOKEN under Project settings > Script properties first.');
  }
  const ours = ['mirrorNow', 'syncNow', 'dailySync', 'onSheetChange', 'runPending_'];
  ScriptApp.getProjectTriggers().filter(function (t) { return ours.indexOf(t.getHandlerFunction()) !== -1; }).forEach(function (t) { ScriptApp.deleteTrigger(t); }); // not forEach(ScriptApp.deleteTrigger): forEach also passes the index
  ScriptApp.newTrigger('mirrorNow').timeBased().everyMinutes(30).create();
  ScriptApp.newTrigger('syncNow').timeBased().everyHours(1).create();
  // Google runs a daily trigger within about 15 minutes of the minute asked for.
  ScriptApp.newTrigger('dailySync').timeBased().atHour(9).nearMinute(45).everyDays(1).inTimezone(TIME_ZONE).create();
  syncNow();
}

function mirrorNow() { const s = source_(); mirrorFormatting_(s.range); }
function syncNow() { sync_(false); }
function forceSync() { sync_(true); }
function dailySync() { sync_(DAILY_FORCE); }

/** The roster tab to read: the parent's when PARENT_SPREADSHEET_ID is set, otherwise this spreadsheet's. */
function source_() {
  const parentId = PropertiesService.getScriptProperties().getProperty('PARENT_SPREADSHEET_ID');
  let book;
  try {
    book = parentId ? SpreadsheetApp.openById(parentId) : SpreadsheetApp.getActive();
  } catch (e) {
    throw new Error('Cannot open the roster spreadsheet ' + parentId + '. The account running this script needs at least view access to it. ' + e.message);
  }
  const sheet = book.getSheetByName(SHEET_NAME);
  if (!sheet) throw new Error('No tab called "' + SHEET_NAME + '" in ' + book.getName() + '.');
  return { sheet: sheet, range: sheet.getRange(1, 1, sheet.getLastRow(), LAST_COLUMN), isParent: Boolean(parentId) };
}

/** IMPORTRANGE brings the text only. This copies the parent's cell colours, font colours and bold onto this spreadsheet's tab. */
function mirrorFormatting_(parentRange) {
  const mine = SpreadsheetApp.getActive().getSheetByName(SHEET_NAME);
  if (!mine || mine.getParent().getId() === parentRange.getSheet().getParent().getId()) return; // nothing to copy when the script lives in the roster itself
  const rows = Math.min(parentRange.getNumRows(), mine.getMaxRows());
  const target = mine.getRange(1, 1, rows, LAST_COLUMN);
  const cut = function (grid) { return grid.slice(0, rows); };
  target.setBackgrounds(cut(parentRange.getBackgrounds()));
  target.setFontColors(cut(parentRange.getFontColors()));
  target.setFontWeights(cut(parentRange.getFontWeights()));
}

function sync_(force) {
  const props = PropertiesService.getScriptProperties();
  const url = props.getProperty('ROSTER_SYNC_URL');
  const token = props.getProperty('SYNC_TOKEN');
  const src = source_();

  // Text and colours come from the same spreadsheet, so they always belong together.
  // Only cells with text are sent: [row, column, text] plus the background colour when it is not white (leave, half day...).
  const texts = src.range.getDisplayValues();
  const colours = src.range.getBackgrounds();
  const cells = [];
  for (let r = 0; r < texts.length; r++) {
    for (let c = 0; c < LAST_COLUMN; c++) {
      const t = texts[r][c];
      if (t === '') continue;
      cells.push(colours[r][c] === WHITE ? [r, c, t] : [r, c, t, colours[r][c]]);
    }
  }

  try { if (src.isParent) mirrorFormatting_(src.range); } catch (e) { Logger.log('Could not copy the formatting: ' + e.message); } // never blocks the sync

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
}
