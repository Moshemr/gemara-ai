import { useLayoutEffect, useRef, useState } from 'react'
import { NotebookPen, X } from 'lucide-react'
import { isTosafot, type Change, type Progress } from '../utils/state.ts'
import { NoteEditor } from './NoteEditor.tsx'

type Props = {
  id: string
  scope: string
  state: Progress
  change: Change
  error?: boolean
  close: () => void
}

export function FocusNote({ id, scope, state, change, error, close }: Props) {
  const dialog = useRef<HTMLDialogElement>(null)
  const [details, showDetails] = useState(false)
  const comment = isTosafot(id)
  const key = scope + ':' + id
  const title = comment ? 'הערה לתוספות' : 'הערה אישית'
  function dismiss() {
    // A resumed draft may have opened before its trigger was focused.
    const reader = dialog.current?.closest('.focusReader')
    dialog.current?.close()
    close()
    reader
      ?.querySelector<HTMLButtonElement>('button[aria-label="' + title + '"]')
      ?.focus({ preventScroll: true })
    if (document.activeElement === document.body)
      document.getElementById('focusTitle')?.focus({ preventScroll: true })
  }

  useLayoutEffect(() => {
    const node = dialog.current!
    const view = window.visualViewport
    // The mobile keyboard can shrink and pan the visual viewport while the
    // fixed-position layout viewport, including dvh, remains unchanged.
    function fit() {
      const w = view?.width ?? innerWidth
      const h = view?.height ?? innerHeight
      node.style.left = (view?.offsetLeft ?? 0) + w / 2 + 'px'
      node.style.top = (view?.offsetTop ?? 0) + h / 2 + 'px'
      node.style.setProperty('--note-width', w + 'px')
      node.style.setProperty('--note-height', h + 'px')
    }
    fit()
    node.showModal()
    node.querySelector('textarea')?.focus({ preventScroll: true })
    view?.addEventListener('resize', fit)
    view?.addEventListener('scroll', fit)
    window.addEventListener('resize', fit)
    return () => {
      view?.removeEventListener('resize', fit)
      view?.removeEventListener('scroll', fit)
      window.removeEventListener('resize', fit)
      node.close()
    }
  }, [key])

  return (
    <dialog
      ref={dialog}
      className="focusNote"
      aria-label={title}
      data-details={details}
      onFocus={(e) => {
        // Keep the edited field visible when the keyboard shortens the dialog.
        if (e.target instanceof HTMLInputElement) showDetails(true)
        if (e.target instanceof HTMLTextAreaElement) showDetails(false)
      }}
      onCancel={(e) => {
        e.preventDefault()
        dismiss()
      }}
      onKeyDown={(e) => {
        e.stopPropagation()
        if (e.key === 'Escape' && !e.nativeEvent.isComposing) {
          e.preventDefault()
          dismiss()
        }
      }}
      onTouchStart={(e) => e.stopPropagation()}
      onTouchEnd={(e) => e.stopPropagation()}
    >
      <div className="focusNoteBar">
        <h2>
          <NotebookPen aria-hidden="true" />
          {title}
        </h2>
        <button className="textButton" aria-expanded={details} onClick={() => showDetails(!details)}>
          {details ? 'חזרה להערה' : 'כותרת ותגיות'}
        </button>
        <button className="icon" aria-label="סגירת הערה" onClick={dismiss}>
          <X />
        </button>
      </div>
      <NoteEditor key={key} id={id} state={state} change={change} error={error} close={dismiss} />
    </dialog>
  )
}
