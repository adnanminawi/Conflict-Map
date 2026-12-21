// Ad units: the code of an ad network and the place (zone) on the site where it shows.

export type AdFormat = 'banner' | 'native' | 'social_bar' | 'popunder' | 'smartlink' | 'custom'
export type AdZone = 'site_global' | 'sidebar' | 'map_bottom' | 'article_top' | 'article_bottom'
export type AdDevice = 'all' | 'desktop' | 'mobile'

// What visitors get (GET /api/ads): the enabled units only
export interface PublicAdUnit {
  id: number
  format: AdFormat
  zone: AdZone
  device: AdDevice
  code: string // HTML/JS from the network; for a smartlink: its URL
  link_text: string | null
  width: number | null
  height: number | null
}

// What the admin gets (GET /api/ads/admin)
export interface AdUnit extends PublicAdUnit {
  name: string
  network_id: string | null
  enabled: boolean
  sort_order: number
  created_at: string
  updated_at: string
}

export interface AdUnitInput {
  name: string
  format: AdFormat
  zone: AdZone
  device: AdDevice
  code: string
  link_text: string
  width: number | null
  height: number | null
  network_id: string
  enabled: boolean
  sort_order: number
}
