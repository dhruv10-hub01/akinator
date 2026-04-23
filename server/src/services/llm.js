import { z } from 'zod'

const QuestionProposalSchema = z.object({
  key: z.string().min(1),
  text: z.string().min(5),
  type: z.enum(['boolean', 'categorical']),
  options: z.array(z.string()).optional(),
})

// ── Generic JSON chat using whichever AI is configured ─────────────────────
async function chatJSON({ system, user }) {
  // Try Anthropic (Claude) first, fall back to OpenAI
  if (process.env.ANTHROPIC_API_KEY) {
    return claudeJSON({ system, user })
  }
  if (process.env.OPENAI_API_KEY) {
    return openAIJSON({ system, user })
  }
  return null
}

async function claudeJSON({ system, user }) {
  const res = await fetch('https://api.anthropic.com/v1/messages', {
    method: 'POST',
    headers: {
      'x-api-key': process.env.ANTHROPIC_API_KEY,
      'anthropic-version': '2023-06-01',
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      model: 'claude-haiku-4-5-20251001',
      max_tokens: 400,
      system: system + '\n\nIMPORTANT: Respond ONLY with raw JSON — no markdown, no code fences.',
      messages: [{ role: 'user', content: user }],
    }),
  })
  if (!res.ok) return null
  const data = await res.json()
  const text = data?.content?.[0]?.text
  if (!text) return null
  try { return JSON.parse(text.replace(/```json|```/g, '').trim()) } catch { return null }
}

async function openAIJSON({ system, user }) {
  const res = await fetch('https://api.openai.com/v1/chat/completions', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${process.env.OPENAI_API_KEY}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      model: 'gpt-4o-mini',
      temperature: 0.2,
      response_format: { type: 'json_object' },
      messages: [
        { role: 'system', content: system },
        { role: 'user', content: user },
      ],
    }),
  })
  if (!res.ok) return null
  const data = await res.json()
  const text = data?.choices?.[0]?.message?.content
  if (!text) return null
  try { return JSON.parse(text) } catch { return null }
}

// ── Propose a smart new question when the AI is stuck ─────────────────────
export async function proposeNewQuestionLLM({ existingKeys, topNames }) {
  const json = await chatJSON({
    system: `You are an expert Akinator question designer. You create single yes/no or categorical questions that maximally distinguish between famous people and fictional characters. Think like an expert 20-questions player. Output strict JSON only.`,
    user: `Top candidates I'm still confused between: ${topNames.join(', ')}

Existing question keys (DO NOT reuse these): ${existingKeys.join(', ')}

Propose ONE new question that best distinguishes between the candidates above.
Return JSON in EXACTLY this format:
{"key":"camelCaseKey","text":"Is your character...?","type":"boolean"}
OR for multiple choice:
{"key":"camelCaseKey","text":"Which ... best fits your character?","type":"categorical","options":["opt1","opt2","opt3"]}`,
  })

  const parsed = QuestionProposalSchema.safeParse(json)
  if (!parsed.success) return null
  const q = parsed.data
  if (existingKeys.includes(q.key)) return null
  return {
    key: q.key, text: q.text, type: q.type,
    options: q.type === 'categorical' ? (q.options ?? []) : [],
    source: 'llm', enabled: true, weight: 1,
  }
}

// ── Infer attributes for a character the user teaches ──────────────────────
export async function inferAttributesLLM({ name, questionKeys }) {
  const json = await chatJSON({
    system: `You are a knowledgeable assistant who knows about famous real people and fictional characters. Infer attributes accurately. Output strict JSON only, with null for unknown values.`,
    user: `Character: "${name}"

Fill in as many of these attribute keys as you can:
${questionKeys.join(', ')}

Rules:
- Boolean keys: true, false, or null (null = unknown)
- Categorical keys: one of the expected values, or null
- Be accurate and concise

Return a JSON object with the keys above.`,
  })

  if (!json || typeof json !== 'object') return null
  return json
}

// ── Generate a dramatic reveal message ────────────────────────────────────
export async function generateRevealMessage({ characterName, questionCount }) {
  const json = await chatJSON({
    system: `You generate short, dramatic Akinator-style reveal messages. Output JSON only.`,
    user: `I just guessed the character "${characterName}" in ${questionCount} questions.
Generate a short dramatic message (max 12 words). Return: {"message":"..."}`,
  })
  return json?.message ?? `I sense your character is ${characterName}!`
}
