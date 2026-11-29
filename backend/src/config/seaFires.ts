// Settings of the satellite fire check at sea (NASA FIRMS). Read by src/listeners/seaFires.ts.
// FIRMS: https://firms.modaps.eosdis.nasa.gov — free. Get a MAP_KEY there and put it in .env as FIRMS_MAP_KEY.

export interface SeaArea {
  name: string; // for the logs
  box: [west: number, south: number, east: number, north: number]; // FIRMS wants this order
}

// The seas we watch. A box also covers land: land fires are dropped by the "at sea" check.
// The boxes must NOT overlap: a sea learns its gas platforms first (no events) as long as no heat was ever saved
// inside its box, and an overlap with an older sea would skip that.
export const SEA_AREAS: SeaArea[] = [
  // The strait, the east of the Gulf (UAE, Iran's islands) and the Gulf of Oman
  { name: 'Strait of Hormuz', box: [54.0, 24.0, 58.8, 27.5] },
  // The whole Red Sea, from Suez down to Bab el-Mandeb
  { name: 'Red Sea', box: [32.3, 11.8, 44.5, 30.0] },
  // The rest of the Persian Gulf, west of the Hormuz box: Kuwait, Iraq, Saudi, Bahrain, Qatar, Iran's coast
  { name: 'Persian Gulf', box: [47.5, 24.0, 53.99, 30.5] },
  // East of Bab el-Mandeb: Gulf of Aden, Socotra, the Arabian Sea off Yemen, Oman and Somalia
  { name: 'Gulf of Aden and Arabian Sea', box: [44.51, 8.0, 66.0, 23.99] },
  // Black Sea and Sea of Azov: Ukraine, Russia, Crimea, Turkey's north coast
  { name: 'Black Sea', box: [27.2, 40.8, 41.9, 47.4] },
  // Eastern Mediterranean: Egypt's coast, Gaza, Israel, Lebanon, Syria, Cyprus, Turkey's south-east corner
  { name: 'Eastern Mediterranean', box: [31.5, 30.8, 36.4, 37.0] },
];

// The three VIIRS satellites: they see a fire as small as a ship's (375 m pixels), each passes twice a day.
// (MODIS is left out: 1 km pixels, it misses small fires.)
export const FIRMS_SOURCES = ['VIIRS_SNPP_NRT', 'VIIRS_NOAA20_NRT', 'VIIRS_NOAA21_NRT'];

export const CHECK_EVERY_MINUTES = 30; // FIRMS adds a pass about 3 hours after the satellite flies over
export const DAYS_TO_READ = 2; // each check reads the last 2 days: a pass missed while the server was down is caught later
export const FIRST_RUN_DAYS = 5; // first run ever: 5 days (the most FIRMS allows) only to learn where the platforms are (no events made)

export const MIN_KM_FROM_LAND = 2; // closer to the coast = a port, refinery or land fire, not a ship
export const SAME_PLACE_KM = 3; // heat this close to earlier heat = the same fire or a platform
export const SAME_PLACE_DAYS = 7; // ...if the earlier heat is from the last 7 days
export const NEAREST_COUNTRY_KM = 200;
export const EVENT_HOURS = 24; // a fire at sea stays on the map this long, then its event is deleted (the hot spot is kept) // the event goes in the tab of the closest country, if one is this close