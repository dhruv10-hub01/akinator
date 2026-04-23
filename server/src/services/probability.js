const EPS = 1e-12

export function normalizeDistribution(items) {
  const sum = items.reduce((acc, it) => acc + it.p, 0)
  if (sum <= 0) {
    const uniform = 1 / Math.max(items.length, 1)
    return items.map(it => ({ ...it, p: uniform }))
  }
  return items.map(it => ({ ...it, p: it.p / sum }))
}

export function entropy(items) {
  return -items.reduce((acc, it) => {
    if (it.p <= 0) return acc
    return acc + it.p * Math.log2(Math.max(it.p, EPS))
  }, 0)
}

function getCharacterValue(character, key) {
  if (key in character) return character[key]
  return character.attributes?.[key]
}

export function likelihoodForAnswer(character, question, answerValue) {
  // Unknown user answer → no information, don't penalise
  if (answerValue === null || answerValue === undefined) return 1

  const v = getCharacterValue(character, question.key)

  // Attribute missing in DB → mild penalty (character could still be it)
  if (v === null || v === undefined) return 0.55

  if (question.type === 'boolean') {
    if (typeof v !== 'boolean') return 0.55
    // Strong signal: match → high likelihood, mismatch → very low
    return v === answerValue ? 0.92 : 0.08
  }

  // Categorical
  if (typeof v !== 'string') return 0.55
  if (question.options?.length) {
    return v === answerValue ? 0.92 : 0.08 / Math.max(question.options.length - 1, 1)
  }
  return v === answerValue ? 0.92 : 0.08
}

export function updatePosterior(characters, priorDist, question, answerValue) {
  const byId = new Map(priorDist.map(d => [String(d.id), d.p]))
  const next = characters.map(c => {
    const prior = byId.get(String(c._id)) ?? 0
    const like = likelihoodForAnswer(c, question, answerValue)
    return { id: c._id, p: prior * like }
  })
  return normalizeDistribution(next)
}

export function expectedInformationGain(characters, currentDist, question) {
  const prior = normalizeDistribution(currentDist)
  const priorEntropy = entropy(prior)

  const possibilities =
    question.type === 'boolean'
      ? [true, false, null]
      : [...(question.options ?? []), null]

  let expectedPosteriorEntropy = 0
  for (const a of possibilities) {
    let pA = 0
    for (const c of characters) {
      const like = likelihoodForAnswer(c, question, a)
      const pC = prior.find(d => String(d.id) === String(c._id))?.p ?? 0
      pA += pC * like
    }
    pA = Math.max(pA, 0)
    if (pA < EPS) continue

    const posteriorUnnorm = characters.map(c => {
      const pC = prior.find(d => String(d.id) === String(c._id))?.p ?? 0
      return { id: c._id, p: pC * likelihoodForAnswer(c, question, a) }
    })
    const posterior = normalizeDistribution(posteriorUnnorm)
    expectedPosteriorEntropy += pA * entropy(posterior)
  }

  const ig = priorEntropy - expectedPosteriorEntropy
  // Apply question weight (higher-weight questions get boosted IG)
  return ig * (question.weight ?? 1)
}

export function topK(dist, k) {
  return [...dist].sort((a, b) => b.p - a.p).slice(0, k)
}

// ── Adaptive confidence threshold ─────────────────────────────────────────
// Be more patient early, allow confident guess later
export function adaptiveThreshold(answeredCount) {
  if (answeredCount < 5)  return 0.92  // need more evidence early
  if (answeredCount < 10) return 0.88
  if (answeredCount < 15) return 0.84
  return 0.80  // after many questions, accept lower threshold
}
