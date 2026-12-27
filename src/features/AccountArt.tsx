import { Flame } from 'lucide-react'
import { brand, dedication, slogan } from '../brand.ts'

export function Ornament({ className }: { className: string }) {
  return (
    <svg
      className={className}
      aria-hidden="true"
      viewBox="-185 -185 370 370"
      fill="none"
      stroke="currentColor"
      strokeWidth=".7"
    >
      {[112, 119, 129, 156, 164, 177].map((r) => (
        <circle key={r} r={r} />
      ))}
      {Array.from({ length: 32 }, (_, i) => (
        <g key={i} transform={'rotate(' + i * 11.25 + ')'}>
          <path d="M0 126Q42 73 0 42Q-42 73 0 126ZM0 150L-6 138L0 127L6 138ZM0 159V180" />
          <path d="M0 136L2 139L0 142L-2 139Z" fill="currentColor" />
        </g>
      ))}
    </svg>
  )
}

export function AccountBrand() {
  return (
    <div className="accountBrand">
      <img src="/learn/book.svg" alt="" />
      <span>
        <b>{brand}</b>
        <small>{slogan}</small>
      </span>
    </div>
  )
}

export function Dedication() {
  return (
    <div className="accountMemo">
      <Flame aria-hidden="true" />
      {dedication}
    </div>
  )
}
