import { useEffect, useRef, type ReactNode } from 'react'
import { X } from 'lucide-react'

export function Modal({
  title,
  close,
  children,
  wide = false,
  sheet = false,
}: {
  title: string
  close: () => void
  children: ReactNode
  wide?: boolean
  sheet?: boolean
}) {
  const swipe = useRef<number | null>(null)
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
      className={wide ? 'wide' : sheet ? 'bottomSheet' : ''}
      aria-label={title}
      onCancel={close}
      onClick={(e) => {
        if (e.target === e.currentTarget) close()
      }}
    >
      <div className="modalShell">
        <div
          className="row modalHeader"
          onTouchStart={
            sheet
              ? (e) => {
                  swipe.current = e.touches.length === 1 ? e.touches[0].clientY : null
                }
              : undefined
          }
          onTouchEnd={
            sheet
              ? (e) => {
                  if (swipe.current !== null && e.changedTouches[0].clientY - swipe.current > 80) close()
                  swipe.current = null
                }
              : undefined
          }
        >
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
