import { useState } from 'react'
import { assetUrl } from '../api.js'

/** Menu item photo, or a lettered tile when there is no image (or it fails to load). */
export default function ItemThumb({ item, small = false }) {
  const [failedUrl, setFailedUrl] = useState(null)
  const className = `thumb ${small ? 'thumb-sm' : ''}`
  const imageUrl = item.imageUrl?.startsWith('/api/menu/images/')
    ? assetUrl(item.imageUrl)
    : item.imageUrl

  if (imageUrl && failedUrl !== imageUrl) {
    return (
      <img className={className} src={imageUrl} alt="" loading="lazy" referrerPolicy="no-referrer"
        onError={() => setFailedUrl(imageUrl)} />
    )
  }
  return (
    <div className={`${className} thumb-placeholder`} aria-hidden="true">
      {item.name.charAt(0).toUpperCase()}
    </div>
  )
}
