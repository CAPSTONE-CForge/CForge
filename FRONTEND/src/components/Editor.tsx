import { useEffect, useRef } from 'react'
import { EditorView, basicSetup } from 'codemirror'
import { cpp } from '@codemirror/lang-cpp'
import { EditorState, StateEffect, StateField, RangeSetBuilder } from '@codemirror/state'
import { Decoration, type DecorationSet, keymap } from '@codemirror/view'
import { indentLess, indentMore } from '@codemirror/commands'
import { HighlightStyle, syntaxHighlighting } from '@codemirror/language'
import { tags as t } from '@lezer/highlight'

// Syntax colours come from the design tokens, so light and dark need no separate theme.
const highlight = HighlightStyle.define([
  { tag: [t.keyword, t.controlKeyword, t.definitionKeyword, t.modifier], color: 'var(--accent)' },
  { tag: [t.typeName, t.standard(t.typeName)], color: 'var(--ink)', fontWeight: '500' },
  { tag: [t.string, t.character], color: 'var(--ok)' },
  { tag: [t.number, t.bool, t.null], color: 'var(--warn)' },
  { tag: [t.comment, t.lineComment, t.blockComment], color: 'var(--ink-faint)', fontStyle: 'italic' },
  { tag: [t.processingInstruction, t.meta], color: 'var(--ink-muted)' },
])

// Tab indents, but never traps the keyboard: Esc, then Tab, moves focus out of the editor (WCAG 2.1.2).
let tabLeaves = false
const tabKeys = keymap.of([
  { key: 'Escape', run: () => { tabLeaves = true; return true } },
  { key: 'Tab', run: (v) => { if (tabLeaves) { tabLeaves = false; return false } return indentMore(v) }, shift: (v) => { if (tabLeaves) { tabLeaves = false; return false } return indentLess(v) } },
])

/** The starter's own "write it here" comment: the place the answer goes, never the answer. */
export const SLOT_LINE = /^\s*\/\/.*(TODO|\bhere\b|described in the task)/
const slotField = StateField.define<DecorationSet>({
  create: (state) => slots(state),
  update: (deco, tr) => (tr.docChanged ? slots(tr.state) : deco),
  provide: (f) => EditorView.decorations.from(f),
})
function slots(state: EditorState) {
  const b = new RangeSetBuilder<Decoration>()
  for (let i = 1; i <= state.doc.lines; i++) {
    const line = state.doc.line(i)
    if (SLOT_LINE.test(line.text)) b.add(line.from, line.from, Decoration.line({ class: 'cf-line-slot' }))
  }
  return b.finish()
}

const setLines = StateEffect.define<{ hl?: number; err?: number }>()
const lineField = StateField.define<DecorationSet>({
  create: () => Decoration.none,
  update(deco, tr) {
    deco = deco.map(tr.changes)
    for (const e of tr.effects) {
      if (e.is(setLines)) {
        const b = new RangeSetBuilder<Decoration>()
        const doc = tr.state.doc
        const items: [number, string][] = []
        if (e.value.err && e.value.err <= doc.lines) items.push([e.value.err, 'cf-line-err'])
        if (e.value.hl && e.value.hl <= doc.lines && e.value.hl !== e.value.err) items.push([e.value.hl, 'cf-line-hl'])
        items.sort((a, c) => a[0] - c[0])
        for (const [ln, cls] of items) b.add(doc.line(ln).from, doc.line(ln).from, Decoration.line({ class: cls }))
        deco = b.finish()
      }
    }
    return deco
  },
  provide: (f) => EditorView.decorations.from(f),
})

export default function Editor({ value, onChange, readOnly, hlLine, errLine, jump, height = '100%', focusable, follow = true, wrap = false }: { value: string; onChange?: (v: string) => void; readOnly?: boolean; /** ignored: the theme follows the CSS variables */ dark?: boolean; hlLine?: number; errLine?: number; /** scroll to this line; a new object scrolls again */ jump?: { line: number }; height?: string; /** a read-only view that can still be reached with Tab and scrolled by keyboard */ focusable?: boolean; /** scroll to the highlighted line */ follow?: boolean; /** wrap long lines instead of scrolling sideways (off by default) */ wrap?: boolean }) {
  const host = useRef<HTMLDivElement>(null)
  const view = useRef<EditorView | null>(null)
  const cb = useRef(onChange)
  cb.current = onChange
  /** The execution marker: a bar at the left edge that glides to the line being executed. */
  const marker = useRef<HTMLDivElement | null>(null)
  useEffect(() => {
    const v = new EditorView({
      parent: host.current!,
      state: EditorState.create({
        doc: value,
        extensions: [
          basicSetup,
          tabKeys,
          EditorView.domEventHandlers({ blur: () => { tabLeaves = false } }),
          cpp(),
          lineField,
          slotField,
          EditorState.readOnly.of(!!readOnly),
          EditorView.editable.of(!readOnly),
          ...(focusable ? [EditorView.contentAttributes.of({ tabindex: '0', 'aria-readonly': 'true', 'aria-label': 'Program code, read only' })] : []),
          EditorView.updateListener.of((u) => { if (u.docChanged) cb.current?.(u.state.doc.toString()) }),
          syntaxHighlighting(highlight),
          EditorView.theme({ '&': { height } }),
          ...(wrap ? [EditorView.lineWrapping] : []),
        ],
      }),
    })
    view.current = v
    const m = document.createElement('div')
    m.className = 'cf-exec-marker'
    m.setAttribute('aria-hidden', 'true')
    m.style.cssText = 'top:0;opacity:0;z-index:250'
    v.scrollDOM.style.position = 'relative'
    v.scrollDOM.appendChild(m)
    marker.current = m
    return () => { marker.current = null; v.destroy() }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [readOnly])
  useEffect(() => {
    const v = view.current
    if (v && v.state.doc.toString() !== value) v.dispatch({ changes: { from: 0, to: v.state.doc.length, insert: value } })
  }, [value])
  useEffect(() => {
    view.current?.dispatch({ effects: setLines.of({ hl: hlLine, err: errLine }) })
    if (follow && hlLine && view.current && hlLine <= view.current.state.doc.lines) {
      const pos = view.current.state.doc.line(hlLine).from
      view.current.dispatch({ effects: EditorView.scrollIntoView(pos, { y: 'nearest' }) })
    }
    // the marker moves (with a transition) to the executing line, measured once CodeMirror has laid it out
    const v = view.current, m = marker.current
    if (!v || !m) return
    if (!hlLine || hlLine > v.state.doc.lines) { m.style.opacity = '0'; return }
    const from = v.state.doc.line(hlLine).from
    v.requestMeasure({
      read: (cm) => {
        const block = cm.lineBlockAt(from)
        return { top: cm.documentTop + block.top - cm.scrollDOM.getBoundingClientRect().top + cm.scrollDOM.scrollTop, height: block.height }
      },
      write: ({ top, height }) => { m.style.transform = `translateY(${top}px)`; m.style.height = `${height}px`; m.style.opacity = '1' },
    })
  }, [hlLine, errLine, value, readOnly]) // readOnly: the view is rebuilt, so mark it again
  useEffect(() => {
    const v = view.current
    if (v && jump && jump.line <= v.state.doc.lines) v.dispatch({ effects: EditorView.scrollIntoView(v.state.doc.line(jump.line).from, { y: 'center' }) })
  }, [jump])
  return <div ref={host} className="h-full min-h-0 overflow-hidden" aria-label="C code editor" />
}
