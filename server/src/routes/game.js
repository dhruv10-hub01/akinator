import express from 'express'
import { z } from 'zod'

import { Character } from '../models/Character.js'
import { Question } from '../models/Question.js'
import { Session } from '../models/Session.js'
import {
  adaptiveThreshold,
  expectedInformationGain,
  normalizeDistribution,
  topK,
  updatePosterior,
} from '../services/probability.js'
import { fetchWikipediaSummary } from '../services/wiki.js'
import { generateRevealMessage, inferAttributesLLM, proposeNewQuestionLLM } from '../services/llm.js'
import {
  characterToText,
  cosineSimilarity,
  embedText,
  EMBEDDING_MODEL,
  sessionAnswersToText,
} from '../services/embeddings.js'

export const gameRouter = express.Router()

// ── Schemas ────────────────────────────────────────────────────────────────
const AnswerSchema = z.object({
  sessionId: z.string().min(1),
  questionKey: z.string().min(1),
  value: z.union([z.boolean(), z.string(), z.null()]),
})

const LearnSchema = z.object({
  sessionId: z.string().min(1),
  name: z.string().min(1),
  attributes: z.record(z.union([z.boolean(), z.string(), z.null()])).optional(),
  imageUrl: z.string().url().optional(),
})

// ── Build probability distribution from session history ────────────────────
async function buildPrior(session, characters) {
  const uniform = 1 / Math.max(characters.length, 1)
  let dist = characters.map(c => ({ id: c._id, p: uniform }))

  const questionsByKey = new Map(
    (await Question.find({ enabled: true }).lean()).map(q => [q.key, q])
  )

  for (const a of session.answers ?? []) {
    const q = questionsByKey.get(a.questionKey)
    if (!q) continue
    dist = updatePosterior(characters, dist, q, a.value)
  }
  return normalizeDistribution(dist)
}

// ── Pick the best next question using maximum expected information gain ─────
async function pickBestQuestion({ session, characters }) {
  const allQuestions = await Question.find({ enabled: true }).lean()
  const asked = new Set((session.answers ?? []).map(a => a.questionKey))
  const candidates = allQuestions.filter(q => !asked.has(q.key))

  const dist = await buildPrior(session, characters)

  let best = null
  let bestIG = -Infinity
  for (const q of candidates) {
    const ig = expectedInformationGain(characters, dist, q)
    if (ig > bestIG) { bestIG = ig; best = q }
  }

  // If stuck, ask LLM to propose a new question tailored to current top candidates
  if (!best || bestIG < 0.01) {
    const top = topK(dist, 5)
    const byId = new Map(characters.map(c => [String(c._id), c]))
    const topNames = top.map(t => byId.get(String(t.id))?.name).filter(Boolean)
    const existingKeys = allQuestions.map(q => q.key)
    const proposed = await proposeNewQuestionLLM({ existingKeys, topNames })
    if (proposed) {
      const created = await Question.create(proposed)
      return created.toObject()
    }
  }

  return best
}

// ── Compute guess: Bayesian + vector embedding rerank ──────────────────────
async function computeGuess({ session, characters }) {
  const dist = await buildPrior(session, characters)

  let combined = dist
  const questionsByKey = new Map(
    (await Question.find({ enabled: true }).lean()).map(q => [q.key, q])
  )
  const sessionText = sessionAnswersToText({ answers: session.answers ?? [], questionsByKey })

  if (sessionText) {
    const qEmb = await embedText(sessionText)
    if (qEmb) {
      const beta = 2.5 // slightly sharper than before
      const byId = new Map(combined.map(d => [String(d.id), d.p]))
      const next = characters.map(c => {
        const priorP = byId.get(String(c._id)) ?? 0
        const sim = c.embedding ? cosineSimilarity(qEmb, c.embedding) : 0
        const sim01 = (sim + 1) / 2
        const score = priorP * Math.exp(beta * sim01)
        return { id: c._id, p: score }
      })
      combined = normalizeDistribution(next)
    }
  }

  const top = topK(combined, 8)
  const byId = new Map(characters.map(c => [String(c._id), c]))
  const ranked = top.map(t => {
    const c = byId.get(String(t.id))
    if (!c) return null
    return {
      id: String(c._id),
      name: c.name,
      imageUrl: c.imageUrl ?? null,
      wiki: c.wiki?.extract ? { extract: c.wiki.extract, pageUrl: c.wiki.pageUrl ?? null } : null,
      probability: t.p,
    }
  }).filter(Boolean)

  const best = ranked[0] ?? null

  // Lazy Wikipedia cache
  if (best) {
    const charDoc = characters.find(c => String(c._id) === String(best.id))
    const needsWiki = !charDoc?.imageUrl || !charDoc?.wiki?.extract
    if (needsWiki) {
      const s = await fetchWikipediaSummary(best.name)
      if (s) {
        await Character.updateOne({ _id: best.id }, {
          $set: {
            imageUrl: charDoc?.imageUrl ?? s.thumbnail ?? null,
            'wiki.extract': charDoc?.wiki?.extract ?? s.extract ?? null,
            'wiki.pageUrl': charDoc?.wiki?.pageUrl ?? s.pageUrl ?? null,
            'wiki.lastFetchedAt': new Date(),
          }
        })
        best.imageUrl = best.imageUrl ?? s.thumbnail ?? null
        best.wiki = best.wiki ?? { extract: s.extract ?? null, pageUrl: s.pageUrl ?? null }
      }
    }
  }

  return { ranked, best }
}

// ── GET /question ──────────────────────────────────────────────────────────
gameRouter.get('/question', async (req, res) => {
  try {
    let session = null
    const { sessionId } = req.query
    if (typeof sessionId === 'string' && sessionId.length > 0) {
      session = await Session.findById(sessionId)
    }
    if (!session) session = await Session.create({})

    const characters = await Character.find({}).lean()
    if (characters.length === 0) {
      return res.status(400).json({ error: 'No characters in database. Run: npm run seed' })
    }

    const q = await pickBestQuestion({ session, characters })
    const { best } = await computeGuess({ session, characters })

    return res.json({
      sessionId: String(session._id),
      question: q ? { key: q.key, text: q.text, type: q.type, options: q.options ?? [] } : null,
      topGuess: best,
      answeredCount: session.answers?.length ?? 0,
    })
  } catch (e) {
    console.error(e)
    return res.status(500).json({ error: e?.message ?? 'Server error' })
  }
})

// ── POST /answer ───────────────────────────────────────────────────────────
gameRouter.post('/answer', async (req, res) => {
  try {
    const parsed = AnswerSchema.safeParse(req.body)
    if (!parsed.success) return res.status(400).json(parsed.error.flatten())

    const { sessionId, questionKey, value } = parsed.data
    const session = await Session.findById(sessionId)
    if (!session) return res.status(404).json({ error: 'Session not found' })

    // Upsert answer
    const idx = session.answers.findIndex(a => a.questionKey === questionKey)
    if (idx >= 0) session.answers[idx].value = value
    else session.answers.push({ questionKey, value })
    await session.save()

    const characters = await Character.find({}).lean()
    const guess = await computeGuess({ session, characters })

    const answeredCount = session.answers.length
    const threshold = adaptiveThreshold(answeredCount)
    const confident = (guess.best?.probability ?? 0) >= threshold

    if (confident && guess.best) {
      session.status = 'guessed'
      session.topGuess = { characterId: guess.best.id, probability: guess.best.probability }
      await session.save()
    }

    return res.json({
      sessionId: String(session._id),
      ranked: guess.ranked,
      best: guess.best,
      confident,
      threshold,
      answeredCount,
    })
  } catch (e) {
    console.error(e)
    return res.status(500).json({ error: e?.message ?? 'Server error' })
  }
})

// ── GET /guess ─────────────────────────────────────────────────────────────
gameRouter.get('/guess', async (req, res) => {
  try {
    const { sessionId } = req.query
    if (!sessionId) return res.status(400).json({ error: 'sessionId required' })
    const session = await Session.findById(sessionId)
    if (!session) return res.status(404).json({ error: 'Session not found' })
    const characters = await Character.find({}).lean()
    const guess = await computeGuess({ session, characters })
    return res.json(guess)
  } catch (e) {
    return res.status(500).json({ error: e?.message ?? 'Server error' })
  }
})

// ── POST /learn ────────────────────────────────────────────────────────────
gameRouter.post('/learn', async (req, res) => {
  try {
    const parsed = LearnSchema.safeParse(req.body)
    if (!parsed.success) return res.status(400).json(parsed.error.flatten())

    const { sessionId, name, attributes, imageUrl } = parsed.data
    const session = await Session.findById(sessionId)
    if (!session) return res.status(404).json({ error: 'Session not found' })

    const allQuestions = await Question.find({ enabled: true }).lean()
    const questionKeys = allQuestions.map(q => q.key)

    const fromAnswers = {}
    for (const a of session.answers) fromAnswers[a.questionKey] = a.value

    const merged = { ...fromAnswers, ...(attributes ?? {}) }

    // LLM fills attribute gaps
    const inferred = await inferAttributesLLM({ name, questionKeys })
    const finalAttrs = { ...(inferred ?? {}), ...merged }

    const standard = {}
    const flexible = {}
    const standardKeys = ['isReal','isFictional','gender','profession','nationality','era']
    for (const [k, v] of Object.entries(finalAttrs)) {
      if (standardKeys.includes(k)) standard[k] = v
      else flexible[k] = v
    }

    let finalImageUrl = imageUrl ?? null
    let wiki = null
    if (!finalImageUrl) {
      const s = await fetchWikipediaSummary(name)
      if (s) {
        finalImageUrl = s.thumbnail ?? null
        wiki = { extract: s.extract ?? null, pageUrl: s.pageUrl ?? null, lastFetchedAt: new Date() }
      }
    }

    const created = await Character.findOneAndUpdate(
      { name },
      {
        $setOnInsert: { name },
        $set: { ...standard, attributes: flexible, imageUrl: finalImageUrl, ...(wiki ? { wiki } : {}) },
        $inc: { 'stats.timesLearnedFromUser': 1 },
      },
      { upsert: true, new: true }
    )

    const text = characterToText({ ...created.toObject(), attributes: flexible })
    const emb = await embedText(text)
    if (emb) {
      await Character.updateOne({ _id: created._id }, { $set: { embedding: emb, embeddingModel: EMBEDDING_MODEL } })
    }

    session.status = 'finished'
    await session.save()

    return res.json({ ok: true, character: { id: String(created._id), name: created.name, imageUrl: created.imageUrl ?? null } })
  } catch (e) {
    console.error(e)
    return res.status(500).json({ error: e?.message ?? 'Server error' })
  }
})

// ── GET /wiki ──────────────────────────────────────────────────────────────
gameRouter.get('/wiki', async (req, res) => {
  const { title } = req.query
  if (typeof title !== 'string' || !title.trim()) {
    return res.status(400).json({ error: 'title required' })
  }
  const s = await fetchWikipediaSummary(title.trim())
  return res.json({ title: title.trim(), ...s })
})
