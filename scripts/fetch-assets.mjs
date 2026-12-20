#!/usr/bin/env node
// scripts/fetch-assets.mjs
//
// Refresh data & icon dari repo Kornblume (windbow27/kornblume).
// Dijalankan otomatis tiap hari oleh GitHub Actions (.github/workflows/deploy.yml),
// tapi tetap bisa dijalankan manual:
//
//   node scripts/fetch-assets.mjs            -> semua (data + semua icon)
//   node scripts/fetch-assets.mjs data       -> cuma file JSON
//   node scripts/fetch-assets.mjs images     -> cuma icon
//
// Yang dilakukan:
//   1. Deteksi otomatis file stage terbaru (stagesX_Y_greedy.json) lewat GitHub API,
//      jadi kalau Kornblume ganti ke stages3_4_greedy.json kita ikut otomatis.
//      Disimpan lokal dengan nama tetap: public/data/stages.json
//   2. Icon dibandingkan pakai git SHA: icon baru didownload, icon yang diganti
//      di Kornblume ikut diupdate, yang sama di-skip.
//   3. Menulis public/data/meta.json (sumber, commit Kornblume, tanggal update)
//      yang ditampilkan di footer web.
//   4. Menulis ringkasan perubahan ke $GITHUB_STEP_SUMMARY kalau jalan di Actions.
//
// Kalau GitHub API tidak bisa diakses (misal rate limit tanpa token), script
// tetap jalan dengan mode fallback: nama stage terakhir yang diketahui + icon
// yang sudah ada di-skip.
//
// Set GITHUB_TOKEN (otomatis ada di Actions) supaya tidak kena rate limit API.
//
// Catatan: level_up_resources.json di-embed di source Kornblume (bukan file
// data), jadi tetap manual. Jarang sekali berubah.

import fs from 'fs'
import path from 'path'
import crypto from 'crypto'
import { fileURLToPath } from 'url'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const ROOT = path.resolve(__dirname, '..')
const DATA_DIR = path.join(ROOT, 'public', 'data')
const IMG_DIR = path.join(ROOT, 'public', 'images')

const REPO = 'windbow27/kornblume'
const BRANCH = 'main'
const RAW = `https://raw.githubusercontent.com/${REPO}/${BRANCH}`
const API = `https://api.github.com/repos/${REPO}`
const FALLBACK_STAGE_FILE = 'stages3_3_greedy.json'
const STAGE_RE = /^stages(\d+)_(\d+)(?:_(\d+))?_greedy\.json$/

const report = { data: [], images: { added: [], updated: [], failed: [] }, notes: [] }

// ── helpers ──────────────────────────────────────────────────────────────────

function apiHeaders() {
  const h = { Accept: 'application/vnd.github+json', 'User-Agent': 'kornblume-web-refresh' }
  if (process.env.GITHUB_TOKEN) h.Authorization = `Bearer ${process.env.GITHUB_TOKEN}`
  return h
}

async function api(pathname) {
  let res = await fetch(`${API}${pathname}`, { headers: apiHeaders() })
  if (res.status === 401 && process.env.GITHUB_TOKEN) {
    // token tidak valid -> coba tanpa token (repo Kornblume publik)
    const h = apiHeaders()
    delete h.Authorization
    res = await fetch(`${API}${pathname}`, { headers: h })
  }
  if (!res.ok) throw new Error(`GitHub API ${res.status} ${res.statusText} — ${pathname}`)
  return res.json()
}

async function fetchBuffer(url, tries = 3) {
  let lastErr
  for (let i = 0; i < tries; i++) {
    try {
      const res = await fetch(url)
      if (res.status === 404) throw Object.assign(new Error(`404 — ${url}`), { fatal: true })
      if (!res.ok) throw new Error(`${res.status} ${res.statusText} — ${url}`)
      return Buffer.from(await res.arrayBuffer())
    } catch (e) {
      lastErr = e
      if (e.fatal) break
      await new Promise((r) => setTimeout(r, 1000 * (i + 1)))
    }
  }
  throw lastErr
}

// SHA yang sama persis dengan yang dipakai git untuk blob
function gitBlobSha(buf) {
  return crypto.createHash('sha1').update(`blob ${buf.length}\0`).update(buf).digest('hex')
}

function writeIfChanged(dest, buf) {
  if (fs.existsSync(dest) && fs.readFileSync(dest).equals(buf)) return false
  fs.mkdirSync(path.dirname(dest), { recursive: true })
  fs.writeFileSync(dest, buf)
  return true
}

function pickLatestStageFile(names) {
  const parsed = names
    .map((n) => {
      const m = n.match(STAGE_RE)
      return m ? { name: n, v: [Number(m[1]), Number(m[2]), Number(m[3] || 0)] } : null
    })
    .filter(Boolean)
  parsed.sort((a, b) => b.v[0] - a.v[0] || b.v[1] - a.v[1] || b.v[2] - a.v[2])
  return parsed[0]?.name
}

// ── upstream info (1x panggil API untuk seluruh tree) ───────────────────────

async function getUpstream() {
  try {
    const commit = await api(`/commits/${BRANCH}`)
    const tree = await api(`/git/trees/${commit.sha}?recursive=1`)
    if (tree.truncated) report.notes.push('Tree GitHub terpotong (truncated); sebagian icon mungkin tidak dicek.')
    const files = new Map()
    for (const t of tree.tree) if (t.type === 'blob') files.set(t.path, t.sha)
    return {
      ok: true,
      sha: commit.sha,
      date: commit.commit?.committer?.date,
      message: (commit.commit?.message || '').split('\n')[0],
      files
    }
  } catch (e) {
    console.warn(`[api] ${e.message}`)
    console.warn('[api] Mode fallback: tanpa deteksi stage & tanpa cek icon yang berubah.')
    report.notes.push(`GitHub API tidak bisa diakses (${e.message}); jalan di mode fallback.`)
    return { ok: false, files: new Map() }
  }
}

// ── data ─────────────────────────────────────────────────────────────────────

async function refreshData(up) {
  let stageFile = FALLBACK_STAGE_FILE
  if (up.ok) {
    const names = [...up.files.keys()]
      .filter((p) => p.startsWith('public/data/'))
      .map((p) => p.slice('public/data/'.length))
    stageFile = pickLatestStageFile(names) || FALLBACK_STAGE_FILE
  }
  console.log(`[data] stage file upstream: ${stageFile}`)

  const files = [
    ['arcanists.json', 'arcanists.json'],
    ['items.json', 'items.json'],
    ['formulas.json', 'formulas.json'],
    [stageFile, 'stages.json']
  ]
  for (const [remote, local] of files) {
    const buf = await fetchBuffer(`${RAW}/public/data/${remote}`)
    JSON.parse(buf.toString('utf-8')) // pastikan JSON valid sebelum menimpa
    const changed = writeIfChanged(path.join(DATA_DIR, local), buf)
    console.log(`[data] ${local}: ${changed ? 'DIPERBARUI' : 'sama'}`)
    if (changed) report.data.push(local)
  }
  return stageFile
}

// ── images ───────────────────────────────────────────────────────────────────

function imageTargets() {
  const read = (f) => JSON.parse(fs.readFileSync(path.join(DATA_DIR, f), 'utf-8'))
  const arcanists = read('arcanists.json')
  const items = read('items.json')
  const targets = []
  for (const a of arcanists) {
    targets.push({ remote: `public/images/arcanists/icon/${a.Id}.webp`, local: `arcanists/${a.Id}.webp` })
  }
  for (const i of items) {
    targets.push({ remote: `public/images/items/icon/${i.Id}.webp`, local: `items/${i.Id}.webp` })
  }
  const seen = new Set()
  for (const a of arcanists) {
    for (const f of a.Frequency || []) {
      const key = `${f.Type}_${f.Id}`
      if (seen.has(key)) continue
      seen.add(key)
      targets.push({ remote: `public/images/arcanists/misc/frequency/${key}.webp`, local: `frequency/${key}.webp` })
    }
  }
  return targets
}

async function refreshImages(up) {
  const targets = imageTargets()
  let skipped = 0
  const queue = [...targets]

  async function worker() {
    while (queue.length) {
      const t = queue.shift()
      const dest = path.join(IMG_DIR, t.local)
      const exists = fs.existsSync(dest)
      const upstreamSha = up.files.get(t.remote)

      if (up.ok) {
        if (!upstreamSha) {
          // Belum ada icon-nya di Kornblume (biasanya karakter yang belum rilis)
          skipped++
          continue
        }
        if (exists && gitBlobSha(fs.readFileSync(dest)) === upstreamSha) {
          skipped++
          continue
        }
      } else if (exists) {
        skipped++
        continue
      }

      try {
        const buf = await fetchBuffer(`${RAW}/${t.remote}`)
        fs.mkdirSync(path.dirname(dest), { recursive: true })
        fs.writeFileSync(dest, buf)
        ;(exists ? report.images.updated : report.images.added).push(t.local)
        console.log(`[images] ${exists ? 'updated' : 'added'} ${t.local}`)
      } catch (e) {
        report.images.failed.push(t.local)
        if (!e.fatal) console.warn(`[images] gagal ${t.local}: ${e.message}`)
      }
    }
  }

  await Promise.all(Array.from({ length: 8 }, worker))
  console.log(
    `[images] added=${report.images.added.length} updated=${report.images.updated.length} ` +
      `same=${skipped} failed/missing=${report.images.failed.length}`
  )
}

// ── ikon.json (nama -> id, dipakai app untuk menampilkan icon) ──────────────

function tulisIkon() {
  const read = (f) => JSON.parse(fs.readFileSync(path.join(DATA_DIR, f), 'utf-8'))
  const peta = (list) => Object.fromEntries(list.map((x) => [x.Name, x.Id]))
  const isi = {
    arcanists: peta(read('arcanists.json')),
    items: peta(read('items.json'))
  }
  const changed = writeIfChanged(path.join(DATA_DIR, 'ikon.json'), Buffer.from(JSON.stringify(isi) + '\n'))
  console.log(`[data] ikon.json: ${changed ? 'DIPERBARUI' : 'sama'}`)
  if (changed) report.data.push('ikon.json')
}

// ── meta + summary ───────────────────────────────────────────────────────────

function writeMeta(up, stageFile) {
  const metaPath = path.join(DATA_DIR, 'meta.json')
  const old = fs.existsSync(metaPath) ? JSON.parse(fs.readFileSync(metaPath, 'utf-8')) : {}
  const anyChange =
    report.data.length || report.images.added.length || report.images.updated.length || !fs.existsSync(metaPath)

  const meta = {
    source: `https://github.com/${REPO}`,
    stage_file: stageFile,
    kornblume_commit: up.ok ? up.sha : old.kornblume_commit ?? null,
    kornblume_commit_date: up.ok ? up.date : old.kornblume_commit_date ?? null,
    // tanggal update hanya diganti kalau memang ada perubahan, supaya commit
    // tidak terjadi tiap hari tanpa alasan
    updated_at: anyChange ? new Date().toISOString() : old.updated_at ?? new Date().toISOString()
  }
  // Kalau satu-satunya perubahan adalah commit sha (Kornblume update hal lain,
  // bukan data), jangan tulis ulang supaya tidak ada commit kosong.
  if (!anyChange && old.stage_file === meta.stage_file) return
  fs.writeFileSync(metaPath, JSON.stringify(meta, null, 2) + '\n')
}

function writeSummary(stageFile) {
  const lines = ['## Refresh data Kornblume', '']
  lines.push(`- Stage file: \`${stageFile}\``)
  lines.push(`- Data berubah: ${report.data.length ? report.data.join(', ') : '-'}`)
  lines.push(`- Icon baru: ${report.images.added.length}`)
  lines.push(`- Icon diperbarui: ${report.images.updated.length}`)
  if (report.images.failed.length) lines.push(`- Icon tidak tersedia/gagal: ${report.images.failed.length}`)
  for (const n of report.notes) lines.push(`- ⚠️ ${n}`)
  const text = lines.join('\n') + '\n'
  console.log('\n' + text)
  if (process.env.GITHUB_STEP_SUMMARY) fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY, text)
}

// ── main ─────────────────────────────────────────────────────────────────────

async function main() {
  const cmd = process.argv[2] || 'all'
  if (!['all', 'data', 'images'].includes(cmd)) {
    console.error(`Command tidak dikenal: ${cmd}. Pakai: all | data | images`)
    process.exit(1)
  }

  const up = await getUpstream()
  let stageFile = FALLBACK_STAGE_FILE
  if (cmd === 'all' || cmd === 'data') stageFile = await refreshData(up)
  else if (fs.existsSync(path.join(DATA_DIR, 'meta.json'))) {
    stageFile = JSON.parse(fs.readFileSync(path.join(DATA_DIR, 'meta.json'), 'utf-8')).stage_file || stageFile
  }
  if (cmd === 'all' || cmd === 'images') await refreshImages(up)
  tulisIkon()

  writeMeta(up, stageFile)
  writeSummary(stageFile)
}

main().catch((e) => {
  console.error(e)
  process.exit(1)
})
