// Ad units: the code of an ad network and the place (zone) on the site where it shows.

export const AD_FORMATS = ['banner', 'native', 'social_bar', 'popunder', 'smartlink', 'custom'] as const;
export type AdFormat = (typeof AD_FORMATS)[number];

// The places on the site. site_global = loaded once on every visitor page, nothing visible to place
// (pop-unders, social bars). The others are boxes on the page.
export const AD_ZONES = ['site_global', 'sidebar', 'map_bottom', 'article_top', 'article_bottom'] as const;
export type AdZone = (typeof AD_ZONES)[number];

export const AD_DEVICES = ['all', 'desktop', 'mobile'] as const;
export type AdDevice = (typeof AD_DEVICES)[number];

// These formats run on the whole page, so they only go in site_global
export const GLOBAL_FORMATS: AdFormat[] = ['social_bar', 'popunder'];

// What visitors get (GET /api/ads): only the enabled units, only what is needed to show them
export interface PublicAdUnit {
  id: number;
  format: AdFormat;
  zone: AdZone;
  device: AdDevice;
  code: string;
  link_text: string | null;
  width: number | null;
  height: number | null;
}

// What the admin gets (GET /api/ads/admin): everything
export interface AdUnit extends PublicAdUnit {
  name: string;
  network_id: string | null;
  enabled: boolean;
  sort_order: number;
  created_at: string;
  updated_at: string;
}

export interface AdUnitInput {
  name: string;
  format: AdFormat;
  zone: AdZone;
  device: AdDevice;
  code: string;
  linkText: string | null;
  width: number | null;
  height: number | null;
  networkId: string | null;
  enabled: boolean;
  sortOrder: number;
}
