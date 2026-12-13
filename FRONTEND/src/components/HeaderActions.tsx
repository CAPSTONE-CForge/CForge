import * as DropdownMenu from '@radix-ui/react-dropdown-menu'
import * as Toggle from '@radix-ui/react-toggle'
import { logout, saveSettings, useApp } from '../state/store'
import { Icon } from './icons'
import { Tip, navigate } from './primitives'

/** Theme toggle and account menu: at the bottom of the sidebar on desktop, in the phone top bar, and in the activity
 *  page's header card. `rail`: the collapsed sidebar, icons only with tooltips. */
export function HeaderActions({ sidebar, rail }: { sidebar?: boolean; rail?: boolean } = {}) {
  const student = useApp((s) => s.student)!
  const theme = useApp((s) => s.settings.theme)
  const item = 'flex min-h-[44px] cursor-pointer items-center gap-2 rounded px-2 outline-none data-[highlighted]:bg-sunken'
  return (
    <>
      <Tip label={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'} side={sidebar ? 'right' : 'bottom'}>
        <Toggle.Root pressed={theme === 'dark'} onPressedChange={(p) => void saveSettings({ theme: p ? 'dark' : 'light' })} aria-label="Toggle dark mode" className="btn btn-ghost btn-sm w-10 px-0 data-[state=on]:text-ink">
          <Icon name={theme === 'dark' ? 'sun' : 'moon'} size={18} />
        </Toggle.Root>
      </Tip>
      <DropdownMenu.Root>
        <Tip label="Account menu" side="right" off={!rail}>
          <DropdownMenu.Trigger asChild>
            <button className={`btn btn-ghost btn-sm gap-2 ${sidebar && !rail ? 'min-w-0 flex-1 justify-start px-2.5' : ''}`} aria-label="Account menu"><Icon name="user" size={18} /><span className={rail ? 'sr-only' : sidebar ? 'truncate' : 'hidden max-w-[10rem] truncate sm:inline'}>{student.displayName}</span></button>
          </DropdownMenu.Trigger>
        </Tip>
        <DropdownMenu.Portal>
          <DropdownMenu.Content side={sidebar ? 'top' : 'bottom'} align={sidebar ? 'start' : 'end'} sideOffset={6} className="z-[60] min-w-48 rounded-md border border-line-strong bg-surface p-1 text-sm shadow-[var(--shadow-overlay)]">
            <DropdownMenu.Label className="px-2 py-1.5 text-xs text-ink-faint">{student.email}</DropdownMenu.Label>
            <DropdownMenu.Item className={item} onSelect={() => navigate('/settings')}><Icon name="gear" size={16} />Profile and Settings</DropdownMenu.Item>
            <DropdownMenu.Separator className="my-1 h-px bg-line" />
            <DropdownMenu.Item className={item} onSelect={() => void logout()}>Sign out</DropdownMenu.Item>
          </DropdownMenu.Content>
        </DropdownMenu.Portal>
      </DropdownMenu.Root>
    </>
  )
}
