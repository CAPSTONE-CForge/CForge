import { Suspense, lazy, useEffect, useState, type CSSProperties } from 'react'
import * as Dialog from '@radix-ui/react-dialog'
import * as DropdownMenu from '@radix-ui/react-dropdown-menu'
import * as Toggle from '@radix-ui/react-toggle'
import { Toaster } from 'sonner'
import { ConfirmHost } from '../components/confirm'
import { Icon, type IconName } from '../components/icons'
import { Link, Notice, Tip, navigate, useRoute } from '../components/primitives'
import { boot, logout, saveSettings, useApp } from '../state/store'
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
import type { ModuleId, ObjectiveId } from '../services/api/types'

const NAV: { to: string; label: string; icon: IconName }[] = [
  { to: '/', label: 'Dashboard', icon: 'dashboard' },
  { to: '/path', label: 'My Learning Path', icon: 'route' },
  { to: '/module/functions', label: 'Functions', icon: 'function' },
  { to: '/module/pointers', label: 'Pointers', icon: 'pointer' },
  { to: '/module/params', label: 'Parameter Passing', icon: 'swap' },
  { to: '/labs', label: 'Interactive Laboratories', icon: 'flask' },
  { to: '/integrated', label: 'Integrated Challenges', icon: 'layers' },
  { to: '/analytics', label: 'Learning Analytics', icon: 'chart' },
  { to: '/settings', label: 'Profile and Settings', icon: 'gear' },
]

const TOASTER_STYLE = {
  '--normal-bg': 'var(--surface)',
  '--normal-text': 'var(--ink)',
  '--normal-border': 'var(--line-strong)',
  '--border-radius': '6px',
} as CSSProperties

export default function App() {
  const phase = useApp((s) => s.phase)
  const error = useApp((s) => s.error)
  const theme = useApp((s) => s.settings.theme)
  useEffect(() => { void boot() }, [])
  useEffect(() => { document.documentElement.classList.toggle('dark', theme === 'dark') }, [theme])
  if (TokenPreview && window.location.hash === '#/tokens') return <Suspense fallback={null}><TokenPreview /></Suspense>
  if (phase === 'booting' || phase === 'loading') return <div className="flex min-h-screen items-center justify-center text-sm text-ink-muted" role="status">Loading CForge…</div>
  if (phase === 'error') return <div className="mx-auto mt-20 max-w-lg p-4"><Notice tone="rose" title="CForge could not start">{error} Reload the page; if it keeps happening, check your connection and try again.</Notice></div>
  if (phase === 'signed_out') return <AuthPage />
  return <Shell />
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
      {NAV.map((n) => {
        const link = (
          <Link key={n.to} to={n.to} className={`flex min-h-[44px] items-center gap-3 rounded-md px-2.5 text-sm transition-colors ${isActive(n.to) ? 'bg-accent-soft font-medium text-ink shadow-[inset_3px_0_0_var(--accent)]' : 'text-ink-muted hover:bg-sunken hover:text-ink'}`}>
            <Icon name={n.icon} />
            {wideNav ? <span className="flex-1 truncate">{n.label}</span> : <span className="sr-only">{n.label}</span>}
          </Link>
        )
        return wideNav ? link : <Tip key={n.to} label={n.label} side="right">{link}</Tip>
      })}
      <div className="mt-auto space-y-2">
        {wideNav && student.demo && <div className="rounded-md border border-warn bg-warn-soft p-2 text-sm text-warn">Demo data — simulated student (scenario {student.demo.scenario}).</div>}
        <button className="btn btn-ghost btn-sm hidden w-full lg:flex" onClick={() => void saveSettings({ sidebarCollapsed: !collapsed })} aria-label={open ? 'Collapse sidebar' : 'Expand sidebar'} aria-expanded={open}>
          <Icon name={open ? 'collapse' : 'expand'} />{open && <span>Collapse</span>}
        </button>
      </div>
    </nav>
  )

  return (
    <div className="min-h-screen">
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
              <span className="min-w-0 flex-1">“{content.subSkills[rem.subSkill]?.label}” (SO {rem.objective}) · {rem.stage === 'confirm' ? 'quick check pending' : rem.stage === 'reinforce' ? `${rem.achieved} of ${rem.needed} independent successes` : rem.stage === 'integration' ? `integration practice ${rem.integrationAchieved} of ${rem.integrationNeeded}` : 'ready to resume'} · original challenge “{content.activities[rem.originActivityId]?.title}” saved</span>
              <button className="btn btn-primary btn-sm shrink-0" onClick={() => navigate(rec.route)}>{rec.action}</button>
            </div>
          ) : (
            <div className="min-w-0 flex-1 truncate text-sm text-ink-muted">{student.demo ? 'Demo data — simulated student · ' : ''}{mode === 'mock' ? 'Mock mode: progress is saved in this browser' : 'Connected to the CForge server'}</div>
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
        <ConfirmHost />
        <main id="main" className={`mx-auto p-4 ${wide ? 'max-w-[1800px]' : 'max-w-[1200px]'} sm:p-6`} style={wide ? { paddingBottom: 'var(--panel-space, 1.5rem)' } : undefined}>
          <Suspense fallback={<div className="space-y-3" role="status" aria-label="Loading page"><div className="h-10 w-1/3 animate-pulse rounded bg-sunken" /><div className="h-64 animate-pulse rounded-lg bg-sunken" /></div>}>{page}</Suspense>
        </main>
      </div>
      <Toaster position="top-right" offset={64} theme={theme} style={TOASTER_STYLE} />
    </div>
  )
}
