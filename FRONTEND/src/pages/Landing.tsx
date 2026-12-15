import { Suspense, lazy, useEffect, useState, type ReactNode } from 'react'
import { Icon, type IconName } from '../components/icons'
import { StatusPill } from '../components/ui'
import { AuthFrame } from './Auth'

// the interpreter preview loads only on wide screens, as on the sign-in page
const AuthPreview = lazy(() => import('./AuthPreview'))

function useDesktop() {
  const [on, setOn] = useState(() => window.matchMedia('(min-width: 1024px)').matches)
  useEffect(() => {
    const mq = window.matchMedia('(min-width: 1024px)')
    const f = () => setOn(mq.matches)
    mq.addEventListener('change', f)
    return () => mq.removeEventListener('change', f)
  }, [])
  return on
}

const STAGES = [
  { title: 'Functions', objectives: 8 },
  { title: 'Pointers', objectives: 7 },
  { title: 'Parameter Passing', objectives: 8 },
]

/** One card of the overview grid; `wide` spans two columns on large screens. */
function Card({ icon, title, wide, children }: { icon: IconName; title: string; wide?: boolean; children: ReactNode }) {
  return (
    <li className={`cf-panel flex flex-col gap-3 p-6 transition-colors duration-200 hover:border-line-strong ${wide ? 'lg:col-span-2' : ''}`}>
      <span aria-hidden className="flex h-10 w-10 items-center justify-center rounded-md bg-accent-soft text-accent"><Icon name={icon} size={20} /></span>
      <h3 className="text-lg font-semibold leading-snug">{title}</h3>
      {children}
    </li>
  )
}

/** The public front page: what CForge is, and the way in (Log in / Create account). Signed-in students never see it. */
export default function Landing() {
  const desktop = useDesktop()
  const body = 'text-base leading-relaxed text-ink-muted'
  return (
    <AuthFrame actions={<a href="#/login" className="btn btn-outline">Log in</a>}>
      <main id="main" className="mx-auto max-w-[1200px] px-4 pb-16 sm:px-6">
        <section className="grid items-center gap-x-16 gap-y-10 py-12 lg:grid-cols-[minmax(0,1fr)_minmax(0,30rem)] lg:py-20" aria-labelledby="landing-title">
          <div className="auth-enter max-w-xl space-y-6">
            <h1 id="landing-title" className="text-[2.25rem] font-semibold leading-[1.1] tracking-[-0.02em] [text-wrap:balance] sm:text-[3rem]">Learn C by watching it run, then by writing it on your own</h1>
            <p className="text-lg leading-relaxed text-ink-muted">CForge is adaptive practice for functions, pointers and parameter passing. It finds the exact skill that is weak, shows memory step by step, and moves on only when you can do it without help.</p>
            <div className="flex flex-wrap items-center gap-x-6 gap-y-3">
              <a href="#/register" className="btn btn-primary min-h-11 px-6 transition-transform active:translate-y-px">Get started</a>
              <a href="#/login" className="inline-flex min-h-11 items-center font-medium text-accent hover:underline">I already have an account</a>
            </div>
          </div>
          {desktop && (
            <div className="auth-enter" style={{ animationDelay: '120ms' }}>
              <Suspense fallback={<div className="cf-panel h-[22rem]" />}><AuthPreview /></Suspense>
            </div>
          )}
        </section>

        <section className="border-t border-line pt-14" aria-labelledby="landing-features">
          <div className="mb-8 max-w-2xl space-y-2">
            <h2 id="landing-features" className="text-2xl font-semibold leading-tight">What CForge does</h2>
            <p className={body}>Every part of the path is built around one question: can you do this on your own yet?</p>
          </div>
          <ul className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
            <Card icon="route" title="Three stages, 23 objectives" wide>
              <p className={body}>Each objective opens when the skills it builds on are at Applying Independently, so you never practise on a shaky base.</p>
              <ol className="mt-auto flex flex-wrap items-center gap-2 pt-2" aria-label="Stages">
                {STAGES.map((s, i) => (
                  <li key={s.title} className="flex items-center gap-2">
                    {i > 0 && <Icon name="chevronRight" size={16} className="hidden text-ink-faint sm:block" />}
                    <span className="rounded-md border border-line bg-sunken px-3 py-2 text-sm"><span className="font-medium text-ink">{s.title}</span> <span className="text-ink-muted">{s.objectives} objectives</span></span>
                  </li>
                ))}
              </ol>
            </Card>
            <Card icon="terminal" title="Starts where you are">
              <p className={body}>A short hands-on skill check sets your starting point for each objective. There are no multiple-choice questions.</p>
            </Card>
            <Card icon="layers" title="See memory as it runs">
              <p className={body}>Step through a program line by line: each call’s frame, every pointer arrow and every block on the heap.</p>
            </Card>
            <Card icon="problem" title="Feedback on the exact skill">
              <p className={body}>A failed test names the skill it checks. A mistake that repeats starts a short reinforcement round.</p>
            </Card>
            <Card icon="flask" title="18 laboratory experiments">
              <p className={body}>Change one setting, predict what will happen, run it, and watch what changes in memory.</p>
            </Card>
            <Card icon="check" title="Competency you can show" wide>
              <p className={body}>Demonstrated Competency needs activities you have not seen before, completed without help. Hints and the tutor are there when you need them; they are recorded as guided work.</p>
              <ul className="mt-auto flex flex-wrap gap-2 pt-2" aria-label="Status names">
                {(['not_assessed', 'needs_development', 'developing', 'applying', 'demonstrated', 'needs_reinforcement'] as const).map((s) => <li key={s}><StatusPill status={s} /></li>)}
              </ul>
            </Card>
            <Card icon="chart" title="Your progress in one place">
              <p className={body}>Learning Analytics shows each module and objective, where you needed help, and what to work on next.</p>
            </Card>
          </ul>
        </section>

        <section className="mt-16 flex flex-col items-start gap-5 rounded-[10px] border border-line bg-surface p-8 sm:flex-row sm:items-center sm:justify-between" aria-labelledby="landing-start">
          <div className="space-y-1">
            <h2 id="landing-start" className="text-xl font-semibold">Start with the skill check</h2>
            <p className={body}>Short hands-on items in three stages. Anything you have not learned yet, you can skip.</p>
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <a href="#/register" className="btn btn-primary min-h-11 px-6">Create an account</a>
            <a href="#/login" className="btn btn-outline min-h-11">Log in</a>
          </div>
        </section>
      </main>
      <footer className="mx-auto max-w-[1200px] px-4 sm:px-6"><p className="border-t border-line py-6 text-sm text-ink-muted">CForge, adaptive C skill development</p></footer>
    </AuthFrame>
  )
}
