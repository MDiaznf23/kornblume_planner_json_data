// Translasi 1:1 dari Kornblume

import { DAILY_ACTIVITY } from './constants.js'
import { pythonRound1 } from './utils.js'
import { getTotalMaterialNeeds } from './calculations.js'
import { solveFarmingPlan, processDustSharpo } from './solver.js'

function toCardList(stageDict) {
  return Object.entries(stageDict).map(([stage, info]) => ({
    stage,
    runs: info.runs,
    activity: info.activity,
    days: info.days,
    materials: Object.entries(info.materials).map(([Material, Quantity]) => ({ Material, Quantity }))
  }))
}

export async function runPlanner({
  arcId,
  currentLevel,
  goalLevel,
  currentInsight,
  goalInsight,
  currentResonance,
  goalResonance,
  warehouse,
  wildernessDailyDust,
  wildernessDailySharpodonty,
  arcanists,
  formulas,
  stages,
  levelUpResources,
  frequencySelected = null,
  dailyActivity = DAILY_ACTIVITY
}) {
  const arcInput = {
    Id: arcId,
    currentLevel,
    goalLevel,
    currentInsight,
    goalInsight,
    currentResonance,
    goalResonance
  }

  const { needs, arcInfo } = getTotalMaterialNeeds(arcInput, arcanists, levelUpResources, frequencySelected)

  const { plan, crafting } = await solveFarmingPlan(needs, formulas, stages, warehouse)

  const { otherStageCards, specialCards } = await processDustSharpo(
    plan,
    crafting,
    formulas,
    needs,
    warehouse,
    wildernessDailyDust,
    wildernessDailySharpodonty
  )

  const specialStagesList = toCardList(specialCards)
  const farmingPlanAllList = toCardList(otherStageCards)
  const endsWithAny = (s, suffixes) => suffixes.some((suf) => s.endsWith(suf))
  const insightStagesList = farmingPlanAllList.filter((c) => endsWithAny(c.stage, ['II', 'IV', 'VI']))
  const farmingStagesList = farmingPlanAllList.filter((c) => !endsWithAny(c.stage, ['II', 'IV', 'VI']))

  const totalActivity = [...specialStagesList, ...farmingPlanAllList].reduce((s, c) => s + c.activity, 0)
  // dailyActivity hanya memengaruhi perkiraan total_days (algoritma solver tetap sama dengan Kornblume)
  const totalDays = pythonRound1(totalActivity / dailyActivity)

  const output = {
    arcanist: arcInfo.Name,
    rarity: arcInfo.Rarity,
    goal: arcInput,
    warehouse_used: warehouse,
    wilderness: {
      daily_dust: wildernessDailyDust,
      daily_sharpodonty: wildernessDailySharpodonty,
      note:
        'Produksi dihitung 1x per hari (akumulasi per jam x 24 jam, atau x20 jam ' +
        'kalau Lazy Modo aktif). Default Kornblume kalau semua slot bangunan level 6 ' +
        '& vigor 0%: dust 19440/hari, sharpodonty 8640/hari.'
    },
    total_material_needed: needs,
    crafting,
    total_activity: Math.round(totalActivity),
    total_days: totalDays,
    daily_activity: dailyActivity,
    character: arcInfo.Name,
    // Dipakai app untuk "Hitung ulang" (target yang sama, stok terbaru)
    frequency_selected: frequencySelected || [],
    resource_stages: specialStagesList,
    insight_stages: insightStagesList,
    farming_stages: farmingStagesList
  }

  return { output, arcInfo }
}

// ── Hitung ulang dari app (beberapa karakter, satu gudang) ─────────────────

/**
 * Berapa stok gudang yang benar-benar dipakai rencana [output]: sebagai item jadi
 * maupun bahan crafting. Kebutuhan − produksi (stage + crafting), dibatasi isi gudang.
 * Produksi Wilderness tidak dihitung (aman: sisa stok untuk karakter berikutnya
 * sedikit lebih kecil, bukan lebih besar).
 */
export function stokTerpakai(output, formulas, warehouse) {
  const butuh = {}
  const tambah = (obj, k, v) => (obj[k] = (obj[k] || 0) + v)

  for (const [m, q] of Object.entries(output.total_material_needed || {})) tambah(butuh, m, q)
  const resep = new Map(formulas.map((f) => [f.Name, f]))
  const hasil = {}
  for (const [nama, jumlah] of Object.entries(output.crafting || {})) {
    tambah(hasil, nama, jumlah)
    const f = resep.get(nama)
    if (!f) continue
    f.Material.forEach((m, i) => tambah(butuh, m, (f.Quantity[i] || 0) * jumlah))
  }
  for (const kelompok of ['resource_stages', 'insight_stages', 'farming_stages']) {
    for (const kartu of output[kelompok] || []) {
      for (const { Material, Quantity } of kartu.materials || []) tambah(hasil, Material, Quantity)
    }
  }

  const terpakai = {}
  for (const [m, ada] of Object.entries(warehouse || {})) {
    if (!(ada > 0)) continue
    const kurang = (butuh[m] || 0) - (hasil[m] || 0)
    const pakai = Math.max(0, Math.min(ada, kurang))
    if (pakai > 0) terpakai[m] = pakai
  }
  return terpakai
}

/**
 * Hitung ulang beberapa karakter berurutan (urutan = prioritas) dengan satu gudang.
 * Karakter pertama memakai gudang penuh, berikutnya memakai sisanya, jadi stok tidak
 * pernah dihitung dua kali. Tiap hasil berformat sama dengan runPlanner().
 *
 * karakter: [{ goal: { Id, currentLevel, goalLevel, currentInsight, goalInsight,
 *              currentResonance, goalResonance }, frequency_selected: [] }]
 */
export async function hitungUlangBeberapa({
  karakter,
  warehouse = {},
  wildernessDailyDust = 0,
  wildernessDailySharpodonty = 0,
  arcanists,
  formulas,
  stages,
  levelUpResources,
  dailyActivity = DAILY_ACTIVITY
}) {
  let sisa = { ...warehouse }
  const hasil = []
  const gagal = []
  for (const k of karakter) {
    const g = k.goal || {}
    try {
      const { output } = await runPlanner({
        arcId: g.Id,
        currentLevel: g.currentLevel ?? 0,
        goalLevel: g.goalLevel ?? 0,
        currentInsight: g.currentInsight ?? 0,
        goalInsight: g.goalInsight ?? 0,
        currentResonance: g.currentResonance ?? 0,
        goalResonance: g.goalResonance ?? 0,
        warehouse: sisa,
        wildernessDailyDust,
        wildernessDailySharpodonty,
        arcanists,
        formulas,
        stages,
        levelUpResources,
        frequencySelected: k.frequency_selected || [],
        dailyActivity
      })
      hasil.push(output)
      const pakai = stokTerpakai(output, formulas, sisa)
      const baru = { ...sisa }
      for (const [m, q] of Object.entries(pakai)) baru[m] = Math.max(0, (baru[m] || 0) - q)
      sisa = baru
    } catch (e) {
      gagal.push({ id: g.Id, pesan: e?.message || String(e) })
    }
  }
  return { hasil, gagal, sisa }
}
