# M2 Mobile Group — Leave

English, mobile-first leave booking app, hosted at https://harry6937.github.io/12345/.

## Workflow

Select a date → Add Leave → choose employees and a reason → Save Booking. Each employee/date is a separate record. A booking can be cancelled or restored until the end of its leave date in **Asia/Yangon**. Past dates are locked by the server as well as the UI. No daily confirmation is required.

Green dots represent 1–2 distinct employees with active leave; red dots represent 3 or more. Cancelled records remain available in Records but do not contribute to dots, leave totals or effective fines. Actual monthly leave includes past uncancelled dates; today/future bookings and their fines are shown separately.

New booking fines preserve the original rule: the first two active employees on a date have zero fine; each additional booking has a 5,000 MMK fine. The amount is assigned on the server. Cancellation excludes that booking's fine; restoring reinstates its original amount. Other records are not repriced when someone cancels or restores. Historical fines are never rewritten.

## Backend

`apps-script/Code.gs` belongs to the existing spreadsheet-bound Google Apps Script project. Update the existing web-app deployment; keep the URL and its audience unchanged. `js/config.js` contains its public web-app URL.

On the first v2 snapshot, the script locks migration, locates the existing Date/EmpID header (including the current second-row header), copies LeaveData to `LeaveData_backup_before_v2`, and adds G:N metadata. Existing A:F values are retained. Unknown content in G:N stops migration. Blank/header rows are excluded from API records. Do not commit private sheet snapshots.

Writes use request IDs for retry safety, version checks for conflicting edits, a script lock for concurrent submissions, employee validation, and server-side cutoff validation. The client shows success only after a confirmed JSON response. Legacy GETs stay readable; old POSTs require reloading the app.

No authentication or sharing changes are introduced by this update. The existing deployment's access configuration is retained.

## Development

- `node --test tests/*.test.cjs`: date, migration, financial exclusion, locking, concurrency/version and retry tests.
- `node tests/dev-server.cjs`: local preview on http://127.0.0.1:8774 with **synthetic in-memory data** and the real Apps Script handler code in a mock spreadsheet environment. No production writes.
- `node tests/verify-migration.cjs`: optional private migration rehearsal; requires ignored `artifacts/sheet-before-v2.json`.

Production is buildless HTML/CSS/JavaScript. `tests/` is development-only; never replace the production API with the local preview API.
