import { useRef, useEffect, type ReactNode } from 'react'
import { ChevronRight } from 'lucide-react'
import { AccountBrand, Dedication, Ornament } from './AccountArt.tsx'
import '../styles/account-screen.css'

export function AccountScreen({
  label,
  close,
  children,
  login = false,
  disabled = false,
}: {
  label: string
  close: () => void
  children: ReactNode
  login?: boolean
  disabled?: boolean
}) {
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const node = ref.current!
    node.showModal()
    return () => node.close()
  }, [])
  return (
    <dialog
      ref={ref}
      className={'accountScreen ' + (login ? 'loginScreen' : 'setupScreen')}
      aria-label={label}
      onCancel={(event) => {
        event.preventDefault()
        if (!disabled) close()
      }}
    >
      <div className="accountPage">
        <div className="accountBar">
          {!login && <AccountBrand />}
          <button type="button" className="accountBack" onClick={close} disabled={disabled}>
            <ChevronRight aria-hidden="true" />
            חזרה ללימוד
          </button>
        </div>
        {login ? (
          children
        ) : (
          <div className="setupBody">
            <Ornament className="accountOrn topOrn" />
            <Ornament className="accountOrn bottomOrn" />
            {children}
            <Dedication />
          </div>
        )}
      </div>
    </dialog>
  )
}
