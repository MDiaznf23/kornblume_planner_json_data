import { ref } from 'vue'
import { assetUrl } from './assets.js'

export function useGameData() {
  const arcanists = ref([])
  const items = ref([])
  const formulas = ref([])
  const stages = ref({})
  const levelUpResources = ref([])
  const meta = ref(null)
  const loading = ref(true)
  const error = ref(null)

  async function load() {
    loading.value = true
    error.value = null
    try {
      const [a, i, f, s, l] = await Promise.all([
        fetch(assetUrl('data/arcanists.json')).then((r) => r.json()),
        fetch(assetUrl('data/items.json')).then((r) => r.json()),
        fetch(assetUrl('data/formulas.json')).then((r) => r.json()),
        fetch(assetUrl('data/stages.json')).then((r) => r.json()),
        fetch(assetUrl('data/level_up_resources.json')).then((r) => r.json())
      ])
      arcanists.value = a
      items.value = i
      formulas.value = f
      stages.value = s
      levelUpResources.value = l
      // meta.json opsional: info kapan data terakhir disinkron dari Kornblume
      fetch(assetUrl('data/meta.json'))
        .then((r) => (r.ok ? r.json() : null))
        .then((m) => (meta.value = m))
        .catch(() => {})
    } catch (e) {
      error.value = e
    } finally {
      loading.value = false
    }
  }

  return { arcanists, items, formulas, stages, levelUpResources, meta, loading, error, load }
}
