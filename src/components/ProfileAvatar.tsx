import { useState } from 'react'
import type { Snapshot } from '../account/types.ts'

export function ProfileAvatar({ profile }: { profile: Snapshot }) {
  const { avatarUrl, settings } = profile
  const [failedUrl, setFailedUrl] = useState<string>()
  return (
    <span className="profileAvatar" aria-hidden="true">
      {Array.from(settings.displayName.trim())[0]}
      {avatarUrl && failedUrl !== avatarUrl && (
        <img
          key={avatarUrl}
          src={avatarUrl}
          alt=""
          referrerPolicy="no-referrer"
          loading="lazy"
          onError={() => setFailedUrl(avatarUrl)}
        />
      )}
    </span>
  )
}
