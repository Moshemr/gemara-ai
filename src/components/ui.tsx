import { useEffect, useRef, type ReactNode } from 'react'
import { X } from 'lucide-react'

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
