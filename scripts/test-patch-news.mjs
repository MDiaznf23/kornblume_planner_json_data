#!/usr/bin/env node
// Tes pengecek jadwal patch dengan contoh pengumuman buatan.
//   node scripts/test-patch-news.mjs
import assert from 'assert/strict'
import fs from 'fs'
import { bangunJadwal, patchPada, parseTanggal, formatTanggal } from '../src/lib/patchSchedule.js'
import { cariVersi, cariTanggal, analisis, bersihkan } from './check-patch-news.mjs'

const cfg = JSON.parse(fs.readFileSync(new URL('../public/data/patches.json', import.meta.url)))
const unix = (s) => parseTanggal(s) / 1000
let n = 0
const tes = (nama, fn) => { fn(); n++; console.log('✓', nama) }

tes('jadwal: 3.9 & 4.1 diperkirakan, 4.0 terkonfirmasi', () => {
  const j = bangunJadwal(cfg)
  const v = Object.fromEntries(j.map((p) => [p.versi, p]))
  assert.equal(formatTanggal(v['3.9'].mulai), '2026-11-05')
  assert.equal(v['3.9'].perkiraan, true)
  assert.equal(formatTanggal(v['4.0'].mulai), '2026-12-17')
  assert.equal(formatTanggal(v['4.0'].phase2), '2027-01-07')
  assert.equal(formatTanggal(v['4.0'].akhir), '2027-01-28')
  assert.equal(v['4.0'].perkiraan, false)
  assert.equal(formatTanggal(v['4.1'].mulai), '2027-01-28')
  assert.equal(formatTanggal(patchPada(j, parseTanggal('2026-12-20')).mulai), '2026-12-17')
})

tes('jadwal: koreksi 1 baris menggeser semua patch sesudahnya', () => {
  const c = { ...cfg, terkonfirmasi: { ...cfg.terkonfirmasi, '4.1': '2027-02-04' } }
  const v = Object.fromEntries(bangunJadwal(c).map((p) => [p.versi, p]))
  assert.equal(formatTanggal(v['4.0'].akhir), '2027-02-04', '4.0 diperpanjang')
  assert.equal(formatTanggal(v['4.2'].mulai), '2027-03-18')
})

tes('jadwal: 3.9 tertunda jauh tetap satu patch (pakai nomor versi)', () => {
  const c = { ...cfg, terkonfirmasi: { ...cfg.terkonfirmasi, '3.9': '2026-12-01' } }
  const j = bangunJadwal(c)
  assert.equal(j.filter((p) => p.versi === '3.9').length, 1)
  assert.equal(formatTanggal(j.find((p) => p.versi === '3.8').akhir), '2026-12-01')
  assert.equal(formatTanggal(j.find((p) => p.versi === '3.9').akhir), '2026-12-17')
})

tes('versi x.9 -> (x+1).0', () => {
  const c = { ...cfg, terkonfirmasi: { '4.9': '2027-12-01' } }
  assert.equal(bangunJadwal(c)[1].versi, '5.0')
})

tes('cariVersi: berbagai gaya judul', () => {
  assert.deepEqual(cariVersi('Reverse: 1999 v4.0 "Pa gur yv y porthaur?" Launches December 17'), { versi: '4.0', phase2: false })
  assert.deepEqual(cariVersi('Version 4.1 Phase II Update Notice'), { versi: '4.1', phase2: true })
  assert.deepEqual(cariVersi('[Notice] 4.2 Update Maintenance'), { versi: '4.2', phase2: false })
  assert.equal(cariVersi('Reverse: 1999 Fan Creation Event Winners'), null)
  assert.equal(cariVersi('Reverse: 1999 x Assassin Creed'), null, '"Reverse" bukan v-prefix')
})

tes('cariTanggal: format ISO, "December 17", "17 December", tahun berganti', () => {
  const terbit = parseTanggal('2026-12-05')
  assert.equal(formatTanggal(cariTanggal('Maintenance on 2026/12/17 05:00 (UTC-5)', terbit)), '2026-12-17')
  assert.equal(formatTanggal(cariTanggal('launches December 17th on PC and mobile', terbit)), '2026-12-17')
  assert.equal(formatTanggal(cariTanggal('arrives on 17 Dec', terbit)), '2026-12-17')
  assert.equal(formatTanggal(cariTanggal('Phase 2 starts January 7', terbit)), '2027-01-07', 'tahun depan')
  assert.equal(cariTanggal('The story of 1999 began on March 3', terbit), null, 'tanggal terlalu jauh diabaikan')
})

tes('bersihkan BBCode/HTML Steam', () => {
  assert.equal(bersihkan('[h1]Version 4.0[/h1]<br>Hello&nbsp;world'), 'Version 4.0 Hello world')
})

const sekarang = parseTanggal('2026-12-20')
tes('analisis: berita cocok -> tidak ada selisih', () => {
  const r = analisis(cfg, [{ title: 'v4.0 Launches December 17', contents: '', date: unix('2026-12-05') }], sekarang)
  assert.deepEqual(r.selisih, [])
  assert.deepEqual(r.konfirmasi, [], '4.0 sudah terkonfirmasi')
})

tes('analisis: 3.9 yang tadinya perkiraan jadi terkonfirmasi', () => {
  const r = analisis(cfg, [{ title: 'Version 3.9 Update', contents: 'Maintenance on 2026-11-05', date: unix('2026-11-01') }], sekarang)
  assert.deepEqual(r.konfirmasi, [{ versi: '3.9', tanggal: '2026-11-05' }])
  assert.deepEqual(r.selisih, [])
})

tes('analisis: jadwal bergeser -> selisih dilaporkan, tidak dikonfirmasi', () => {
  const r = analisis(cfg, [{ title: 'v4.1 Arrives February 4', contents: '', date: unix('2027-01-20') }], parseTanggal('2027-01-21'))
  assert.equal(r.konfirmasi.length, 0)
  assert.equal(r.selisih.length, 1)
  assert.match(r.selisih[0], /"4\.1": "2027-02-04"/)
})

tes('analisis: phase 2 cocok / tidak cocok', () => {
  const ok = analisis(cfg, [{ title: 'Version 4.0 Phase II Notice', contents: 'from January 7', date: unix('2027-01-03') }], parseTanggal('2027-01-04'))
  assert.deepEqual(ok.selisih, [])
  const beda = analisis(cfg, [{ title: 'Version 4.0 Phase II Notice', contents: 'from January 10', date: unix('2027-01-03') }], parseTanggal('2027-01-04'))
  assert.equal(beda.selisih.length, 1)
})

tes('analisis: berita lama, berita tanpa versi, dan abaikan_berita dilewati', () => {
  const items = [
    { title: 'v3.0 Launch', contents: 'March 1', date: unix('2026-02-20') },
    { title: 'Community Fan Art Contest', contents: 'December 25', date: unix('2026-12-10') },
    { title: 'v4.1 Arrives February 4', contents: '', date: unix('2027-01-20') }
  ]
  const r = analisis({ ...cfg, abaikan_berita: ['v4.1 Arrives February 4'] }, items, parseTanggal('2027-01-21'))
  assert.deepEqual(r.selisih, [])
})

console.log(`\n${n} tes lolos`)
