// Made-up city replies. Tests never call the city's site.
import type { Row, StreetRow } from '../pipeline/clean.ts'

export const row = (over: Row = {}): Row => ({
  service_request: '2026-1000001',
  request_reason: 'Pothole',
  request_status: 'Pending',
  status: 'Pending',
  date_created: '2026-12-01T09:00:00.000',
  address_councildis: 'E',
  final_address: '6012 BULLARD AVE',
  latitude: '30.0438',
  longitude: '-89.9594',
  ...over,
})

const NAMES =
  'Bullard Ave,Esplanade Ave,N Hennessey St,S Saratoga St,Napoleon Ave,Saint Charles Ave,General De Gaulle Dr,Curran Rd'

export const streets: StreetRow[] = NAMES.split(',').map((fullnameabv, i) => ({
  centerlineid: String(2500001 + i),
  fullnameabv,
  fromleft: '6000',
  toleft: '6098',
  fromright: '6001',
  toright: '6099',
  the_geom: { coordinates: [[[-89.96, 30.043], [-89.96, 30.044], [-89.96, 30.047]]] },
}))
