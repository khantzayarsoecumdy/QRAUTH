import { useState } from 'react'

/** Menu item photo, or a lettered tile when there is no image (or it fails to load). */
export default function ItemThumb({ item, small = false }) {
  const [failedUrl, setFailedUrl] = useState(null)
  const className = `thumb ${small ? 'thumb-sm' : ''}`

  if (item.imageUrl && failedUrl !== item.imageUrl) {
    return (
      <img className={className} src={item.imageUrl} alt="" loading="lazy" referrerPolicy="no-referrer"
        onError={() => setFailedUrl(item.imageUrl)} />
    )
  }
  return (
    <div className={`${className} thumb-placeholder`} aria-hidden="true">
      {item.name.charAt(0).toUpperCase()}
    </div>
  )
}
