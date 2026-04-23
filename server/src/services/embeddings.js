let _extractorPromise = null

const DEFAULT_MODEL = 'Xenova/all-MiniLM-L6-v2'

function toPlainArray(tensorLike) {
  // transformers.js may return nested arrays or typed arrays depending on env.
  if (!tensorLike) return null
  if (Array.isArray(tensorLike)) return tensorLike
  if (ArrayBuffer.isView(tensorLike)) return Array.from(tensorLike)
  return null
}

function meanPool(matrix) {
  // matrix: [tokens][dims]
  const tokens = matrix.length
  if (!tokens) return null
  const dims = matrix[0].length
  const out = new Array(dims).fill(0)
  for (let i = 0; i < tokens; i += 1) {
    const row = matrix[i]
    for (let d = 0; d < dims; d += 1) out[d] += row[d]
  }
  for (let d = 0; d < dims; d += 1) out[d] /= tokens
  return out
}

function l2Normalize(vec) {
  let sumSq = 0
  for (const x of vec) sumSq += x * x
  const norm = Math.sqrt(sumSq) || 1
  return vec.map((x) => x / norm)
}

export function cosineSimilarity(a, b) {
  if (!a || !b || a.length !== b.length) return 0
  let dot = 0
  for (let i = 0; i < a.length; i += 1) dot += a[i] * b[i]
  return dot
}

async function getExtractor() {
  if (_extractorPromise) return _extractorPromise
  _extractorPromise = (async () => {
    const mod = await import('@xenova/transformers')
    const pipeline = mod.pipeline
    return pipeline('feature-extraction', DEFAULT_MODEL, {
      quantized: true,
    })
  })()
  return _extractorPromise
}

export function embeddingsEnabled() {
  const v = (process.env.EMBEDDINGS_ENABLED ?? 'true').toLowerCase()
  return v !== 'false' && v !== '0' && v !== 'off'
}

export async function embedText(text) {
  if (!embeddingsEnabled()) return null
  try {
    const extractor = await getExtractor()
    const output = await extractor(text, { pooling: 'none', normalize: false })

    // output is usually: [1][tokens][dims]
    const arr = toPlainArray(output)
    if (arr && Array.isArray(arr[0]) && Array.isArray(arr[0][0])) {
      const pooled = meanPool(arr[0])
      return pooled ? l2Normalize(pooled) : null
    }

    // fallback: if pipeline already returns [dims]
    if (arr && typeof arr[0] === 'number') return l2Normalize(arr)
    return null
  } catch {
    return null
  }
}

export function sessionAnswersToText({ answers, questionsByKey }) {
  if (!answers?.length) return ''
  const parts = []
  for (const a of answers) {
    const q = questionsByKey?.get(a.questionKey)
    const label = q?.text || a.questionKey
    const v =
      a.value === null || a.value === undefined
        ? 'unknown'
        : typeof a.value === 'boolean'
          ? a.value
            ? 'yes'
            : 'no'
          : String(a.value)
    parts.push(`${label} => ${v}`)
  }
  return parts.join('; ')
}

export function characterToText(character) {
  const bits = []
  bits.push(`name: ${character.name}`)
  for (const k of [
    'isReal',
    'isFictional',
    'gender',
    'profession',
    'nationality',
    'era',
  ]) {
    if (character[k] !== null && character[k] !== undefined) {
      bits.push(`${k}: ${character[k]}`)
    }
  }
  const attrs = character.attributes || {}
  for (const [k, v] of Object.entries(attrs)) {
    if (v === null || v === undefined) continue
    bits.push(`${k}: ${v}`)
  }
  return bits.join('; ')
}

export const EMBEDDING_MODEL = DEFAULT_MODEL

