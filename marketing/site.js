import { setupCookieControls } from '../src/cookieControls.ts'
import { optionalService, clearGuestActivity } from '../src/consent.ts'
import './negishot.js'

const year = document.querySelector('[data-year]')
if (year) year.textContent = String(new Date().getFullYear())

// The public page only needs the session state. Keep the profile and notebook in /learn/.
const entry = document.getElementById('accountEntry')
if (entry && !document.getElementById('portable-privacy')) {
  const study = entry.href
  const login = '/auth/google/start?' + new URLSearchParams({ returnTo: new URL(study).pathname })
  let latest = 0
  async function refreshEntry() {
    const request = ++latest
    let mode = 'study'
    try {
      const response = await fetch('/auth/status', {
        cache: 'no-store',
        credentials: 'same-origin',
        signal: AbortSignal.timeout(5000),
      })
      if (response.ok) {
        const status = await response.json()
        if (status.enabled === true && typeof status.authenticated === 'boolean')
          mode = status.authenticated ? 'personal' : 'google'
      }
    } catch {
      // The study link still works if the session check is unavailable.
    }
    if (request !== latest) return
    entry.href = mode === 'google' ? login : study
    for (const label of entry.querySelectorAll('[data-entry]'))
      label.hidden = label.dataset.entry !== mode
    document.querySelector('.entryInfo').hidden = mode !== 'google'
    document.querySelector('.entryChoice').hidden = mode !== 'google'
  }
  refreshEntry()
  window.addEventListener('pageshow', (event) => {
    if (event.persisted) refreshEntry()
  })
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden) refreshEntry()
  })
}

const menu = document.getElementById('menuToggle')
if (menu) {
  const story = document.getElementById('story')
  const description = document.querySelector('meta[name="description"]')
  const homeTitle = document.title
  const homeDescription = description.content
  function updateMetadata() {
    const about = location.hash === '#story'
    document.title = about ? story.dataset.title : homeTitle
    description.content = about ? story.dataset.description : homeDescription
  }
  updateMetadata()
  window.addEventListener('hashchange', updateMetadata)

  const links = document.getElementById('links')
  const sticky = document.getElementById('stickyTrial')
  const actions = document.querySelectorAll(
    '#intro .actions, main [data-try], .whatsapp, footer.siteFooter',
  )
  const viewer = document.getElementById('viewer')
  const body = document.getElementById('dialogBody')
  const visibleActions = new Set()
  let pastIntro = false
  function updateSticky() {
    sticky.hidden = links.classList.contains('open') || !pastIntro || visibleActions.size > 0
  }
  function setMenu(open) {
    links.classList.toggle('open', open)
    menu.setAttribute('aria-expanded', String(open))
    updateSticky()
  }
  menu.addEventListener('click', (event) => {
    const open = !links.classList.contains('open')
    setMenu(open)
    if (open && event.detail === 0) links.querySelector('a').focus()
  })
  document.addEventListener('click', (event) => {
    if (!menu.contains(event.target) && links.classList.contains('open')) setMenu(false)
  })
  document.addEventListener('keydown', (event) => {
    if (event.key === 'Escape' && links.classList.contains('open')) {
      event.stopImmediatePropagation()
      setMenu(false)
      menu.focus()
    }
  })
  document.addEventListener('focusin', (e) => {
    if (links.classList.contains('open') && !e.target.closest('header')) setMenu(false)
  })
  // Never cover the trial or sharing controls with the floating link.
  const watch = new IntersectionObserver(
    (entries) => {
      for (const entry of entries) {
        if (entry.target === actions[0])
          pastIntro = entry.boundingClientRect.bottom <= (entry.rootBounds?.top ?? 64)
        if (entry.isIntersecting) visibleActions.add(entry.target)
        else visibleActions.delete(entry.target)
      }
      updateSticky()
    },
    { rootMargin: '-64px 0px 0px 0px' },
  )
  actions.forEach((action) => watch.observe(action))
  if (matchMedia('(prefers-reduced-motion: no-preference)').matches) {
    const reveal = new IntersectionObserver((entries, observer) => {
      for (const { target, isIntersecting } of entries) {
        if (!isIntersecting) continue
        target.classList.add('arrive')
        observer.unobserve(target)
      }
    })
    document
      .querySelectorAll('.how li > span, .gallery figure, .final .mark')
      .forEach((node) => reveal.observe(node))
  }
  const items = [...links.querySelectorAll('a')]
  const navWatch = new IntersectionObserver(
    (entries) => {
      for (const { isIntersecting, target } of entries) {
        const link = items.find((a) => a.hash === '#' + target.id)
        if (isIntersecting) link.setAttribute('aria-current', 'location')
        else link.removeAttribute('aria-current')
      }
    },
    { rootMargin: '-80px 0px -100px' },
  )
  for (const link of items) navWatch.observe(document.getElementById(link.hash.slice(1)))
  function show(title, element, article = false) {
    document.getElementById('dialogTitle').textContent = title
    body.replaceChildren(element)
    body.classList.toggle('article', article)
    if (!viewer.open) viewer.showModal()
    else viewer.querySelector('.dismiss').focus()
    viewer.scrollTop = 0
  }
  document.querySelectorAll('.zoom').forEach((button) =>
    button.addEventListener('click', () => {
      const preview = button.querySelector('img')
      const image = new Image()
      image.alt = preview.alt
      image.src = preview.src
      show(button.nextElementSibling.querySelector('b').textContent, image)
    }),
  )
  viewer.querySelector('.dismiss').addEventListener('click', () => viewer.close())
  viewer.addEventListener('click', (e) => {
    if (e.target === viewer) viewer.close()
  })
  // In the single-file copy, also handle links inside cloned documents.
  document.addEventListener('click', (event) => {
    const link = event.target.closest('a')
    if (!link) return
    const page = link.dataset.page && document.getElementById('portable-' + link.dataset.page)
    if (page) {
      event.preventDefault()
      show(page.dataset.title, page.content.cloneNode(true), true)
    } else if (viewer.contains(link) && link.hash) {
      const heading = document.getElementById(link.hash.slice(1))
      if (heading && body.contains(heading)) {
        event.preventDefault()
        heading.focus()
        heading.scrollIntoView()
      }
    }
  })
}

// No third-party trackers. Even the local measurement hooks require opt-in.
if (!document.getElementById('portable-privacy')) {
  const analytics = optionalService(
    'analytics',
    () => {
      if (!menu) return () => {}
      const onTrial = (event) => {
        const link = event.target.closest('[data-try]')
        if (!link) return
        window.dispatchEvent(
          new CustomEvent('try_step', {
            detail: {
              placement: link.id === 'stickyTrial' ? 'sticky' : link.closest('section')?.id || 'header',
            },
          }),
        )
      }
      document.addEventListener('click', onTrial)
      window.dispatchEvent(new Event('marketing_view'))
      return () => document.removeEventListener('click', onTrial)
    },
    clearGuestActivity,
  )
  setupCookieControls(false, [analytics])
}
