#!/usr/bin/env node
// scripts/check-patch-news.mjs
//
// "Sensor" jadwal patch: membaca pengumuman resmi Reverse: 1999 di Steam lalu
// membandingkannya dengan public/data/patches.json.
//
//   - Tanggal di berita COCOK dengan perkiraan  -> dicatat sebagai terkonfirmasi
//     (dengan --tulis), tidak ada yang berubah selain label "perkiraan" hilang.
//   - Tanggal BEDA                              -> TIDAK mengubah apa pun, hanya
//     melapor. Di GitHub Actions ini membuat job "Peringatan jadwal patch"
//     gagal, sehingga kamu dapat email. Koreksi 1 baris di patches.json.
//   - Steam tidak bisa diakses                  -> hanya peringatan, tidak gagal.
//
//   node scripts/check-patch-news.mjs           -> cek saja
//   node scripts/check-patch-news.mjs --tulis   -> cek + simpan konfirmasi
//
// Berita yang salah ditafsirkan bisa diabaikan dengan menambahkan judulnya ke
// "abaikan_berita" di patches.json.

import fs from 'fs'
import path from 'path'
import { fileURLToPath } from 'url'
import { bangunJadwal, parseTanggal, formatTanggal } from '../src/lib/patchSchedule.js'

const APPID = 3092660 // Reverse: 1999 di Steam
const URL_BERITA =
  `https://api.steampowered.com/ISteamNews/GetNewsForApp/v2/?appid=${APPID}` +
  '&count=40&maxlength=3000&feeds=steam_community_announcements'
const HARI = 24 * 60 * 60 * 1000

const BULAN = {
  jan: 0, feb: 1, mar: 2, apr: 3, may: 4, jun: 5,
  jul: 6, aug: 7, sep: 8, oct: 9, nov: 10, dec: 11
}
const RE_BULAN =
  '(Jan(?:uary)?|Feb(?:ruary)?|Mar(?:ch)?|Apr(?:il)?|May|June?|July?|Aug(?:ust)?|Sep(?:t(?:ember)?)?|Oct(?:ober)?|Nov(?:ember)?|Dec(?:ember)?)'

// ── parsing (diekspor untuk tes) ─────────────────────────────────────────────

export function bersihkan(teks = '') {
  return teks
    .replace(/\[\/?[^\]]{1,40}\]/g, ' ') // BBCode Steam
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
}

/** Cari nomor versi di judul. null kalau tidak ada. */
export function cariVersi(judul) {
  const m =
    judul.match(/(?:^|[^\w.])(?:v|ver\.?\s*|version\s*)(\d{1,2})\.(\d)(?![\d.])/i) ??
    judul.match(/(?:^|[^\w.])(\d{1,2})\.(\d)\s+(?:update|patch|version)\b/i)
  if (!m) return null
  return { versi: `${Number(m[1])}.${Number(m[2])}`, phase2: /phase\s*(?:2|ii|two)\b/i.test(judul) }
}

/**
 * Tanggal pertama di teks yang masuk akal untuk berita yang terbit pada
 * `terbit` (antara 20 hari sebelum dan 60 hari sesudah). Hasil: ms UTC.
 */
export function cariTanggal(teks, terbit) {
  const kandidat = []
  const tambah = (idx, y, m, d) => kandidat.push({ idx, y, m, d })

  for (const x of teks.matchAll(/\b(20\d{2})[-/.](\d{1,2})[-/.](\d{1,2})\b/g)) {
    tambah(x.index, Number(x[1]), Number(x[2]) - 1, Number(x[3]))
  }
  for (const x of teks.matchAll(new RegExp(`\\b${RE_BULAN}\\.?\\s+(\\d{1,2})(?:st|nd|rd|th)?\\b(?:,?\\s*(20\\d{2}))?`, 'gi'))) {
    tambah(x.index, x[3] ? Number(x[3]) : null, BULAN[x[1].slice(0, 3).toLowerCase()], Number(x[2]))
  }
  for (const x of teks.matchAll(new RegExp(`\\b(\\d{1,2})(?:st|nd|rd|th)?\\s+${RE_BULAN}\\b(?:,?\\s*(20\\d{2}))?`, 'gi'))) {
    tambah(x.index, x[3] ? Number(x[3]) : null, BULAN[x[2].slice(0, 3).toLowerCase()], Number(x[1]))
  }
  kandidat.sort((a, b) => a.idx - b.idx)

  const tahunTerbit = new Date(terbit).getUTCFullYear()
  for (const k of kandidat) {
    if (k.d < 1 || k.d > 31 || k.m < 0 || k.m > 11) continue
    let t = Date.UTC(k.y ?? tahunTerbit, k.m, k.d)
    if (k.y == null && t < terbit - 20 * HARI) t = Date.UTC(tahunTerbit + 1, k.m, k.d)
    if (t >= terbit - 20 * HARI && t <= terbit + 60 * HARI) return t
  }
  return null
}

/**
 * Bandingkan berita dengan jadwal.
 * @param items [{title, contents, date(unix detik)}]
 * @returns {{konfirmasi: [{versi, tanggal}], selisih: string[], dicek: number}}
 */
export function analisis(cfg, items, sekarang = Date.now()) {
  const jadwal = bangunJadwal(cfg)
  const abaikan = new Set(cfg.abaikan_berita ?? [])
  const konfirmasi = []
  const selisih = []
  let dicek = 0
  if (!jadwal.length) return { konfirmasi, selisih, dicek }

  for (const item of items) {
    const judul = bersihkan(item.title)
    const terbit = (item.date ?? 0) * 1000
    if (abaikan.has(judul) || terbit < sekarang - 120 * HARI) continue
    const v = cariVersi(judul)
    if (!v) continue
    const tgl = cariTanggal(`${judul} ${bersihkan(item.contents).slice(0, 1500)}`, terbit)
    if (tgl == null || tgl < jadwal[0].mulai) continue
    dicek++

    const patchVersi = jadwal.find((p) => p.versi === v.versi)
    const label = `Berita Steam "${judul}" (terbit ${formatTanggal(terbit)})`

    if (v.phase2) {
      if (patchVersi?.phase2 === tgl) continue
      selisih.push(`${label}: Phase 2 versi ${v.versi} disebut ${formatTanggal(tgl)}, ` +
        `jadwal memperkirakan ${patchVersi?.phase2 ? formatTanggal(patchVersi.phase2) : '(tidak ada)'}.`)
      continue
    }

    if (patchVersi?.mulai === tgl) {
      if (patchVersi.perkiraan) konfirmasi.push({ versi: v.versi, tanggal: formatTanggal(tgl) })
      continue
    }
    // Tanggal cocok dengan suatu patch tapi nomor versinya beda -> cukup ganti label
    const samaTanggal = jadwal.find((p) => p.mulai === tgl)
    if (samaTanggal && !(cfg.terkonfirmasi ?? {})[samaTanggal.versi]) {
      konfirmasi.push({ versi: v.versi, tanggal: formatTanggal(tgl) })
      continue
    }
    selisih.push(`${label}: versi ${v.versi} mulai ${formatTanggal(tgl)}, ` +
      `jadwal memperkirakan ${patchVersi ? formatTanggal(patchVersi.mulai) : '(versi ini tidak ada di jadwal)'}. ` +
      `Kalau berita benar, ubah "terkonfirmasi" di public/data/patches.json: "${v.versi}": "${formatTanggal(tgl)}".`)
  }
  return { konfirmasi, selisih, dicek }
}

// ── main ─────────────────────────────────────────────────────────────────────

function output(nama, nilai) {
  if (!process.env.GITHUB_OUTPUT) return
  const pembatas = `EOF_${Math.random().toString(36).slice(2)}`
  fs.appendFileSync(process.env.GITHUB_OUTPUT, `${nama}<<${pembatas}\n${nilai}\n${pembatas}\n`)
}

function ringkasan(teks) {
  console.log(teks)
  if (process.env.GITHUB_STEP_SUMMARY) fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY, teks + '\n')
}

async function main() {
  const file = new URL('../public/data/patches.json', import.meta.url)
  const cfg = JSON.parse(fs.readFileSync(file, 'utf-8'))

  let items
  try {
    const res = await fetch(URL_BERITA, { signal: AbortSignal.timeout(20000) })
    if (!res.ok) throw new Error(`HTTP ${res.status}`)
    items = (await res.json())?.appnews?.newsitems ?? []
  } catch (e) {
    ringkasan(`## Jadwal patch\n- ⚠️ Berita Steam tidak bisa diambil (${e.message}). Dicek lagi besok.`)
    output('selisih', 'false')
    return
  }

  const { konfirmasi, selisih, dicek } = analisis(cfg, items)
  const lines = ['## Jadwal patch', `- Berita Steam dibaca: ${items.length}, menyebut versi + tanggal: ${dicek}`]

  if (konfirmasi.length && process.argv.includes('--tulis')) {
    for (const k of konfirmasi) cfg.terkonfirmasi[k.versi] = k.tanggal
    cfg.terkonfirmasi = Object.fromEntries(
      Object.entries(cfg.terkonfirmasi).sort((a, b) => parseTanggal(a[1]) - parseTanggal(b[1]))
    )
    fs.writeFileSync(file, JSON.stringify(cfg, null, 2) + '\n')
  }
  for (const k of konfirmasi) lines.push(`- ✅ Terkonfirmasi dari berita: versi ${k.versi} mulai ${k.tanggal}`)
  for (const s of selisih) lines.push(`- ❌ ${s}`)
  if (!konfirmasi.length && !selisih.length) lines.push('- Jadwal sesuai berita terbaru.')
  ringkasan(lines.join('\n'))

  output('selisih', selisih.length ? 'true' : 'false')
  output('pesan', selisih.join('\n'))
}

if (process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1])) {
  main().catch((e) => {
    // Pengecek jadwal tidak boleh menggagalkan update data
    ringkasan(`## Jadwal patch\n- ⚠️ Pengecekan gagal: ${e.message}`)
    output('selisih', 'false')
  })
}
