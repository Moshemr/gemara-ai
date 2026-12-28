import type { ReactNode } from 'react'
import {
  ArrowRight,
  BookOpen,
  ChevronLeft,
  CircleHelp,
  Ellipsis,
  House,
  Layers,
  LayoutDashboard,
  LibraryBig,
  Map,
  NotebookPen,
  Printer,
  RotateCcw,
  Search,
  Settings,
  UsersRound,
  Waypoints,
  BriefcaseBusiness,
  ArchiveRestore,
  BookOpenText,
  UserRound,
} from 'lucide-react'
import { brand, slogan } from '../brand.ts'
import type { Snapshot } from '../account/types.ts'
import type { Progress } from '../utils/state.ts'
import { pageTitles, type Page } from '../navigation.ts'
import { ProfileAvatar } from './ProfileAvatar.tsx'
import { InstallButton } from '../features/Install.tsx'
import { TractateProgress } from '../features/TractateProgress.tsx'

const icons = {
  map: Map,
  notes: NotebookPen,
  review: RotateCcw,
  unclear: CircleHelp,
  deepen: Layers,
  concepts: LibraryBig,
  timeline: Waypoints,
  tools: BriefcaseBusiness,
  backup: ArchiveRestore,
  print: Printer,
  account: UserRound,
  settings: Settings,
  search: Search,
  more: Ellipsis,
  sources: BookOpenText,
}
type Destination = Page | 'home' | 'study' | 'room'
type NavProps = {
  active: Destination
  compact: boolean
  portable: boolean
  profile?: Snapshot
  navigate: (destination: Destination) => void
  backHome: () => void
  signIn?: () => void
}
export function MainNavigation({
  active,
  compact,
  portable,
  profile,
  navigate,
  backHome,
  signIn,
}: NavProps) {
  const brandLink = (
    <button
      className={'brand ' + (compact ? 'dashboardLogo' : 'dashBrand')}
      aria-label={brand + (profile ? ' — האזור האישי' : ' — דף הבית')}
      onClick={backHome}
    >
      <img src="/learn/book.svg" alt="" />
      <span>
        <b className="brandName">{brand}</b>
        <small>{slogan}</small>
      </span>
    </button>
  )
  const profileButton = profile ? (
    <button className="dashProfile" aria-label="הגדרות החשבון" onClick={() => navigate('account')}>
      <ProfileAvatar profile={profile} />
      {!compact && (
        <span>
          <bdi>{profile.settings.displayName}</bdi>
          <small>הגדרות החשבון</small>
        </span>
      )}
      <Settings aria-hidden="true" />
    </button>
  ) : null
  if (compact)
    return (
      <header className="dashboardHeader">
        {brandLink}
        {!profile && signIn && (
          <button className="accountButton" onClick={signIn}>
            התחברות
          </button>
        )}
        {profileButton ?? (
          <button
            className="guestPreferences"
            aria-label="הגדרות תצוגה"
            onClick={() => navigate('settings')}
          >
            <Settings />
          </button>
        )}
      </header>
    )
  const selected =
    active === 'unclear' ? 'review' : active === 'backup' || active === 'print' ? 'tools' : active
  const link = (destination: Destination, title: string, Icon: typeof BookOpen) => (
    <button
      key={destination}
      aria-current={selected === destination ? 'page' : undefined}
      onClick={() => navigate(destination)}
    >
      <Icon aria-hidden="true" />
      {title}
    </button>
  )
  return (
    <aside className="dashboardSide">
      {brandLink}
      <nav aria-label="תפריט ראשי">
        {!portable && link('home', profile ? 'האזור האישי' : 'הלימוד שלי', House)}
        {link('study', 'לימוד', BookOpen)}
        {link('map', pageTitles.map, Map)}
        {!portable && link('room', 'חברותא', UsersRound)}
        {(['notes', 'review', 'deepen', 'concepts', 'timeline', 'tools'] as const).map((k) =>
          link(k, pageTitles[k], icons[k]),
        )}
        {profile?.canAdmin && (
          <button onClick={() => location.assign('/admin')}>
            <LayoutDashboard aria-hidden="true" />
            ניהול
          </button>
        )}
      </nav>
      <div className="railShortcuts">
        <button aria-label="חיפוש בדפים" title="חיפוש בדפים" onClick={() => navigate('search')}>
          <Search />
        </button>
        <button aria-label="הגדרות תצוגה" title="הגדרות תצוגה" onClick={() => navigate('settings')}>
          <Settings />
        </button>
        <button aria-label="עוד" title="עוד" onClick={() => navigate('more')}>
          <Ellipsis />
        </button>
      </div>
      {profileButton ??
        (!portable && signIn ? (
          <button className="dashProfile accountButton" onClick={signIn}>
            <UserRound />
            התחברות
          </button>
        ) : null)}
    </aside>
  )
}

export function MorePage({
  navigate,
  state,
  canAdmin,
}: {
  canAdmin?: boolean
  navigate: NavProps['navigate']
  state: Progress
}) {
  return (
    <div className="morePage">
      <TractateProgress state={state} />
      <nav aria-label="כלי עזר ללימוד">
        {!document.documentElement.hasAttribute('data-portable') && (
          <button onClick={() => navigate('room')}>
            <UsersRound aria-hidden="true" />
            חברותא
            <ChevronLeft aria-hidden="true" />
          </button>
        )}
        {(
          ['search', 'review', 'unclear', 'deepen', 'concepts', 'timeline', 'tools', 'sources'] as const
        ).map((k) => {
          const Icon = icons[k]
          return (
            <button key={k} onClick={() => navigate(k)}>
              <Icon aria-hidden="true" />
              {pageTitles[k]}
              <ChevronLeft aria-hidden="true" />
            </button>
          )
        })}
        {canAdmin && (
          <button onClick={() => location.assign('/admin')}>
            <LayoutDashboard aria-hidden="true" />
            ניהול
            <ChevronLeft aria-hidden="true" />
          </button>
        )}
        <InstallButton />
      </nav>
    </div>
  )
}

export function SitePage({
  page,
  back,
  children,
}: {
  page: Page
  back: () => void
  children: ReactNode
}) {
  const Icon = icons[page]
  return (
    <main className="sitePage" data-page={page} aria-label={pageTitles[page]} tabIndex={-1}>
      <div className="siteHeading">
        <h1>
          <Icon aria-hidden="true" />
          {pageTitles[page]}
        </h1>
        <button className="backPage" onClick={back} aria-label="חזרה">
          <ArrowRight aria-hidden="true" />
          חזרה
        </button>
      </div>
      <div className="sitePageBody">{children}</div>
    </main>
  )
}
