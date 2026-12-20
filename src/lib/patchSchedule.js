// Jadwal patch Reverse: 1999 dari public/data/patches.json.
//
// Logika yang SAMA persis dengan lib/logic/patch_schedule.dart di app, supaya
// web (pengecek berita Steam) dan app menghitung tanggal yang sama.
//
// Aturan:
//   - Setiap entri 'terkonfirmasi' adalah awal patch yang pasti.
//   - Dari situ patch berikutnya dihitung tiap `durasi_hari`, sampai bertemu
//     entri terkonfirmasi berikutnya (yang selalu menang).
//   - Nomor versi perkiraan: minor + 1 (x.9 -> (x+1).0). Hanya label.

const HARI = 24 * 60 * 60 * 1000

export function parseTanggal(s) {
  const [y, m, d] = s.split('-').map(Number)
  return Date.UTC(y, m - 1, d)
}

export function formatTanggal(t) {
  return new Date(t).toISOString().slice(0, 10)
}

export function versiBerikutnya(v) {
  const [maj, min] = v.split('.').map(Number)
  return min >= 9 ? `${maj + 1}.0` : `${maj}.${min + 1}`
}

/**
 * @returns {Array<{versi, mulai, phase2, akhir, perkiraan}>} tanggal dalam ms UTC;
 *   `akhir` = hari patch berikutnya dimulai (eksklusif).
 */
export function bangunJadwal(cfg, jumlahKeDepan = 12) {
  const durasi = cfg.durasi_hari ?? 42
  const phase2 = cfg.phase2_hari_ke ?? 21
  const entri = Object.entries(cfg.terkonfirmasi ?? {})
    .map(([versi, tgl]) => ({ versi, mulai: parseTanggal(tgl) }))
    .sort((a, b) => a.mulai - b.mulai)

  const daftar = []
  entri.forEach((e, i) => {
    const adaBerikut = i + 1 < entri.length
    // Jumlah patch di antara dua tanggal terkonfirmasi dibulatkan; patch
    // terakhir menyerap sisa hari (patch diperpanjang / dipersingkat).
    const jumlah = adaBerikut ? jumlahPatchAntara(e, entri[i + 1], durasi) : jumlahKeDepan
    let mulai = e.mulai
    let versi = e.versi
    for (let k = 0; k < jumlah; k++) {
      const terakhir = adaBerikut && k === jumlah - 1
      const akhir = terakhir ? entri[i + 1].mulai : mulai + durasi * HARI
      const p2 = mulai + phase2 * HARI
      daftar.push({ versi, mulai, phase2: p2 < akhir ? p2 : null, akhir, perkiraan: k > 0 })
      mulai = akhir
      versi = versiBerikutnya(versi)
    }
  })
  return daftar
}

/**
 * Berapa patch dari entri `a` sampai sebelum entri `b`. Pakai nomor versi kalau
 * berurutan (3.8 -> 4.0 = 2 patch, berapa pun jaraknya); kalau tidak, bulatkan
 * dari jumlah hari.
 */
function jumlahPatchAntara(a, b, durasi) {
  let v = a.versi
  for (let k = 1; k <= 4; k++) {
    v = versiBerikutnya(v)
    if (v === b.versi) return k
  }
  return Math.max(1, Math.round((b.mulai - a.mulai) / (durasi * HARI)))
}

export function patchPada(jadwal, t) {
  return jadwal.find((p) => p.mulai <= t && t < p.akhir) ?? null
}
