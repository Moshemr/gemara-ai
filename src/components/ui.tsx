import { useEffect, useRef, type ReactNode } from 'react'
import { X } from 'lucide-react'
import { kinds, type Step } from '../data/megillah/lessons.ts'

export function Modal({
  title,
  close,
  children,
  wide = false,
}: {
  title: string
  close: () => void
  children: ReactNode
  wide?: boolean
}) {
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const el = ref.current!
    el.showModal()
    el.querySelector<HTMLInputElement>('[data-focus]')?.focus()
    return () => el.close()
  }, [])
  return (
    <dialog
      ref={ref}
      className={wide ? 'wide' : ''}
      aria-label={title}
      onCancel={close}
      onClick={(e) => {
        if (e.target === e.currentTarget) close()
      }}
    >
      <div className="modalShell">
        <div className="row modalHeader">
          <h2>{title}</h2>
          <button className="icon" title="סגירה" aria-label="סגירה" onClick={close}>
            <X />
          </button>
        </div>
        <div className="modalBody">{children}</div>
      </div>
    </dialog>
  )
}

export function Badge({ kind }: { kind: Step['kind'] }) {
  return <span className={'badge ' + kind}>{kinds[kind]}</span>
}
export function Ornament() {
  return (
    <div className="ornament" aria-hidden>
      <svg viewBox="0 0 54 16">
        <path
          fill="currentColor"
          d="M16 8l4-2 4 2-4 2zm14 0 4-2 4 2-4 2zM22 8l5-6 5 6-5 6zM0 8l12-1 3 1-3 1zm54 0L42 7l-3 1 3 1z"
        />
      </svg>
    </div>
  )
}
