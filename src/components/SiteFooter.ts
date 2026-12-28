import { createElement as h, type ReactNode } from 'react'
import { brand, dedication, domain, slogan } from '../brand.ts'
import { origin, studyPath } from '../urls.ts'
import { legalDate, legalPages, legalUpdated, sharingPermission, support } from '../siteInfo.ts'

// Rendered to static HTML at marketing build time, and in React in the reader.
type Props = {
  marketing?: boolean
  room?: boolean
  children?: ReactNode
}
export function SiteFooter({ marketing = false, room = false, children }: Props) {
  const base = marketing ? '' : origin
  const learn = origin + studyPath
  const target = room ? { target: '_blank', rel: 'noreferrer' } : {}
  const documentLink = (slug: string, label: string) =>
    h('a', { ...target, href: base + '/' + slug + '/', key: slug, 'data-page': slug }, label)
  return h(
    'footer',
    { className: 'siteFooter' },
    children && h('div', { className: 'sfSource' }, children),
    h(
      'div',
      { className: 'sfGrid' },
      h(
        'div',
        { className: 'sfIdentity' },
        h(
          'a',
          { ...target, className: 'sfBrand', href: base + '/', 'aria-label': brand + ' — דף הבית' },
          h(
            'svg',
            { viewBox: '0 0 64 64', width: 44, height: 44, 'aria-hidden': true, fill: 'currentColor' },
            h('path', {
              d: 'M32 2Q33 10 41 11Q33 12 32 20Q31 12 23 11Q31 10 32 2M12 16Q22 16 30 25V48Q22 41 12 41Z',
            }),
            h('path', { fill: '#edbf68', d: 'M52 16Q42 16 34 25V48Q42 41 52 41Z' }),
            h('path', {
              d: 'M6 23V47Q21 46 32 55Q43 46 58 47V23',
              fill: 'none',
              stroke: 'currentColor',
              strokeWidth: 3.5,
              strokeLinecap: 'round',
              strokeLinejoin: 'round',
            }),
          ),
          brand,
        ),
        h('p', null, slogan),
        h('p', { className: 'dedication' }, dedication),
      ),
      h(
        'nav',
        { 'aria-label': 'קישורי לימוד' },
        h('b', null, 'לימוד'),
        h(
          'a',
          { ...target, className: marketing ? 'studyLink' : undefined, href: learn },
          'התחלת לימוד',
        ),
        h('a', { ...target, href: learn + '#map' }, 'מפת המסכת'),
        h('a', { ...target, href: base + '/#story' }, 'הסיפור שלנו'),
      ),
      h(
        'nav',
        { 'aria-label': 'משפטי ונגישות' },
        h('b', null, 'משפטי ונגישות'),
        Object.entries(legalPages).map(([slug, label]) => documentLink(slug, label)),
        h(
          'button',
          { type: 'button', 'data-cookie-settings': '', 'aria-haspopup': 'dialog' },
          'הגדרות עוגיות',
        ),
      ),
      h(
        'div',
        { className: 'sfContact' },
        h('b', null, 'יצירת קשר'),
        h('a', { ...target, href: 'mailto:' + support, dir: 'ltr' }, support),
        documentLink('contact', 'דיווח על טעות'),
        marketing &&
          h('button', { type: 'button', hidden: true, 'data-widget-settings': '' }, 'הגדרות נגישות'),
      ),
    ),
    h(
      'div',
      { className: 'sfBase' },
      h(
        'p',
        null,
        '© ',
        h('span', { 'data-year': '' }, new Date().getFullYear()),
        ' ',
        brand,
        ' · ',
        h('bdi', null, domain),
      ),
      h(
        'p',
        null,
        'טקסטים באמצעות ספריא · עדכון המסמכים ',
        h('time', { dateTime: legalUpdated }, legalDate),
      ),
      h('p', null, sharingPermission),
    ),
  )
}
