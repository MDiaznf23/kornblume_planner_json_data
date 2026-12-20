// Pastikan kamus Indonesia & English punya kunci yang sama, dan tidak ada teks kosong.
import { _kamus, t, aturBahasa } from '../src/lib/i18n.js'

const id = Object.keys(_kamus.id).sort()
const en = Object.keys(_kamus.en).sort()
const kurangEn = id.filter((k) => !en.includes(k))
const kurangId = en.filter((k) => !id.includes(k))
const kosong = ['id', 'en'].flatMap((b) => Object.entries(_kamus[b]).filter(([, v]) => !v.trim()).map(([k]) => `${b}.${k}`))
let gagal = 0
const cek = (ok, pesan) => { console.log(`${ok ? '✓' : '✗'} ${pesan}`); if (!ok) gagal++ }

cek(!kurangEn.length, `semua kunci ada di English${kurangEn.length ? ': ' + kurangEn.join(', ') : ''}`)
cek(!kurangId.length, `semua kunci ada di Indonesia${kurangId.length ? ': ' + kurangId.join(', ') : ''}`)
cek(!kosong.length, `tidak ada teks kosong${kosong.length ? ': ' + kosong.join(', ') : ''}`)
aturBahasa('en')
cek(t('editWarehouse', { n: 3 }) === 'Edit Warehouse (3 items filled)', 'parameter terisi (en)')
aturBahasa('id')
cek(t('editWarehouse', { n: 3 }) === 'Edit Warehouse (3 item terisi)', 'parameter terisi (id)')
cek(t('kunciTidakAda') === 'kunciTidakAda', 'kunci tak dikenal tidak bikin error')
console.log(`\n${id.length} kunci teks`)
process.exit(gagal ? 1 : 0)
