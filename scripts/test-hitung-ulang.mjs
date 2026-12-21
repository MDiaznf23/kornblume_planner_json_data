// Tes "Hitung ulang" dari app: stok mengurangi rencana, dan stok tidak dipakai dua kali.
import fs from 'fs'
import { runPlanner, hitungUlangBeberapa, stokTerpakai } from '../src/lib/planner.js'

const dataDir = new URL('../public/data/', import.meta.url)
const baca = (n) => JSON.parse(fs.readFileSync(new URL(n, dataDir)))
const data = {
  arcanists: baca('arcanists.json'),
  formulas: baca('formulas.json'),
  stages: baca('stages.json'),
  levelUpResources: baca('level_up_resources.json')
}
let gagal = 0
const cek = (ok, pesan) => { console.log(`${ok ? '✓' : '✗'} ${pesan}`); if (!ok) gagal++ }

const aleph = { Id: 10100, currentLevel: 0, goalLevel: 60, currentInsight: 0, goalInsight: 3, currentResonance: 0, goalResonance: 0 }
const dasar = { warehouse: {}, wildernessDailyDust: 0, wildernessDailySharpodonty: 0, ...data }
const satu = async (warehouse) => (await runPlanner({ arcId: aleph.Id, ...aleph, ...dasar, warehouse })).output

const kosong = await satu({})
cek(Array.isArray(kosong.frequency_selected), 'output menyertakan frequency_selected')
cek(kosong.goal && kosong.goal.Id === 10100, 'output menyertakan goal (target)')

// Ambil satu material farming yang dibutuhkan, lalu beri stok penuh untuknya
const kartuFarming = kosong.farming_stages[0]
const matFarming = kartuFarming?.materials?.[0]?.Material
const butuhMat = kosong.total_material_needed[matFarming] || 0
cek(!!matFarming, `ada material farming untuk dites (${matFarming})`)
const gudang = { [matFarming]: Math.max(butuhMat, 999) }
const denganStok = await satu(gudang)
cek(denganStok.total_activity < kosong.total_activity,
  `stok ${matFarming} mengurangi energi (${kosong.total_activity} → ${denganStok.total_activity})`)

// stokTerpakai tidak melebihi isi gudang
const pakai = stokTerpakai(denganStok, data.formulas, gudang)
cek(Object.entries(pakai).every(([m, q]) => q <= gudang[m]), 'stok terpakai tidak melebihi isi gudang')

// Dua karakter sama, satu gudang: yang kedua dapat sisa, jadi butuh energi >= yang pertama
const sedikit = { [matFarming]: Math.max(1, Math.floor(butuhMat / 2)) }
const { hasil, gagal: g2, sisa } = await hitungUlangBeberapa({
  karakter: [{ goal: aleph, frequency_selected: [] }, { goal: aleph, frequency_selected: [] }],
  warehouse: sedikit,
  ...data
})
cek(g2.length === 0 && hasil.length === 2, 'dua karakter dihitung tanpa gagal')
cek(hasil[1].total_activity >= hasil[0].total_activity,
  `karakter kedua tidak memakai stok yang sudah dipakai pertama (${hasil[0].total_activity} ≤ ${hasil[1].total_activity})`)
cek((sisa[matFarming] || 0) <= sedikit[matFarming], 'sisa gudang berkurang, tidak bertambah')

// Id tidak dikenal: dilaporkan gagal, yang lain tetap jalan
const campur = await hitungUlangBeberapa({
  karakter: [{ goal: { ...aleph, Id: 1 } }, { goal: aleph }],
  ...data
})
cek(campur.gagal.length === 1 && campur.hasil.length === 1, 'karakter tak dikenal dilaporkan, sisanya tetap dihitung')

process.exit(gagal ? 1 : 0)
