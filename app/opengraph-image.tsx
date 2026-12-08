import { siteImage } from '@/lib/og/game-card'
import { SITE_NAME } from '@/lib/seo/site'

export const alt = SITE_NAME
export const size = { width: 1200, height: 630 }
export const contentType = 'image/png'

export default function OGImage() {
  return siteImage()
}
