import { Suspense, lazy, useEffect, useState } from 'react'
import { ConfirmHost } from '../components/confirm'
import { Link, Notice, navigate, useRoute } from '../components/primitives'
import { boot, saveSettings, useApp } from '../state/store'
import { recommend } from '../adaptive'
import Dashboard from '../pages/Dashboard'
import LearningPathPage from '../pages/LearningPath'
import { ModulePage, ObjectivePage } from '../pages/Module'
// pages that use the CodeMirror editor load on demand, keeping it out of the first download
const Workspace = lazy(() => import('../pages/Workspace'))
const DiagnosticPage = lazy(() => import('../pages/Diagnostic').then((m) => ({ default: m.DiagnosticPage })))
const QuickCheckPage = lazy(() => import('../pages/QuickCheck'))
const LabsIndex = lazy(() => import('../pages/Labs').then((m) => ({ default: m.LabsIndex })))
const LabPage = lazy(() => import('../pages/Labs').then((m) => ({ default: m.LabPage })))
import Integrated from '../pages/Integrated'
import Analytics from '../pages/Analytics'
import Settings from '../pages/Settings'
import AuthPage from '../pages/Auth'
import type { ModuleId, ObjectiveId } from '../services/api/types'

const NAV = [
  { to: '/', label: 'Dashboard', icon: '▦' },
  { to: '/path', label: 'My Learning Path', icon: '↗' },
  { to: '/module/functions', label: 'Functions', icon: 'ƒ' },
  { to: '/module/pointers', label: 'Pointers', icon: '*' },
  { to: '/module/params', label: 'Parameter Passing', icon: '⇄' },
  { to: '/labs', label: 'Interactive Laboratories', icon: '⚗' },
  { to: '/integrated', label: 'Integrated Challenges', icon: '◈' },
  { to: '/analytics', label: 'Learning Analytics', icon: '▤' },
  { to: '/settings', label: 'Profile and Settings', icon: '⚙' },
]

export default function App() {
  const phase = useApp((s) => s.phase)
  const error = useApp((s) => s.error)
  const theme = useApp((s) => s.settings.theme)
  useEffect(() => { void boot() }, [])
  useEffect(() => { document.documentElement.classList.toggle('dark', theme === 'dark') }, [theme])
  if (phase === 'booting' || phase === 'loading') return <div className="flex min-h-screen items-center justify-center text-sm text-slate-500" role="status">Loading CForge…</div>
  if (phase === 'error') return <div className="mx-auto mt-20 max-w-lg p-4"><Notice tone="rose" title="CForge could not start">{error}</Notice></div>
  if (phase === 'signed_out') return <AuthPage />
  return <Shell />
}

function Shell() {
  const route = useRoute()
  const student = useApp((s) => s.student)!
  const collapsed = useApp((s) => s.settings.sidebarCollapsed)
  const mode = useApp((s) => s.mode)
  const model = useApp((s) => s.model)!
  const content = useApp((s) => s.content)!
  const [mobileNav, setMobileNav] = useState(false)
  const [path] = route.split('?')
  const parts = path.split('/').filter(Boolean)
  const open = !collapsed
  const rem = model.remediation
  const rec = recommend(model, content)
  useEffect(() => setMobileNav(false), [route])

  let page
  switch (parts[0]) {
    case undefined: page = <Dashboard />; break
    case 'path': page = <LearningPathPage />; break
    case 'module': page = <ModulePage id={parts[1] as ModuleId} />; break
    case 'so': page = <ObjectivePage key={parts[1]} so={parts[1] as ObjectiveId} />; break
    case 'activity': page = <Workspace key={parts[1]} aid={parts[1]} />; break
    case 'diagnostic': page = <DiagnosticPage />; break
    case 'check': page = <QuickCheckPage />; break
    case 'labs': page = parts[1] ? <LabPage key={parts[1] + '/' + (parts[2] ?? '')} module={parts[1] as ModuleId} exp={parts[2]} /> : <LabsIndex />; break
    case 'integrated': page = <Integrated />; break
    case 'analytics': page = <Analytics />; break
    case 'settings': page = <Settings />; break
    default: page = <Notice tone="amber" title="Page not found">That address does not exist. <Link to="/" className="underline">Go to the dashboard</Link>.</Notice>
  }
  const isActive = (to: string) => (to === '/' ? path === '/' || path === '' : path.startsWith(to))
  const wide = parts[0] === 'activity'

  const sidebar = (
    <nav className="flex h-full flex-col gap-1 p-3" aria-label="Main navigation">
      <Link to="/" className="mb-3 flex items-center gap-2 px-2">
        <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-gradient-to-br from-brand-500 to-violet-600 font-bold text-white" aria-hidden>C</span>
        {(open || mobileNav) && <span className="leading-tight"><span className="block text-sm font-bold">CForge</span><span className="block text-[10px] text-slate-500">Adaptive C skill development</span></span>}
      </Link>
      {NAV.map((n) => (
        <Link key={n.to} to={n.to} title={n.label} className={`group flex min-h-[44px] items-center gap-3 rounded-lg px-2.5 py-2 text-sm transition ${isActive(n.to) ? 'bg-brand-50 font-semibold text-brand-700 dark:bg-brand-950 dark:text-brand-200' : 'text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800'}`} aria-current={isActive(n.to) ? 'page' : undefined}>
          <span className="code w-5 text-center text-base" aria-hidden>{n.icon}</span>
          {(open || mobileNav) ? <span className="flex-1 truncate">{n.label}</span> : <span className="sr-only">{n.label}</span>}
        </Link>
      ))}
      <div className="mt-auto space-y-2">
        {(open || mobileNav) && student.demo && <div className="rounded-lg bg-amber-50 p-2 text-[11px] text-amber-800 dark:bg-amber-950 dark:text-amber-200">Demo data — simulated student (scenario {student.demo.scenario}).</div>}
        <button className="btn-ghost btn-sm hidden min-h-[44px] w-full lg:flex" onClick={() => void saveSettings({ sidebarCollapsed: !collapsed })} aria-label={open ? 'Collapse sidebar' : 'Expand sidebar'} aria-expanded={open}>{open ? '« Collapse' : '»'}</button>
      </div>
    </nav>
  )

  return (
    <div className="min-h-screen">
      <a href="#main" className="sr-only focus:not-sr-only focus:fixed focus:left-2 focus:top-2 focus:z-50 focus:rounded focus:bg-white focus:p-2">Skip to content</a>
      <aside className={`fixed inset-y-0 left-0 z-30 hidden border-r border-slate-200 bg-white transition-all dark:border-slate-800 dark:bg-slate-900 lg:block ${open ? 'w-60' : 'w-16'}`}>{sidebar}</aside>
      {mobileNav && (
        <div className="fixed inset-0 z-40 lg:hidden" onClick={() => setMobileNav(false)}>
          <div className="absolute inset-0 bg-slate-900/40" />
          <aside className="absolute inset-y-0 left-0 w-64 border-r border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900" onClick={(e) => e.stopPropagation()}>{sidebar}</aside>
        </div>
      )}
      <div className={`transition-all ${open ? 'lg:pl-60' : 'lg:pl-16'}`}>
        <header className="sticky top-0 z-20 flex items-center gap-3 border-b border-slate-200 bg-white/90 px-4 py-2.5 backdrop-blur dark:border-slate-800 dark:bg-slate-950/90">
          <button className="btn-ghost btn-sm min-h-[44px] lg:hidden" onClick={() => setMobileNav(true)} aria-label="Open navigation">☰</button>
          {rem ? (
            <div className="flex min-w-0 flex-1 flex-wrap items-center gap-2 rounded-lg bg-amber-50 px-3 py-1.5 text-xs text-amber-900 dark:bg-amber-950 dark:text-amber-100" role="status" data-testid="remediation-banner">
              <span className="font-semibold">Reinforcement in progress:</span>
              <span className="min-w-0 truncate">“{content.subSkills[rem.subSkill]?.label}” (SO {rem.objective}) · {rem.stage === 'confirm' ? 'quick check pending' : rem.stage === 'reinforce' ? `${rem.achieved} of ${rem.needed} independent successes` : rem.stage === 'integration' ? `integration practice ${rem.integrationAchieved} of ${rem.integrationNeeded}` : 'ready to resume'} · original challenge “{content.activities[rem.originActivityId]?.title}” saved</span>
              <button className="ml-auto min-h-[36px] shrink-0 rounded-md bg-amber-600 px-2 py-1 font-semibold text-white hover:bg-amber-700" onClick={() => navigate(rec.route)}>{rec.action}</button>
            </div>
          ) : (
            <div className="flex-1 truncate text-xs text-slate-500">{student.displayName}{student.demo ? ' · Demo data — simulated student' : ''} · {mode === 'mock' ? 'mock mode: progress saved in this browser' : 'connected to the CForge server'}</div>
          )}
          <button className="btn-ghost btn-sm min-h-[44px]" onClick={() => void saveSettings({ theme: document.documentElement.classList.contains('dark') ? 'light' : 'dark' })} aria-label="Toggle dark mode">◐</button>
        </header>
        <ConfirmHost />
        <main id="main" className={`mx-auto p-4 ${wide ? 'max-w-[1800px]' : 'max-w-6xl'} sm:p-6`}><Suspense fallback={<div className="text-sm text-slate-500" role="status">Loading…</div>}>{page}</Suspense></main>
      </div>
    </div>
  )
}
