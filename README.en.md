# Kornblume Planner — Web (Vue 3 + Vite)

[Bahasa Indonesia](README.md) · **English**

A tool that calculates the materials an arcanist needs (Insight/Resonance/EXP/Frequency) and builds a farming plan. It uses an LP solver, with a special override for Poussiere VI/Mintage Aesthetics VI.

The algorithm, game data and image assets all come from the
[Kornblume](https://github.com/windbow27/kornblume) project by windbow27 (with
contributions from zero.day, fran and Door). Try the official web version at
https://windbow27.github.io/kornblume/. This repo does not replace Kornblume. It is
a personal tool that exports planner results to a custom JSON format.

## Project structure

```
src/
  lib/
    constants.js       -> DAILY_ACTIVITY, RESONANCE_MATERIALS, FREQUENCY_MODULATION_NAMES
    calculations.js    -> material requirements (Step 1)
    solver.js          -> LP solver (Step 2/3 + Step 4 Poussiere/Mintage override)
    planner.js         -> runPlanner() wrapper -> final JSON output
    utils.js           -> pythonRound1() -- banker's rounding
    i18n.js            -> bilingual texts (Indonesian & English)
    useGameData.js     -> loads arcanists/items/formulas/stages/level_up_resources
    assets.js          -> icon URL helper (respects the GitHub Pages base path)
  components/
    ArcanistPicker.vue, TargetForm.vue, WarehouseDialog.vue,
    FrequencyDialog.vue, StageTable.vue
  App.vue
public/
  data/     -> arcanists.json, items.json, formulas.json, stages.json,
               level_up_resources.json, meta.json, patches.json, ikon.json (updated daily)
  images/   -> arcanist/item/frequency icons (updated daily)
scripts/
  fetch-assets.mjs   -> refreshes data & icons from the Kornblume repo (runs in Actions)
  validate-data.mjs  -> safety check: validates data + runs the planner for every arcanist
  check-patch-news.mjs -> compares the patch schedule with official Steam news
  test-aleph.mjs     -> checks the algorithm against planner_aleph.json
```

## Used from the RE:1999 Planner app

- `?app=1&energi=N&lang=en`: **＋ Add to Planner** sends the result (including the `goal` target
  and `frequency_selected`) to the app through the `R1999App` channel (`src/lib/appBridge.js`).
- `?app=1&hitung=1`: **Recalculate** mode. The web sends `{jenis:'siap'}`, the app calls
  `window.R1999Hitung(json)` with several characters' targets + stock, and the web calculates them
  in order (`hitungUlangBeberapa` in `src/lib/planner.js`): the first character uses the full
  stock, the next ones use what's left (stock used as finished items or crafting ingredients),
  then replies `{jenis:'hasilHitung', hasil, gagal}`.

## Language

The web is available in **Indonesian** (main) and **English**. The language is chosen in this order:

1. the URL parameter `?lang=id` or `?lang=en` (used by the RE:1999 Planner app, so the
   web inside the app always matches the app's language);
2. the last choice made with the **ID / EN** button in the top-right corner (saved in the browser);
3. the browser language: Indonesian → Indonesian, anything else → English.

All texts live in `src/lib/i18n.js`. Add new texts to both dictionaries (`id` and `en`),
then run `npm run test:i18n` (it fails if a key exists in only one language).

## Running locally

```bash
npm install
npm run dev       # dev server (http://localhost:5173)
npm run build     # production build to dist/
npm run preview   # preview the build
```

## Data & icon updates: automatic

You **don't need** to do anything after a game patch. The workflow
`.github/workflows/deploy.yml` runs every day at 03:17 UTC (10:17 WIB) and:

1. Fetches the latest data & icons from the Kornblume repo (`scripts/fetch-assets.mjs`).
   - The newest stage file (`stagesX_Y_greedy.json`) is detected through the
     GitHub API and saved locally as `public/data/stages.json`.
   - New icons are downloaded and icons changed in Kornblume are updated
     (compared by git SHA); the rest are skipped.
2. Validates the data (`scripts/validate-data.mjs`): JSON shape, every material
   is obtainable, and the planner runs for **every** released arcanist.
3. If something changed and validation passes: commits and deploys automatically.
   If validation fails: nothing is deployed (the web keeps the last working data)
   and GitHub emails you a "workflow failed" notice.

The same workflow checks the **patch schedule** (`public/data/patches.json`) against
official announcements on Steam (`scripts/check-patch-news.mjs`):
- the date matches the prediction → it is marked as confirmed automatically;
- the date differs → the **"peringatan-jadwal"** job fails and GitHub sends an email. The data is
  still updated. Fix it by adding or changing one line in `"terkonfirmasi"`, e.g.
  `"4.1": "2027-02-04"`. Misread news items can be added to `"abaikan_berita"`.

The RE:1999 Planner app reads this `patches.json` to fill in event dates automatically.

The date the data last changed is recorded in `public/data/meta.json`.
Each run's summary is in the repo's **Actions** tab.

Want to update right now? Open **Actions → Update data & deploy → Run workflow**.

You can still do it manually on your computer:

```bash
npm run refresh-assets                    # data + icons
node scripts/fetch-assets.mjs data        # JSON only
node scripts/fetch-assets.mjs images      # icons only
npm run validate                          # check data
npm run cek-jadwal                        # check the patch schedule against Steam news
npm run test:jadwal                       # test schedule logic & news reader
npm run test:i18n                         # check the Indonesian & English dictionaries
npm run test:hitung                       # test app "Recalculate" (stock never used twice)
```

> Note: `level_up_resources.json` is embedded in Kornblume's source (not a data
> file), so it stays manual. This EXP table almost never changes.

## Deploying to GitHub Pages

1. Push this repo to GitHub (e.g. `username/kornblume-web`).
2. Open **Settings → Pages** and set **Source** to **GitHub Actions**.
3. Push to the `main` branch. The workflow in `.github/workflows/deploy.yml`
   builds & deploys to `https://username.github.io/kornblume-web/`.
4. **Settings → Actions → General → Workflow permissions**: choose
   **Read and write permissions** so the workflow can commit new data.

`vite.config.js` uses `base: './'` (relative paths), so the build works under a
GitHub Pages project subpath without hardcoding the repo name.

## LP solver

This web version uses [`glpk.js`](https://github.com/jvail/glpk.js), a
WebAssembly port of GLPK (GNU Linear Programming Kit). It is **the same
solver** the original Kornblume uses (`src/composables/glpkSolver.ts`). The
LP/MIP model (variables, constraints, objective) is built with identical logic,
so results are consistent and performance matches the original (hundreds of
milliseconds, not seconds).

`glpk.js` is imported through the `#glpk` alias mapped in the `imports` field
of `package.json`. It resolves to `glpk.js` in the browser (Vite) and to
`glpk.js/node` when tested with Node (`npm run test:aleph` /
`npm run test:stress`), with no code changes.
