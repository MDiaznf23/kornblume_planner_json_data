// Jembatan ke app Android "RE:1999 Planner".
//
// App membuka web ini di dalam WebView dengan URL:
//   https://.../kornblume_planner_json_data/?app=1&energi=230
// dan menyediakan channel JavaScript bernama `R1999App`.
//
// Kalau dibuka biasa di browser, semua ini tidak aktif dan web berjalan seperti biasa.

const params = new URLSearchParams(window.location.search)

/** true kalau web dibuka dari dalam app. */
export const inApp = params.has('app')

/**
 * Mode "Hitung ulang": app membuka web dengan ?app=1&hitung=1, menunggu pesan
 * {jenis:'siap'}, lalu memanggil window.R1999Hitung(json). Web membalas
 * {jenis:'hasilHitung', hasil, gagal} atau {jenis:'gagalHitung', pesan}.
 */
export const modeHitung = inApp && params.has('hitung')

/** Energi harian pengguna dari app (null kalau tidak ada). */
export const appEnergi = (() => {
  const n = Number(params.get('energi'))
  return Number.isFinite(n) && n > 0 ? Math.round(n) : null
})()

/** Kirim hasil planner ke app. Mengembalikan false kalau channel tidak tersedia. */
export function kirimKeApp(output) {
  const channel = window.R1999App
  if (!channel || typeof channel.postMessage !== 'function') return false
  channel.postMessage(JSON.stringify(output))
  return true
}
