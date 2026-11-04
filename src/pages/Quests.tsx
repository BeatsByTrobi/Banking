import { Link } from 'react-router-dom'
import { Check, Lock, ScrollText } from 'lucide-react'
import { useBank } from '../store/BankContext'
import { money } from '../lib/format'
import { CHAPTERS, currentChapter, QUEST_COUNT, questline } from '../lib/quests'
import { Progress, Section } from '../components/ui'
import { useToast } from '../components/Toast'

export default function QuestsPage() {
  const { state, actions } = useBank()
  const toast = useToast()
  const line = questline(state)
  const claimedQuests = line.reduce((a, c) => a + c.quests.filter((q) => q.state === 'claimed').length, 0)
  const earned = CHAPTERS.reduce((sum, c) => sum + c.quests.reduce((a, q) => a + (state.quests?.claimed.includes(q.id) ? q.reward : 0), 0) + (state.quests?.claimed.includes(c.id) ? c.bonus : 0), 0)

  return (
    <div className="page narrow">
      <header className="page-head">
        <h1>The Seal of Varnholm</h1>
        <p className="muted">
          Your questline · {claimedQuests} of {QUEST_COUNT} quests done · {money(earned)} earned
        </p>
      </header>
      <Progress value={claimedQuests / QUEST_COUNT} label="Questline progress" />

      {line.map((c) => (
        <Section key={c.id} className={`chapter ${c.state}`}>
          <header className="chapter-head">
            <span className="chapter-num">Chapter {c.number}</span>
            <h2>{c.title}</h2>
            <span className="muted small">{c.state === 'locked' ? 'Locked' : c.character}</span>
          </header>

          {c.state === 'locked' ? (
            <p className="muted chapter-locked">
              <Lock size={16} /> Finish chapter {c.number - 1} to continue the story.
            </p>
          ) : (
            <>
              <blockquote className="story">{c.intro}</blockquote>
              <ul className="quest-list">
                {c.quests.map((q) => (
                  <li key={q.id} className={`quest ${q.state}`}>
                    <span className="quest-check" aria-hidden>
                      {q.state === 'claimed' ? <Check size={16} /> : null}
                    </span>
                    <span className="quest-main">
                      <strong>{q.title}</strong>
                      <small>{q.hint}</small>
                      {q.state === 'active' && q.target > 1 && (
                        <span className="quest-progress">
                          <Progress value={q.current / q.target} label={`${q.title} progress`} />
                          <span className="mono">
                            {q.current.toLocaleString('en-IE')}/{q.target.toLocaleString('en-IE')}
                          </span>
                        </span>
                      )}
                    </span>
                    <span className="quest-side">
                      {q.state === 'ready' ? (
                        <button
                          type="button"
                          className="btn small primary"
                          onClick={() => {
                            actions.claimQuest(q.id, q.title, q.reward)
                            toast(q.reward ? `Quest complete: +${money(q.reward)}` : 'Quest complete')
                          }}
                        >
                          {q.reward ? `Claim ${money(q.reward)}` : 'Complete'}
                        </button>
                      ) : q.state === 'claimed' ? (
                        <span className="muted small">{q.reward ? money(q.reward) : 'Done'}</span>
                      ) : (
                        <>
                          {q.link && (
                            <Link to={q.link} className="link-btn">
                              Go
                            </Link>
                          )}
                          {q.reward > 0 && <span className="muted small mono">{money(q.reward)}</span>}
                        </>
                      )}
                    </span>
                  </li>
                ))}
              </ul>
              {c.state === 'ready' && (
                <div className="chapter-finish">
                  <p>
                    All quests done. Close the chapter to hear the rest of the story{c.bonus ? ` and collect a ${money(c.bonus)} bonus` : ''}.
                  </p>
                  <button
                    type="button"
                    className="btn primary"
                    onClick={() => {
                      actions.claimQuest(c.id, `Chapter ${c.number}: ${c.title}`, c.bonus)
                      toast(`Chapter ${c.number} complete: +${money(c.bonus)}`)
                    }}
                  >
                    <ScrollText size={16} /> Finish chapter {c.number}
                  </button>
                </div>
              )}
              {c.state === 'claimed' && <blockquote className="story outro">{c.outro}</blockquote>}
            </>
          )}
        </Section>
      ))}
    </div>
  )
}

/** Compact "current quest" block for the dashboard. */
export function QuestCard() {
  const { state } = useBank()
  const c = currentChapter(state)
  const next = c.quests.find((q) => q.state === 'ready') ?? c.quests.find((q) => q.state === 'active')
  const done = c.state === 'claimed'
  return (
    <Section
      title="Your quest"
      action={
        <Link to="/quests" className="link-btn">
          Journal
        </Link>
      }
    >
      <div className="quest-card">
        <span className="chapter-num">
          Chapter {c.number} · {c.title}
        </span>
        {done ? (
          <strong>You hold the Seal of Varnholm. The story is complete.</strong>
        ) : c.state === 'ready' ? (
          <>
            <strong>Chapter complete</strong>
            <small className="muted">Finish it in your journal to collect {money(c.bonus)}</small>
          </>
        ) : next ? (
          <>
            <strong>{next.title}</strong>
            <small className="muted">{next.state === 'ready' ? 'Ready to claim in your journal' : next.hint}</small>
            {next.state === 'active' && next.target > 1 && <Progress value={next.current / next.target} label="Quest progress" />}
          </>
        ) : null}
      </div>
    </Section>
  )
}
