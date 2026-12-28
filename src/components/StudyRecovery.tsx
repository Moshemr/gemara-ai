import { Component, type ReactNode } from 'react'
import { reloadStudy } from '../features/Install.tsx'
import { brand, domain, slogan } from '../brand.ts'

// Keep the replaceable status text inside a stable outer element. Browser
// translation and other DOM helpers can wrap the status while sign-in resolves.
export function StudyLoading({ children }: { children: ReactNode }) {
  return (
    <div translate="no">
      <div className="studyLoading" role="status">
        <p>
          {brand} | <bdi>{domain}</bdi>
        </p>
        {children}
        <button className="secondary" onClick={reloadStudy}>
          טעינה מחדש
        </button>
      </div>
    </div>
  )
}

export function StudyRecovery({ learn }: { learn?: () => void }) {
  return (
    <main className="studyRecovery" role="alert">
      <img src="/learn/book.svg" alt="" width="60" height="60" />
      <h1>{brand}</h1>
      <p>{slogan}</p>
      <p>{learn ? 'לא הצלחנו לפתוח את האזור האישי.' : 'טעינת הלימוד נכשלה. בדקו את החיבור ונסו שוב.'}</p>
      {learn && (
        <button className="primary" onClick={learn}>
          המשך לימוד
        </button>
      )}
      <button className="secondary" onClick={reloadStudy}>
        טעינה מחדש
      </button>
    </main>
  )
}

export class StudyBoundary extends Component<{ children: ReactNode; learn?: () => void }> {
  state = { failed: false }

  static getDerivedStateFromError() {
    return { failed: true }
  }

  render() {
    return this.state.failed ? <StudyRecovery learn={this.props.learn} /> : this.props.children
  }
}
