const { test } = require('node:test');
const assert = require('node:assert/strict');

test('Sheets-only entry uses the same GoogleAuth and Sheets v4 implementation', () => {
  // The root import is intentionally used only by this local regression test.
  const { google } = require('googleapis');
  const { auth, sheets } = require('googleapis/build/src/apis/sheets');
  assert.equal(auth.GoogleAuth, google.auth.GoogleAuth);

  const authClient = new auth.GoogleAuth({
    scopes: ['https://www.googleapis.com/auth/spreadsheets'],
  });
  const before = google.sheets({ version: 'v4', auth: authClient });
  const after = sheets({ version: 'v4', auth: authClient });
  assert.equal(after.constructor, before.constructor);
  assert.deepEqual(after.context._options, before.context._options);
  assert.equal(typeof after.spreadsheets.values.append, 'function');
});
