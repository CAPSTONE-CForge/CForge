import { Suspense, lazy, useEffect, useState, type CSSProperties } from 'react'
import * as Dialog from '@radix-ui/react-dialog'
import * as DropdownMenu from '@radix-ui/react-dropdown-menu'
import * as Toggle from '@radix-ui/react-toggle'
import { Toaster, toast } from 'sonner'
import { ConfirmHost } from '../components/confirm'
import { Icon, type IconName } from '../components/icons'
import { Link, Notice, Tip, navigate, useRoute } from '../components/primitives'
import { boot, logout, saveSettings, syncOutbox, useApp } from '../state/store'
import { recommend } from '../adaptive'
import Dashboard from '../pages/Dashboard'
import LearningPathPage from '../pages/LearningPath'
import { ModulePage, ObjectivePage } from '../pages/Module'
// dev-only design-token preview at #/tokens (compiled out of production builds)
const TokenPreview = import.meta.env.DEV ? lazy(() => import('../pages/TokenPreview')) : null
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
import { VerifyLanding, VerifyPage } from '../pages/Verify'
import { ForgotPasswordPage, ResetPasswordPage } from '../pages/Account'
import type { ModuleId, ObjectiveId } from '../services/api/types'

type NavItem = { to: string; label: string; icon: IconName }
const NAV_GROUPS: { title: string; items: NavItem[] }[] = [
  { title: 'Learn', items: [
    { to: '/', label: 'Dashboard', icon: 'dashboard' },
    { to: '/path', label: 'My Learning Path', icon: 'route' },
  ] },
  { title: 'Modules', items: [
    { to: '/module/functions', label: 'Functions', icon: 'function' },
    { to: '/module/pointers', label: 'Pointers', icon: 'pointer' },
    { to: '/module/params', label: 'Parameter Passing', icon: 'swap' },
  ] },
  { title: 'Practice', items: [
    { to: '/labs', label: 'Interactive Laboratories', icon: 'flask' },
    { to: '/integrated', label: 'Integrated Challenges', icon: 'layers' },
  ] },
  { title: 'You', items: [
    { to: '/analytics', label: 'Learning Analytics', icon: 'chart' },
    { to: '/settings', label: 'Profile and Settings', icon: 'gear' },
  ] },
]

const TOASTER_STYLE = {
  '--normal-bg': 'var(--surface)',
  '--normal-text': 'var(--ink)',
  '--normal-border': 'var(--line-strong)',
  '--border-radius': '6px',
} as CSSProperties

export default function App() {
  const theme = useApp((s) => s.settings.theme)
  useEffect(() => { void boot() }, [])
  useEffect(() => { document.documentElement.classList.toggle('dark', theme === 'dark') }, [theme])
  // one toaster for every screen, so a toast survives a change of screen (e.g. "Email verified" after the link)
  return <><Screen /><Toaster position="top-right" offset={64} theme={theme} style={TOASTER_STYLE} /></>
}

function Screen() {
  const phase = useApp((s) => s.phase)
  const mode = useApp((s) => s.mode)
  const error = useApp((s) => s.error)
  const route = useRoute()
  const loading = <div className="flex min-h-screen items-center justify-center text-sm text-ink-muted" role="status">Loading CForge…</div>
  if (TokenPreview && window.location.hash === '#/tokens') return <Suspense fallback={null}><TokenPreview /></Suspense>
  if (phase === 'booting') return loading
  if (phase === 'error') return <div className="mx-auto mt-20 max-w-lg p-4"><Notice tone="rose" title="CForge could not start">{error} Reload the page; if it keeps happening, check your connection and try again.</Notice></div>
  // API mode only: the emailed link works signed in or not, and stays mounted while it loads the app (so it runs once)
  if (mode === 'api' && route.startsWith('/verify-email')) return <VerifyLanding key={route} token={new URLSearchParams(route.split('?')[1] ?? '').get('token') ?? ''} />
  // API mode only (demo mode sends no email): the reset link and the page that asks for one work signed in or not
  if (mode === 'api' && route.startsWith('/reset-password')) return <ResetPasswordPage key={route} token={new URLSearchParams(route.split('?')[1] ?? '').get('token') ?? ''} />
  if (mode === 'api' && route === '/forgot-password') return <ForgotPasswordPage />
  if (phase === 'loading') return loading
  // while unverified, every other route shows the Verify page
  if (phase === 'signed_out') return <AuthPage />
  if (phase === 'unverified') return <VerifyPage />
  return <Shell />
}

const CRUMB_LABEL: Record<string, string> = { path: 'My Learning Path', labs: 'Interactive Laboratories', integrated: 'Integrated Challenges', analytics: 'Learning Analytics', settings: 'Profile and Settings', diagnostic: 'Skill check', check: 'Quick check' }

/** Where am I: Dashboard / Module / Objective / Activity, each part a link except the current page. */
function Crumbs({ parts }: { parts: string[] }) {
  const catalog = useApp((s) => s.catalog)!
  const content = useApp((s) => s.content)!
  const modTitle = (id: string) => catalog.modules.find((m) => m.id === id)?.title ?? id
  const trail: { label: string; to?: string }[] = [{ label: 'Dashboard', to: '/' }]
  const [kind, id] = parts
  if (kind === 'module') trail.push({ label: modTitle(id) })
  else if (kind === 'so' || kind === 'activity') {
    const so = (kind === 'so' ? id : content.activities[id]?.objective) as ObjectiveId | undefined
    const obj = so ? content.objectives[so] : undefined
    if (obj) trail.push({ label: modTitle(obj.module), to: `/module/${obj.module}` })
    if (kind === 'so') trail.push({ label: `SO ${id}` })
    else { trail.push({ label: `SO ${so}`, to: `/so/${so}` }); trail.push({ label: content.activities[id]?.title ?? id }) }
  } else if (kind === 'labs' && id) { trail.push({ label: 'Interactive Laboratories', to: '/labs' }); trail.push({ label: modTitle(id) }) }
  else trail.push({ label: CRUMB_LABEL[kind] ?? kind })
  return (
    <nav aria-label="Breadcrumb" className="mb-4 text-sm text-ink-muted">
      <ol className="flex flex-wrap items-center gap-x-2 gap-y-1">
        {trail.map((t, i) => (
          <li key={i} className="flex items-center gap-2">
            {i > 0 && <span aria-hidden className="text-ink-faint">/</span>}
            {t.to ? <Link to={t.to} className="hover:text-ink hover:underline">{t.label}</Link> : <span aria-current="page" className="text-ink">{t.label}</span>}
          </li>
        ))}
      </ol>
    </nav>
  )
}

function useOnline() {
  const [on, setOn] = useState(() => globalThis.navigator?.onLine ?? true)
  useEffect(() => {
    const f = () => setOn(navigator.onLine)
    addEventListener('online', f)
    addEventListener('offline', f)
    return () => { removeEventListener('online', f); removeEventListener('offline', f) }
  }, [])
  return on
}

/** API mode: send the work kept on this device, and say what happened to queued submissions. */
function sync() {
  void syncOutbox().then((r) => {
    if (r.checked) toast.success(r.checked === 1 ? 'Your saved submission was checked' : `${r.checked} saved submissions were checked`, { description: `${r.passed} of ${r.checked} passed. Open the activity to see the feedback.` })
    for (const x of r.refused) toast.error('A saved submission was not checked', { description: x.reason })
  }).catch(() => undefined)
}

/** API mode: shown while the device is offline or still holds work the server does not have yet. */
function ConnectionBar() {
  const online = useOnline()
  const kept = useApp((s) => s.outbox)
  useEffect(() => {
    sync() // leftovers from an earlier visit
    addEventListener('online', sync)
    return () => removeEventListener('online', sync)
  }, [])
  if (online && !kept.drafts && !kept.submissions) return null
  const queued = kept.submissions ? ` ${kept.submissions} submission${kept.submissions === 1 ? '' : 's'} will be checked when the connection is back.` : ''
  return (
    <div role="status" data-testid="connection-bar" className="flex flex-wrap items-center gap-x-3 gap-y-1 border-b border-line bg-sunken px-4 py-1.5 text-sm text-ink-muted">
      <span>{online ? 'Some of your work is saved only on this device.' : 'You are offline. Your code is saved on this device.'}{queued}</span>
      {online && <button className="font-medium text-accent hover:underline" onClick={sync}>Send now</button>}
    </div>
  )
}

function Shell() {
  const route = useRoute()
  const student = useApp((s) => s.student)!
  const collapsed = useApp((s) => s.settings.sidebarCollapsed)
  const theme = useApp((s) => s.settings.theme)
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
  // the Workspace's fixed bottom panel needs to know where the sidebar ends
  useEffect(() => {
    document.documentElement.style.setProperty('--sidebar-w', open ? '15rem' : '4rem')
  }, [open])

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

  const sidebar = (wideNav: boolean) => (
    <nav className="flex h-full flex-col gap-1 p-3" aria-label="Main navigation">
      <Link to="/" className="mb-3 flex items-center gap-2 px-2">
        <span className="flex h-8 w-8 items-center justify-center rounded-md bg-accent font-semibold text-accent-ink" aria-hidden>C</span>
        {wideNav ? <span className="leading-tight"><span className="block text-base font-semibold">CForge</span><span className="block text-xs text-ink-muted">Adaptive C skill development</span></span> : <span className="sr-only">CForge home</span>}
      </Link>
      {NAV_GROUPS.map((g, gi) => (
        <div key={g.title} className={gi ? 'mt-3' : ''} role="group" aria-label={g.title}>
          {wideNav ? <div className="px-2.5 pb-1 text-xs font-medium text-ink-muted">{g.title}</div> : gi > 0 && <div className="mx-2 mb-2 h-px bg-line" aria-hidden />}
          <div className="flex flex-col gap-1">
            {g.items.map((n) => {
              const link = (
                <Link key={n.to} to={n.to} className={`flex min-h-[44px] items-center gap-3 rounded-md px-2.5 text-sm transition-colors ${isActive(n.to) ? 'bg-accent-soft font-medium text-ink shadow-[inset_3px_0_0_var(--accent)]' : 'text-ink-muted hover:bg-sunken hover:text-ink'}`}>
                  <Icon name={n.icon} />
                  {wideNav ? <span className="flex-1 truncate">{n.label}</span> : <span className="sr-only">{n.label}</span>}
                </Link>
              )
              return wideNav ? link : <Tip key={n.to} label={n.label} side="right">{link}</Tip>
            })}
          </div>
        </div>
      ))}
      <div className="mt-auto space-y-2">
        {wideNav && student.demo && <div className="rounded-md border border-warn bg-warn-soft p-2 text-sm text-warn">Demo data — simulated student (scenario {student.demo.scenario}).</div>}
        <button className="btn btn-ghost btn-sm hidden w-full lg:flex" onClick={() => void saveSettings({ sidebarCollapsed: !collapsed })} aria-label={open ? 'Collapse sidebar' : 'Expand sidebar'} aria-expanded={open}>
          <Icon name={open ? 'collapse' : 'expand'} />{open && <span>Collapse</span>}
        </button>
      </div>
    </nav>
  )

  return (
    <div className="relative min-h-screen">
      {/* full-height sidebar background, so it also fills a full-page capture */}
      <div aria-hidden className={`absolute inset-y-0 left-0 hidden border-r border-line bg-surface lg:block ${open ? 'w-60' : 'w-16'}`} />
      <a href="#main" className="sr-only focus:not-sr-only focus:fixed focus:left-2 focus:top-2 focus:z-50 focus:rounded focus:bg-surface focus:p-2">Skip to content</a>
      <aside className={`fixed inset-y-0 left-0 z-30 hidden border-r border-line bg-surface lg:block ${open ? 'w-60' : 'w-16'}`}>{sidebar(open)}</aside>
      <Dialog.Root open={mobileNav} onOpenChange={setMobileNav}>
        <Dialog.Portal>
          <Dialog.Overlay className="fixed inset-0 z-40 bg-[rgba(15,20,32,0.5)] lg:hidden" />
          <Dialog.Content aria-describedby={undefined} className="fixed inset-y-0 left-0 z-50 w-64 border-r border-line bg-surface outline-none lg:hidden">
            <Dialog.Title className="sr-only">Navigation</Dialog.Title>
            {sidebar(true)}
          </Dialog.Content>
        </Dialog.Portal>
      </Dialog.Root>
      <div className={open ? 'lg:pl-60' : 'lg:pl-16'}>
        <header className="sticky top-0 z-20 flex items-center gap-3 border-b border-line bg-surface px-4 py-2">
          <button className="btn btn-ghost btn-sm w-10 px-0 lg:hidden" onClick={() => setMobileNav(true)} aria-label="Open navigation"><Icon name="menu" size={20} /></button>
          {rem ? (
            <div className="cf-notice flex min-w-0 flex-1 flex-wrap items-center gap-x-3 gap-y-1" data-tone="warn" role="status" data-testid="remediation-banner">
              <b className="cf-notice-title !inline">Reinforcement in progress:</b>
              <span className="min-w-[14rem] flex-1">
                {rem.stage === 'confirm'
                  ? <>This mistake is about “{content.subSkills[rem.subSkill]?.label}” (from SO {rem.objective}). Let’s do a quick check on it first. Original challenge “{content.activities[rem.originActivityId]?.title}” saved.</>
                  : <>“{content.subSkills[rem.subSkill]?.label}” · {rem.stage === 'reinforce' ? (rem.phase === 'check' ? `check (cycle ${rem.failedCycles + 1} of ${model.thresholds.remediationCycles}): one activity you have not seen, no help` : `round ${rem.failedCycles + 1}: practice ${rem.achieved} of ${rem.needed}, then a check`) : rem.stage === 'integration' ? `integration practice ${rem.integrationAchieved} of ${rem.integrationNeeded}` : rem.cycleLimit ? 'not verified after the cycle limit; talk with your instructor; challenge open again' : 'ready to resume'} · original challenge “{content.activities[rem.originActivityId]?.title}” saved</>}
              </span>
              <button className="btn btn-outline btn-sm shrink-0" onClick={() => navigate(rec.route)}>{rec.action}</button>
            </div>
          ) : (
            <div className="flex min-w-0 flex-1 items-center gap-2 text-xs text-ink-muted">
              {student.demo && <span className="truncate rounded border border-warn px-1.5 py-0.5 text-warn">Demo data — simulated student</span>}
              {mode === 'mock' ? <span className="shrink-0 rounded border border-line px-1.5 py-0.5" title="Progress is saved in this browser while the backend is being connected.">Demo mode</span> : <span className="truncate">Connected to the CForge server</span>}
            </div>
          )}
          <Tip label={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'} side="bottom">
            <Toggle.Root pressed={theme === 'dark'} onPressedChange={(p) => void saveSettings({ theme: p ? 'dark' : 'light' })} aria-label="Toggle dark mode" className="btn btn-ghost btn-sm w-10 px-0 data-[state=on]:text-ink">
              <Icon name={theme === 'dark' ? 'sun' : 'moon'} size={18} />
            </Toggle.Root>
          </Tip>
          <DropdownMenu.Root>
            <DropdownMenu.Trigger asChild>
              <button className="btn btn-ghost btn-sm gap-2" aria-label="Account menu"><Icon name="user" size={18} /><span className="hidden max-w-[10rem] truncate sm:inline">{student.displayName}</span></button>
            </DropdownMenu.Trigger>
            <DropdownMenu.Portal>
              <DropdownMenu.Content align="end" sideOffset={6} className="z-[60] min-w-48 rounded-md border border-line-strong bg-surface p-1 text-sm shadow-[var(--shadow-overlay)]">
                <DropdownMenu.Label className="px-2 py-1.5 text-xs text-ink-faint">{student.email}</DropdownMenu.Label>
                <DropdownMenu.Item className="flex min-h-[36px] cursor-pointer items-center gap-2 rounded px-2 outline-none data-[highlighted]:bg-sunken" onSelect={() => navigate('/settings')}><Icon name="gear" size={16} />Profile and Settings</DropdownMenu.Item>
                <DropdownMenu.Separator className="my-1 h-px bg-line" />
                <DropdownMenu.Item className="flex min-h-[36px] cursor-pointer items-center gap-2 rounded px-2 outline-none data-[highlighted]:bg-sunken" onSelect={() => void logout()}>Sign out</DropdownMenu.Item>
              </DropdownMenu.Content>
            </DropdownMenu.Portal>
          </DropdownMenu.Root>
        </header>
        {mode === 'api' && <ConnectionBar />}
        <ConfirmHost />
        <main id="main" className={`mx-auto p-4 ${wide ? 'max-w-[1800px]' : 'max-w-[1200px]'} sm:p-6`} style={wide ? { paddingBottom: 'var(--panel-space, 1.5rem)' } : undefined}>
          {parts.length > 0 && !wide && <Crumbs parts={parts} />}
          <Suspense fallback={<div className="space-y-3" role="status" aria-label="Loading page"><div className="h-10 w-1/3 animate-pulse rounded bg-sunken" /><div className="h-64 animate-pulse rounded-lg bg-sunken" /></div>}>{page}</Suspense>
        </main>
      </div>
    </div>
  )
}
