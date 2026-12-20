#!/usr/bin/env node
// scripts/validate-data.mjs
//
// Pengaman sebelum data baru di-deploy. Dipanggil otomatis di GitHub Actions
// setelah fetch-assets. Kalau gagal, deploy dibatalkan (web tetap pakai data
// lama yang masih jalan) dan GitHub mengirim email "workflow failed".
//
// Yang dicek:
//   1. Semua file JSON ada, bisa di-parse, dan bentuknya sesuai yang dipakai kode.
//   2. Setiap material yang dibutuhkan arcanist bisa didapat (ada di drop stage,
//      formula crafting, atau Dust/Sharpodonty).
//   3. Planner dijalankan untuk SEMUA arcanist yang sudah rilis dengan target
//      maksimal, dan hasilnya harus angka yang wajar (tidak error / NaN).
//
//   node scripts/validate-data.mjs          -> cek semua
//   node scripts/validate-data.mjs --quick  -> lewati langkah 3

import fs from 'fs'
import { runPlanner } from '../src/lib/planner.js'
import { RESONANCE_MATERIALS } from '../src/lib/constants.js'
import { bangunJadwal } from '../src/lib/patchSchedule.js'

const dataDir = new URL('../public/data/', import.meta.url)
const errorSet = new Set()
const warningSet = new Set()
const errors = { push: (m) => errorSet.add(m), get length() { return errorSet.size }, [Symbol.iterator]: () => errorSet.values() }
const warnings = { push: (m) => warningSet.add(m), get length() { return warningSet.size }, slice: (a, b) => [...warningSet].slice(a, b) }

function load(name) {
  try {
    return JSON.parse(fs.readFileSync(new URL(name, dataDir), 'utf-8'))
  } catch (e) {
    errors.push(`${name}: tidak bisa dibaca (${e.message})`)
    return null
  }
}

const arcanists = load('arcanists.json')
const items = load('items.json')
const formulas = load('formulas.json')
const stages = load('stages.json')
const levelUpResources = load('level_up_resources.json')

function bail() {
  console.error('\n❌ VALIDASI GAGAL')
  for (const e of errors) console.error('  - ' + e)
  process.exit(1)
}
if (errors.length) bail()

// ── 1. Bentuk data ───────────────────────────────────────────────────────────

const need = (cond, msg) => cond || errors.push(msg)

need(Array.isArray(arcanists) && arcanists.length > 50, `arcanists.json: jumlah tidak wajar (${arcanists?.length})`)
need(Array.isArray(items) && items.length > 50, `items.json: jumlah tidak wajar (${items?.length})`)
need(Array.isArray(formulas) && formulas.length > 10, `formulas.json: jumlah tidak wajar (${formulas?.length})`)
need(stages && typeof stages === 'object' && Object.keys(stages).length > 20, 'stages.json: jumlah stage tidak wajar')
need(Array.isArray(levelUpResources) && levelUpResources.length > 0, 'level_up_resources.json kosong')
if (errors.length) bail()

for (const a of arcanists) {
  for (const k of ['Id', 'Name', 'Rarity', 'Insight', 'Resonance']) {
    if (a[k] === undefined) errors.push(`arcanist ${a.Name ?? a.Id}: field "${k}" hilang`)
  }
  for (const grp of ['Insight', 'Resonance', 'Frequency']) {
    for (const lv of a[grp] || []) {
      if (!Array.isArray(lv.Material) || !Array.isArray(lv.Quantity) || lv.Material.length !== lv.Quantity.length) {
        errors.push(`arcanist ${a.Name}: ${grp} Id ${lv.Id} Material/Quantity tidak sejajar`)
      }
    }
  }
}
for (const f of formulas) {
  if (!f.Name || !Array.isArray(f.Material) || f.Material.length !== f.Quantity?.length) {
    errors.push(`formula ${f.Name ?? f.Id}: bentuk tidak valid`)
  }
}
for (const [key, s] of Object.entries(stages)) {
  if (typeof s.cost !== 'number' || typeof s.count !== 'number' || typeof s.drops !== 'object') {
    errors.push(`stage ${key}: field cost/count/drops tidak valid`)
  }
}
if (errors.length) bail()

// ── 1b. Jadwal patch ─────────────────────────────────────────────────────────

const patches = load('patches.json')
if (patches) {
  const tgl = Object.values(patches.terkonfirmasi ?? {})
  need(tgl.length > 0, 'patches.json: "terkonfirmasi" kosong')
  for (const [v, t] of Object.entries(patches.terkonfirmasi ?? {})) {
    need(/^\d{1,2}\.\d$/.test(v), `patches.json: versi "${v}" tidak valid (contoh: "4.1")`)
    need(/^\d{4}-\d{2}-\d{2}$/.test(t) && !Number.isNaN(Date.parse(t)), `patches.json: tanggal "${t}" untuk ${v} tidak valid (format YYYY-MM-DD)`)
  }
  need(Number.isInteger(patches.durasi_hari) && patches.durasi_hari > 0, 'patches.json: durasi_hari tidak valid')
  need(Number.isInteger(patches.phase2_hari_ke) && patches.phase2_hari_ke > 0, 'patches.json: phase2_hari_ke tidak valid')
  if (!errors.length) {
    const jadwal = bangunJadwal(patches)
    const versi = jadwal.map((p) => p.versi)
    need(new Set(versi).size === versi.length, `patches.json: ada versi dobel di jadwal (${versi.join(', ')}). Cek urutan tanggal & nomor versi.`)
  }
}
if (errors.length) bail()

// ── 2. Semua material bisa didapat ───────────────────────────────────────────

// Material resonance didapat dari stage khusus & memang dilewati solver
const obtainable = new Set(['Dust', 'Sharpodonty', ...RESONANCE_MATERIALS])
for (const s of Object.values(stages)) for (const m of Object.keys(s.drops)) obtainable.add(m)
// formula bisa berantai, jadi ulangi sampai stabil
let grew = true
const formulaByName = new Map(formulas.map((f) => [f.Name, f]))
while (grew) {
  grew = false
  for (const f of formulas) {
    if (!obtainable.has(f.Name) && f.Material.every((m) => obtainable.has(m))) {
      obtainable.add(f.Name)
      grew = true
    }
  }
}

const released = arcanists.filter((a) => a.IsReleased)
for (const a of released) {
  for (const grp of ['Insight', 'Resonance', 'Frequency']) {
    for (const lv of a[grp] || []) {
      for (const m of lv.Material) {
        if (!obtainable.has(m)) {
          const msg = `arcanist ${a.Name}: material "${m}" (${grp}) tidak ada di stage drop maupun formula`
          // material event/limited yang memang tidak bisa di-farm cukup jadi warning
          if (formulaByName.has(m)) errors.push(msg)
          else warnings.push(msg)
        }
      }
    }
  }
}
if (errors.length) bail()

// ── 3. Jalankan planner untuk semua arcanist rilis ──────────────────────────

if (!process.argv.includes('--quick')) {
  const t0 = Date.now()
  let ok = 0
  for (const a of released) {
    const goalInsight = Math.max(0, ...a.Insight.map((x) => x.Id))
    const lvInfo = levelUpResources.find((c) => c.Rarity.includes(a.Rarity) && c.Insight === goalInsight)
    const goalLevel = lvInfo ? Math.max(...Object.keys(lvInfo.Levels).map(Number)) : 1
    const goalResonance = Math.max(0, ...a.Resonance.map((x) => x.Id))

    try {
      const { output } = await runPlanner({
        arcId: a.Id,
        currentLevel: 0,
        goalLevel,
        currentInsight: 0,
        goalInsight,
        currentResonance: 0,
        goalResonance,
        warehouse: {},
        wildernessDailyDust: 0,
        wildernessDailySharpodonty: 0,
        arcanists,
        formulas,
        stages,
        levelUpResources,
        frequencySelected: []
      })
      const ta = output.total_activity
      if (!Number.isFinite(ta) || ta < 0) {
        errors.push(`planner ${a.Name}: total_activity tidak valid (${ta})`)
      } else if (ta === 0) {
        warnings.push(`planner ${a.Name}: total_activity 0 untuk target maksimal`)
        ok++
      } else {
        for (const c of [...output.resource_stages, ...output.insight_stages, ...output.farming_stages]) {
          if (!Number.isFinite(c.runs) || c.runs < 0) errors.push(`planner ${a.Name}: runs stage ${c.stage} tidak valid`)
        }
        ok++
      }
    } catch (e) {
      errors.push(`planner ${a.Name}: error (${e.message})`)
    }
  }
  console.log(`planner: ${ok}/${released.length} arcanist OK dalam ${Date.now() - t0} ms`)
}

// ── hasil ────────────────────────────────────────────────────────────────────

if (warnings.length) {
  console.warn(`\n⚠️  ${warnings.length} peringatan (tidak menghentikan deploy):`)
  for (const w of warnings.slice(0, 30)) console.warn('  - ' + w)
  if (warnings.length > 30) console.warn(`  ... dan ${warnings.length - 30} lagi`)
}
if (errors.length) bail()

console.log(
  `\n✅ VALIDASI LOLOS — ${arcanists.length} arcanist (${released.length} rilis), ` +
    `${items.length} item, ${formulas.length} formula, ${Object.keys(stages).length} stage`
)
