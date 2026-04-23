import { useEffect, useMemo, useState, useCallback } from 'react'
import './App.css'

const CONFIDENCE_THRESHOLD = 0.82
const MAX_QUESTIONS_SOFT = 25

// ── Particle background ──────────────────────────────────────────────────────
function Particles() {
  return (
    <div className="particles" aria-hidden="true">
      {Array.from({ length: 30 }).map((_, i) => (
        <div key={i} className="particle" style={{
          '--delay': `${(i * 0.37) % 8}s`,
          '--x': `${(i * 37 + 11) % 100}%`,
          '--size': `${2 + (i % 4)}px`,
          '--dur': `${6 + (i % 6)}s`,
        }} />
      ))}
    </div>
  )
}

// ── Mystical orb that reacts to answers ─────────────────────────────────────
function MysticOrb({ state }) {
  return (
    <div className={`orb-wrap orb-${state}`}>
      <div className="orb">
        <div className="orb-inner" />
        <div className="orb-ring r1" />
        <div className="orb-ring r2" />
        <div className="orb-ring r3" />
        <div className="orb-eye">
          <div className="orb-pupil" />
        </div>
      </div>
      <div className="orb-glow" />
    </div>
  )
}

// ── Confidence meter ─────────────────────────────────────────────────────────
function ConfidenceMeter({ value }) {
  const pct = Math.round((value ?? 0) * 100)
  const color = pct > 80 ? '#00ffb3' : pct > 50 ? '#f5c842' : '#6c63ff'
  return (
    <div className="conf-meter">
      <div className="conf-track">
        <div className="conf-fill" style={{ width: `${pct}%`, background: color }} />
      </div>
      <span className="conf-label">{pct}% confident</span>
    </div>
  )
}

// ── Answer button ─────────────────────────────────────────────────────────────
function AnswerBtn({ label, onClick, variant = 'default', icon }) {
  return (
    <button className={`ans-btn ans-${variant}`} onClick={onClick}>
      {icon && <span className="ans-icon">{icon}</span>}
      <span>{label}</span>
    </button>
  )
}

// ── Character card ────────────────────────────────────────────────────────────
function CharacterCard({ character, rank, isTop }) {
  const pct = Math.round((character.probability ?? 0) * 100)
  return (
    <div className={`char-card ${isTop ? 'char-top' : ''}`}>
      <div className="char-rank">#{rank}</div>
      <div className="char-avatar">
        <img
          src={character.imageUrl || `https://ui-avatars.com/api/?background=1a1a2e&color=6c63ff&bold=true&name=${encodeURIComponent(character.name)}&size=80`}
          alt={character.name}
          loading="lazy"
        />
      </div>
      <div className="char-info">
        <div className="char-name">{character.name}</div>
        <div className="char-prob-bar">
          <div className="char-prob-fill" style={{ width: `${pct}%` }} />
        </div>
        <div className="char-pct">{pct}%</div>
      </div>
    </div>
  )
}

// ── Thinking animation ────────────────────────────────────────────────────────
function Thinking() {
  return (
    <div className="thinking">
      <div className="think-orb">
        <div className="think-ring" />
        <div className="think-ring r2" />
        <div className="think-ring r3" />
      </div>
      <p className="think-text">Reading your mind<span className="dots"><span>.</span><span>.</span><span>.</span></span></p>
    </div>
  )
}

// ── Main App ──────────────────────────────────────────────────────────────────
export default function App() {
  const [sessionId, setSessionId] = useState(() => localStorage.getItem('aki_session') || '')
  const [question, setQuestion] = useState(null)
  const [ranked, setRanked] = useState([])
  const [topGuess, setTopGuess] = useState(null)
  const [answeredCount, setAnsweredCount] = useState(0)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [mode, setMode] = useState('asking') // asking | guessing | learning | done | celebrate
  const [learnName, setLearnName] = useState('')
  const [learnStatus, setLearnStatus] = useState('')
  const [orbState, setOrbState] = useState('idle') // idle | thinking | yes | no | found
  const [lastAnswer, setLastAnswer] = useState(null)
  const [streak, setStreak] = useState(0)
  const [showRanked, setShowRanked] = useState(false)

  const progress = useMemo(() => Math.min(Math.round((answeredCount / MAX_QUESTIONS_SOFT) * 100), 100), [answeredCount])

  async function api(path, options) {
    const res = await fetch(`/api${path}`, {
      headers: { 'Content-Type': 'application/json' },
      ...options,
    })
    if (!res.ok) {
      const d = await res.json().catch(() => ({}))
      throw new Error(d?.error || 'Request failed')
    }
    return res.json()
  }

  const loadQuestion = useCallback(async (sid) => {
    setLoading(true)
    setOrbState('thinking')
    setError('')
    try {
      const qs = new URLSearchParams()
      if (sid) qs.set('sessionId', sid)
      const data = await api(`/question?${qs.toString()}`)
      setSessionId(data.sessionId)
      localStorage.setItem('aki_session', data.sessionId)
      setQuestion(data.question)
      setTopGuess(data.topGuess ?? null)
      if (!data.question) setMode('guessing')
      else setMode('asking')
      setOrbState('idle')
    } catch (e) {
      setError(e?.message ?? 'Something went wrong')
      setOrbState('idle')
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => { loadQuestion(sessionId) }, [])

  async function answer(value) {
    if (!question || !sessionId) return
    setLoading(true)
    setLastAnswer(value)
    setOrbState(value === true ? 'yes' : value === false ? 'no' : 'thinking')
    setError('')
    try {
      const data = await api('/answer', {
        method: 'POST',
        body: JSON.stringify({ sessionId, questionKey: question.key, value }),
      })
      setRanked(data.ranked ?? [])
      setTopGuess(data.best ?? null)
      setAnsweredCount(c => c + 1)
      setStreak(s => value !== null ? s + 1 : 0)

      if (data.confident) {
        setMode('guessing')
        setQuestion(null)
        setOrbState('found')
        return
      }
      await loadQuestion(sessionId)
    } catch (e) {
      setError(e?.message ?? 'Something went wrong')
      setOrbState('idle')
    } finally {
      setLoading(false)
    }
  }

  async function restart() {
    localStorage.removeItem('aki_session')
    setSessionId('')
    setQuestion(null)
    setRanked([])
    setTopGuess(null)
    setAnsweredCount(0)
    setMode('asking')
    setLearnName('')
    setLearnStatus('')
    setOrbState('idle')
    setStreak(0)
    setShowRanked(false)
    await loadQuestion('')
  }

  async function submitLearning() {
    if (!learnName.trim()) { setLearnStatus('Please enter a name.'); return }
    setLearnStatus('Saving…')
    try {
      await api('/learn', {
        method: 'POST',
        body: JSON.stringify({ sessionId, name: learnName.trim(), attributes: {} }),
      })
      setLearnStatus('✓ Saved! I\'ll remember this next time.')
      setTimeout(() => setMode('done'), 1500)
    } catch (e) {
      setLearnStatus(e?.message ?? 'Could not save.')
    }
  }

  return (
    <div className="app">
      <Particles />
      <div className="noise" aria-hidden="true" />

      {/* ── Header ── */}
      <header className="hdr">
        <div className="hdr-logo">
          <span className="logo-eye">👁</span>
          <span className="logo-text">Akinator<span className="logo-dot">.</span></span>
        </div>
        <div className="hdr-stats">
          {streak > 2 && <div className="streak-badge">🔥 {streak} streak</div>}
          <div className="stat-pill">Q&nbsp;<strong>{answeredCount}</strong></div>
        </div>
      </header>

      {/* ── Main stage ── */}
      <main className="stage">

        {/* Orb */}
        <MysticOrb state={loading ? 'thinking' : orbState} />

        {/* Progress arc */}
        <div className="prog-wrap">
          <div className="prog-track">
            <div className="prog-fill" style={{ width: `${progress}%` }} />
          </div>
          <span className="prog-label">{progress}%</span>
        </div>

        {/* Card */}
        <div className={`card card-${mode}`}>
          {error && <div className="err-banner">⚠ {error}</div>}

          {loading ? (
            <Thinking />
          ) : mode === 'asking' && question ? (
            <div className="asking-panel">
              <div className="q-number">Question {answeredCount + 1}</div>
              <h2 className="q-text">{question.text}</h2>

              {/* Live top guess hint */}
              {topGuess && (
                <div className="live-hint">
                  I'm thinking… <strong>{topGuess.name}</strong>
                  <ConfidenceMeter value={topGuess.probability} />
                </div>
              )}

              {question.type === 'categorical' ? (
                <div className="cat-grid">
                  {(question.options ?? []).map(opt => (
                    <AnswerBtn key={opt} label={opt} onClick={() => answer(opt)} variant="cat" />
                  ))}
                  <AnswerBtn label="Don't know" onClick={() => answer(null)} variant="subtle" icon="🤷" />
                </div>
              ) : (
                <div className="bool-row">
                  <AnswerBtn label="Yes" onClick={() => answer(true)} variant="yes" icon="✓" />
                  <AnswerBtn label="No" onClick={() => answer(false)} variant="no" icon="✗" />
                  <AnswerBtn label="Maybe" onClick={() => answer(null)} variant="subtle" icon="~" />
                  <AnswerBtn label="Don't know" onClick={() => answer(null)} variant="subtle" icon="?" />
                </div>
              )}
            </div>

          ) : mode === 'guessing' ? (
            <div className="guess-panel">
              <div className="guess-badge">I know who it is!</div>
              {topGuess ? (
                <>
                  <div className="guess-hero">
                    <div className="guess-avatar-wrap">
                      <img
                        className="guess-avatar"
                        src={topGuess.imageUrl || `https://ui-avatars.com/api/?background=6c63ff&color=fff&bold=true&name=${encodeURIComponent(topGuess.name)}&size=120`}
                        alt={topGuess.name}
                      />
                      <div className="guess-avatar-ring" />
                    </div>
                    <div className="guess-name">{topGuess.name}</div>
                    <ConfidenceMeter value={topGuess.probability} />
                  </div>

                  {topGuess.wiki?.extract && (
                    <div className="wiki-box">
                      <p className="wiki-text">{topGuess.wiki.extract.slice(0, 220)}…</p>
                      {topGuess.wiki.pageUrl && (
                        <a className="wiki-link" href={topGuess.wiki.pageUrl} target="_blank" rel="noreferrer">Read more →</a>
                      )}
                    </div>
                  )}

                  <div className="verdict-row">
                    <button className="verdict-yes" onClick={() => setMode('celebrate')}>
                      🎉 Yes, correct!
                    </button>
                    <button className="verdict-no" onClick={() => setMode('learning')}>
                      ✗ Wrong, teach me
                    </button>
                  </div>

                  {/* ranked list */}
                  <button className="toggle-ranked" onClick={() => setShowRanked(v => !v)}>
                    {showRanked ? '▲ Hide' : '▼ Show'} all candidates
                  </button>
                  {showRanked && ranked.length > 0 && (
                    <div className="ranked-list">
                      {ranked.map((r, i) => (
                        <CharacterCard key={r.id} character={r} rank={i + 1} isTop={i === 0} />
                      ))}
                    </div>
                  )}
                </>
              ) : (
                <div className="no-guess">I couldn't narrow it down — try restarting!</div>
              )}
            </div>

          ) : mode === 'celebrate' ? (
            <div className="celebrate-panel">
              <div className="celebrate-emoji">🎊</div>
              <h2 className="celebrate-title">I got it right!</h2>
              <p className="celebrate-sub">I guessed <strong>{topGuess?.name}</strong> in just <strong>{answeredCount}</strong> questions.</p>
              <div className="celebrate-stars">
                {Array.from({ length: Math.max(1, 5 - Math.floor(answeredCount / 5)) }).map((_, i) => (
                  <span key={i} className="star" style={{ '--i': i }}>⭐</span>
                ))}
              </div>
              <button className="btn-restart primary" onClick={restart}>Play again</button>
            </div>

          ) : mode === 'learning' ? (
            <div className="learn-panel">
              <div className="learn-icon">🧠</div>
              <h2 className="learn-title">Teach me</h2>
              <p className="learn-sub">Who were you thinking of? I'll remember for next time.</p>
              <div className="learn-row">
                <input
                  className="learn-input"
                  value={learnName}
                  onChange={e => setLearnName(e.target.value)}
                  onKeyDown={e => e.key === 'Enter' && submitLearning()}
                  placeholder="e.g. Cristiano Ronaldo"
                  autoFocus
                />
                <button className="learn-save" onClick={submitLearning}>Save</button>
              </div>
              {learnStatus && <div className="learn-status">{learnStatus}</div>}
            </div>

          ) : (
            <div className="done-panel">
              <div className="done-icon">✨</div>
              <h2 className="done-title">Thanks for playing!</h2>
              <p className="done-sub">Every game makes me smarter.</p>
              <button className="btn-restart primary" onClick={restart}>Play again</button>
            </div>
          )}

          {/* Footer actions */}
          {!loading && mode !== 'celebrate' && mode !== 'done' && (
            <div className="card-footer">
              <button className="ghost-btn" onClick={restart}>↺ Restart</button>
            </div>
          )}
        </div>
      </main>

      <footer className="footer">
        <span>Powered by Bayesian inference + AI</span>
      </footer>
    </div>
  )
}
