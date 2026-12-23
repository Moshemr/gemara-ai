import { useEffect, useState } from 'react'
import { Copy, Download, ImageUp, Link } from 'lucide-react'
import { Modal } from '../components/ui.tsx'
import { type Entry } from '../data/megillah/lessons.ts'
import { origin, scopes, targetFor, type Scope, type ShareTarget } from '../utils/sharing.ts'

function WhatsApp() {
  return (
    <svg aria-hidden="true" width="26" height="26" viewBox="0 0 32 32" fill="none">
      <path
        d="M4 28l1.8-6.2A12.3 12.3 0 1 1 10.3 26.3Z"
        stroke="currentColor"
        strokeWidth="2.45"
        strokeLinejoin="round"
      />
      <path
        d="M11 9.2c.5-.2 1.5-.2 1.8.5l1.4 3.2c.2.5-.2 1-1 1.9-.3.4-.3.6 0 1a11 11 0 0 0 4.9 4c.4.2.7.1 1-.3l1.3-1.6c.3-.3.6-.3 1-.1l3.1 1.5c.4.2.4.5.3 1.1-.2 1.8-2.2 3-3.8 3-3.4 0-9-3.8-11.3-8.4-1.1-2.1-.7-4.6 1.3-5.8Z"
        fill="currentColor"
      />
    </svg>
  )
}

export function ShareButton({ onClick }: { onClick: () => void }) {
  return (
    <button className="shareButton" aria-label="שיתוף בוואטסאפ" title="שיתוף בוואטסאפ" onClick={onClick}>
      <WhatsApp />
    </button>
  )
}

function Preview({ target }: { target: ShareTarget }) {
  const { url, path, imagePath, message, title, subtitle, pageTitle, quote, explanation } = target
  const [image, setImage] = useState<{ file: File; src: string }>()
  const [failed, fail] = useState(false)
  const [status, notify] = useState('')
  const [manual, showLink] = useState(false)
  const portable = document.documentElement.hasAttribute('data-portable')
  const fileName = 'gemara-' + path.split('/').slice(-3, -1).join('-') + '.jpg'
  const publicImage = origin + imagePath
  // Prepare before the click. Mobile browsers require share() inside a user gesture.
  useEffect(() => {
    if (portable) return
    const controller = new AbortController()
    let src = ''
    async function prepare() {
      try {
        const res = await fetch(imagePath, { signal: controller.signal })
        if (!res.ok || !res.headers.get('content-type')?.startsWith('image/jpeg')) throw Error()
        const file = new File([await res.blob()], fileName, { type: 'image/jpeg' })
        if (controller.signal.aborted) return
        src = URL.createObjectURL(file)
        setImage({ file, src })
      } catch {
        if (!controller.signal.aborted) fail(true)
      }
    }
    prepare()
    return () => {
      controller.abort()
      if (src) URL.revokeObjectURL(src)
    }
  }, [imagePath, fileName, portable])

  const canShare =
    image && typeof navigator.share === 'function' && navigator.canShare?.({ files: [image.file] })
  async function shareFile() {
    if (!image) return
    try {
      await navigator.share({ files: [image.file], text: message })
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') return
      notify('השיתוף לא זמין כרגע. אפשר להוריד את התמונה ולצרף אותה להודעה.')
    }
  }
  async function copy() {
    try {
      await navigator.clipboard.writeText(url)
      notify('הקישור הועתק')
    } catch {
      showLink(true)
      notify('בחרו את הקישור להעתקה ידנית')
    }
  }
  return (
    <div className="sharePreview">
      <div className="shareSample">
        {image && (
          <a href={image.src} target="_blank" rel="noreferrer" aria-label="הגדלת כרטיס השיתוף">
            <img alt={title + ' · ' + pageTitle} src={image.src} />
          </a>
        )}
        <div>
          <small>{pageTitle}</small>
          <h3>{title}</h3>
          <span>{subtitle}</span>
        </div>
      </div>
      <blockquote>״{quote}״</blockquote>
      <p>{explanation}</p>
      <a
        className="sendWhatsApp"
        href={'https://wa.me/?text=' + encodeURIComponent(message)}
        target="_blank"
        rel="noreferrer"
      >
        <WhatsApp />
        שיתוף בוואטסאפ
      </a>
      <div className="shareActions">
        {canShare && (
          <button className="secondary" onClick={shareFile}>
            <ImageUp />
            שיתוף כתמונה
          </button>
        )}
        {image ? (
          <a className="secondary" download={fileName} href={image.src}>
            <Download />
            הורדת תמונה
          </a>
        ) : (
          (portable || failed) && (
            <a className="secondary" href={publicImage} target="_blank" rel="noreferrer">
              <Link />
              פתיחת התמונה באתר
            </a>
          )
        )}
        <button className="secondary" onClick={copy}>
          <Copy />
          העתקת קישור
        </button>
      </div>
      <div role="status">{status}</div>
      {manual && (
        <input
          dir="ltr"
          aria-label="קישור לשיתוף"
          readOnly
          value={url}
          onFocus={(e) => e.target.select()}
        />
      )}
      <small className="shareHint">
        בוואטסאפ תישלח הודעה עם קישור. להצגת התמונה גם כשהתצוגה המקדימה כבויה, אפשר לצרף את הכרטיס בנפרד.
      </small>
    </div>
  )
}

export function Share({ entry, close, initial }: { entry: Entry; close: () => void; initial: Scope }) {
  const [scope, select] = useState(initial)
  const target = targetFor(scope, entry)
  return (
    <Modal title="שיתוף הלימוד" close={close}>
      <div className="shareScopes" role="group" aria-label="מה לשתף?">
        {(Object.keys(scopes) as Scope[]).map((s) => (
          <button key={s} aria-pressed={scope === s} onClick={() => select(s)}>
            {scopes[s]}
          </button>
        ))}
      </div>
      <Preview target={target} key={target.path} />
    </Modal>
  )
}
