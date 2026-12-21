// Dua bahasa: Indonesia (utama) & English.
// Urutan pilihan bahasa: ?lang= di URL (dikirim app) → pilihan tersimpan → bahasa browser.
import { ref, watchEffect } from 'vue'

const KUNCI = 'kornblume_lang'

const kamus = {
  id: {
    subjudul: 'Manifest farming — replika algoritma, data & aset dari proyek Kornblume',
    sumberAsli: 'Sumber asli: windbow27/kornblume ↗',
    memuat: 'Memuat data game…',
    gagalMemuat: 'Gagal memuat data: {pesan}',
    infoArcanist: 'Rarity {rarity} · Afflatus {afflatus} · Insight max {insight}',
    editFrequency: 'Frequency ({n} node)',
    editWarehouse: 'Warehouse ({n} item)',
    menghitung: 'Menghitung…',
    hitung: 'Hitung',
    tambahkanKePlanner: '＋ Tambahkan ke Planner',
    simpanJson: 'Simpan JSON…',
    petunjukApp: 'Pilih arcanist, isi target, tekan <b>Hitung</b>, lalu <b>Tambahkan ke Planner</b>.',
    gagalMenghitung: 'Gagal menghitung: {pesan}',
    totalActivity: 'Total activity',
    totalHari: 'Total hari',
    kosongResource: 'Tidak ada resource stage (Poussiere VI / Mintage Aesthetics VI) yang dibutuhkan.',
    kosongInsight: 'Tidak ada insight stage yang dibutuhkan.',
    kosongFarming: 'Tidak ada farming stage yang dibutuhkan.',
    kosongCrafting: 'Tidak ada item crafting yang dibutuhkan.',
    dikirimKeApp: '✓ {nama} dikirim ke app',
    gagalKirim: 'Gagal mengirim ke app. Tutup lalu buka lagi tab Planner.',
    // ArcanistPicker
    cariArcanist: 'Cari arcanist',
    ketikNama: 'Ketik nama…',
    arcanistSebelumnya: 'Arcanist sebelumnya',
    arcanistBerikutnya: 'Arcanist berikutnya',
    tidakAdaArcanist: 'Tidak ada arcanist cocok.',
    // Dialog
    tutup: 'Tutup',
    reset: 'Reset',
    simpanTutup: 'Simpan & tutup',
    frequencyJudul: 'Frequency (skill grid) — {nama}',
    frequencyKosong: 'Tidak ada data Frequency untuk arcanist ini.',
    warehouseJudul: 'Warehouse — item yang sudah kamu punya',
    cariItem: 'Cari item…',
    tidakAdaItem: 'Tidak ada item cocok.',
    // StageTable
    stageKosong: 'Tidak ada stage di kategori ini.',
    lainnya: '{daftar} +{n} lainnya',
    kolomStage: 'Stage',
    kolomRuns: 'Runs',
    kolomActivity: 'Activity',
    kolomHari: 'Hari',
    kolomMaterial: 'Material',
    // TargetForm
    target: 'Target',
    levelSekarang: 'Level sekarang',
    levelTujuan: 'Level tujuan',
    insightSekarang: 'Insight sekarang',
    insightTujuan: 'Insight tujuan',
    resonanceSekarang: 'Resonance sekarang',
    resonanceTujuan: 'Resonance tujuan',
    wildernessHarian: 'Wilderness · produksi harian',
    dustHari: 'Dust / hari',
    sharpHari: 'Sharpodonty / hari',
    maksLevel: 'maks {level} di insight {insight}',
    gantiBahasa: 'Bahasa',
    halaman: 'Halaman {n} / {total}',
    hitungUlangProses: 'Menghitung ulang rencana dengan stok terbaru…',
    hitungGagal: 'Gagal menghitung ulang. Coba lagi.'
  },
  en: {
    subjudul: 'Manifest farming — a replica of the algorithm, with data & assets from the Kornblume project',
    sumberAsli: 'Original source: windbow27/kornblume ↗',
    memuat: 'Loading game data…',
    gagalMemuat: 'Failed to load data: {pesan}',
    infoArcanist: 'Rarity {rarity} · Afflatus {afflatus} · Max insight {insight}',
    editFrequency: 'Frequency ({n} nodes)',
    editWarehouse: 'Warehouse ({n} items)',
    menghitung: 'Calculating…',
    hitung: 'Calculate',
    tambahkanKePlanner: '＋ Add to Planner',
    simpanJson: 'Save JSON…',
    petunjukApp: 'Pick an arcanist, fill in the target, tap <b>Calculate</b>, then <b>Add to Planner</b>.',
    gagalMenghitung: 'Calculation failed: {pesan}',
    totalActivity: 'Total activity',
    totalHari: 'Total days',
    kosongResource: 'No resource stages (Poussiere VI / Mintage Aesthetics VI) needed.',
    kosongInsight: 'No insight stages needed.',
    kosongFarming: 'No farming stages needed.',
    kosongCrafting: 'No crafting items needed.',
    dikirimKeApp: '✓ {nama} sent to the app',
    gagalKirim: 'Could not send to the app. Close and reopen the Planner tab.',
    cariArcanist: 'Search arcanist',
    ketikNama: 'Type a name…',
    arcanistSebelumnya: 'Previous arcanist',
    arcanistBerikutnya: 'Next arcanist',
    tidakAdaArcanist: 'No matching arcanist.',
    tutup: 'Close',
    reset: 'Reset',
    simpanTutup: 'Save & close',
    frequencyJudul: 'Frequency (skill grid) — {nama}',
    frequencyKosong: 'No Frequency data for this arcanist.',
    warehouseJudul: 'Warehouse — items you already have',
    cariItem: 'Search items…',
    tidakAdaItem: 'No matching item.',
    stageKosong: 'No stages in this category.',
    lainnya: '{daftar} +{n} more',
    kolomStage: 'Stage',
    kolomRuns: 'Runs',
    kolomActivity: 'Activity',
    kolomHari: 'Days',
    kolomMaterial: 'Material',
    target: 'Target',
    levelSekarang: 'Current level',
    levelTujuan: 'Target level',
    insightSekarang: 'Current insight',
    insightTujuan: 'Target insight',
    resonanceSekarang: 'Current resonance',
    resonanceTujuan: 'Target resonance',
    wildernessHarian: 'Wilderness · daily production',
    dustHari: 'Dust / day',
    sharpHari: 'Sharpodonty / day',
    maksLevel: 'max {level} at insight {insight}',
    gantiBahasa: 'Language',
    halaman: 'Page {n} / {total}',
    hitungUlangProses: 'Recalculating the plan with your latest stock…',
    hitungGagal: 'Recalculation failed. Please try again.'
  }
}

function bahasaAwal() {
  try {
    const dariUrl = new URLSearchParams(window.location.search).get('lang')
    if (dariUrl === 'id' || dariUrl === 'en') return dariUrl
    const tersimpan = window.localStorage.getItem(KUNCI)
    if (tersimpan === 'id' || tersimpan === 'en') return tersimpan
  } catch {
    // localStorage bisa tidak tersedia; pakai bahasa browser.
  }
  const nav = (typeof navigator !== 'undefined' && navigator.language) || 'id'
  return nav.toLowerCase().startsWith('id') ? 'id' : 'en'
}

export const bahasa = ref(bahasaAwal())

watchEffect(() => {
  if (typeof document !== 'undefined') document.documentElement.lang = bahasa.value
})

export function aturBahasa(kode) {
  bahasa.value = kode === 'en' ? 'en' : 'id'
  try {
    window.localStorage.setItem(KUNCI, bahasa.value)
  } catch {
    // abaikan
  }
}

/** Ambil teks; `{nama}` diganti dari params. Reaktif terhadap `bahasa`. */
export function t(kunci, params = {}) {
  const teks = kamus[bahasa.value]?.[kunci] ?? kamus.id[kunci] ?? kunci
  return teks.replace(/\{(\w+)\}/g, (_, k) => (params[k] ?? `{${k}}`))
}

export const lokalTanggal = () => (bahasa.value === 'en' ? 'en-GB' : 'id-ID')

// Untuk tes: pastikan kedua kamus punya kunci yang sama.
export const _kamus = kamus
