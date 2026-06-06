# Crown of Thorns Survey — Data Uploader

A mobile-first PWA for logging Black Turtle Conservation's weekly **Crown of
Thorns Starfish (COTS)** SCUBA surveys. One dive survey = shared metadata + N
per-COTS observations, pushed as one row per COTS to a shared Google Sheet.

Built to match the Sea Slug / Shark / EMP uploaders. Substrate selection and the
Hard Coral details flow (Growth Form / Health Status / Genus) are identical to
the EMP Uploader. Themed in the Crown of Thorns teal palette from the BTC Photo
Uploader.

## Fields

**Survey-level (shared):**
- Number of surveyors → a first-name input per surveyor
- Date (native picker; stored & exported as DD / MM / YYYY)
- Dive Site (same list as Sea Slug, with "+ Add new site")
- Site Region (same list as Sea Slug, with "Other (Please Specify)")
- Current — Absent / Current / Low / Medium / High / NA
- Visibility — Low / Average / Good / NA
- Temperature (whole °C)

**Per-COTS (one card each):**
- Time (native 24-hr picker; "same time as previous" shortcut)
- Depth Found (m, forced to 0.1 m steps)
- Substrate found on (full EMP list, single select). If **HC** is chosen, you
  must also pick Growth Form, Health Status and Genus Code — each written to its
  own column.
- Length (whole cm)
- Central Disc Length (whole cm)
- No. Arms (integer)
- Behaviour — F (Feeding) / M (Moving) / R (Resting) / NA
- Removed — Y / N
- Comment (optional)

A survey with **zero COTS** can be submitted via "No COTS spotted this survey".

## Target sheet

Data is appended to the master **"COT data"** Google Sheet
(`16hPRuFB8LcIjohnUpya0JO4udXTxOVol`, tab gid `86191514`). The app's output
columns are mapped to that sheet's exact header row. Two columns are deliberately
**left blank** on new rows: `COT number` (per the team's current convention) and
`Calculation` (a formula column the team maintains — fill it down manually after
import). Non-Hard-Coral rows write `NA` in the three coral columns, matching the
sheet's existing convention.

## Files

| File | Purpose |
|------|---------|
| `index.html` | App shell + all screen/modal templates |
| `app.js` | All logic (state, screens, cards, sync) |
| `styles.css` | Styling + COTS teal theme |
| `manifest.json`, `sw.js` | PWA install + offline cache |
| `logo.png`, `icon.svg` | Branding / icons |
| `apps-script.gs` | Google Sheets sync endpoint (paste into Apps Script) |

## Setup

1. **Deploy the backend.** Go to [script.google.com](https://script.google.com)
   → New project, paste in `apps-script.gs` (it already targets the master sheet
   by ID/gid), and **Run ▸ doGet once** to grant the Sheets authorization.
   Then Deploy → New deployment → Web app ("Execute as: Me", "Who has access:
   Anyone") and copy the `/exec` URL. The script must be able to edit the sheet
   (run it as an account with edit access).
2. **Point the app at it.** Open the app, tap ⚙ (bottom-right), paste the `/exec`
   URL, and Save. (Or bake it into `DEFAULT_SYNC_URL` in `app.js`.) `SYNC_SECRET`
   already matches across `app.js` and `apps-script.gs`.
3. **Host the front-end** anywhere static (GitHub Pages, etc.) and "Add to Home
   Screen" on phones for an installable, offline-capable app.

No backend? The **Copy as TSV** button on the Review screen outputs the columns
in the sheet's exact order, so you can paste straight into the next empty row.

## Offline & sync

Drafts persist to `localStorage`. Submitting queues the survey locally and pushes
it to the Sheet when online; if offline it retries automatically (or via the
queue pill in the top bar). Exports (CSV / TSV / JSON) work with no backend.

When you change app files, bump `CACHE_VERSION` in `sw.js` **and** the `?v=`
query on the `app.js` tag in `index.html` so devices fetch the new version.
