import 'maplibre-gl/dist/maplibre-gl.css'
import { LngLatBounds, Map as MapView, Marker, NavigationControl, Popup, setWorkerUrl, type StyleSpecification } from 'maplibre-gl'
import workerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?worker&url'
import type { Spot } from './data.ts'
import { el, icon, words } from './dom.ts'
import { spotLine, spotName } from './parts.ts'

setWorkerUrl(workerUrl)

const HOST = 'https://tiles.openfreemap.org'
const CREDIT = [
  ['https://openfreemap.org', 'OpenFreeMap'],
  ['https://openmaptiles.org', '© OpenMapTiles'],
  ['https://www.openstreetmap.org/copyright', 'Data from OpenStreetMap'],
].map(([href, name]) => `<a target="_blank" rel="noopener" href="${href}">${name}<span class="hid">${words.newTab}</span></a>`).join(' ')

const style = (tiles: string[], maxzoom: number): StyleSpecification => ({
  version: 8,
  glyphs: `${HOST}/fonts/{fontstack}/{range}.pbf`,
  sources: { city: { type: 'vector', tiles, maxzoom } },
  layers: [
    { id: 'land', type: 'background', paint: { 'background-color': '#F2F1EE' } },
    { id: 'water', type: 'fill', source: 'city', 'source-layer': 'water', paint: { 'fill-color': '#C5D2E0' } },
    {
      id: 'streets',
      type: 'line',
      source: 'city',
      'source-layer': 'transportation',
      paint: { 'line-color': '#fff', 'line-width': ['interpolate', ['exponential', 1.6], ['zoom'], 10, 0.5, 16, 10] },
    },
    {
      id: 'names',
      type: 'symbol',
      source: 'city',
      'source-layer': 'transportation_name',
      layout: { 'symbol-placement': 'line', 'symbol-spacing': 160, 'text-field': ['get', 'name'], 'text-font': ['Noto Sans Regular'], 'text-size': 13 },
      paint: { 'text-color': '#4C5870', 'text-halo-color': '#fff', 'text-halo-width': 1.5 },
    },
  ],
})

/** Opens on `close`, or else on every spot. Each move hands `moved` the spots now in view, in the order given. */
export async function showMap(box: HTMLElement, spots: Spot[], focus?: Spot, close?: Spot[], moved?: (shown: Spot[]) => void, here?: [number, number]) {
  // Asked for first, so a blocked map service shows our message and not an empty box.
  const { tiles, maxzoom } = await (await fetch(`${HOST}/planet`, { signal: AbortSignal.timeout?.(10_000) })).json()
  const pinned = spots.filter(({ point }) => point)
  // A few far-off places would shrink the city, so a big map opens on the middle 98%.
  const middle = (axis: 0 | 1) => {
    const sorted = (close ?? pinned).map(({ point }) => point![axis]).concat(here?.[axis] ?? []).sort((a, b) => a - b)
    const skip = Math.floor(sorted.length / 100)
    return [sorted[skip]!, sorted.at(-1 - skip)!] as const
  }
  const [[west, east], [south, north]] = [middle(0), middle(1)]

  // Room for the zoom buttons and the credits, for the key and the district buttons when they sit on the map, and for any of it below the window.
  const tall = (name: string) =>
    [...box.parentElement!.querySelectorAll<HTMLElement>(name)].find((on) => getComputedStyle(on).position === 'sticky')?.offsetHeight ?? 0
  // With the key off the map, the front page's buttons may be on it, in one row or two.
  const room = () => ({ top: 24 + (tall('.over, .key') || box.parentElement!.querySelector('.tools')?.scrollHeight || 0), left: 24, right: 56, bottom: 72 + tall('.areas') + (tall('.areas') && Math.max(0, box.getBoundingClientRect().bottom - innerHeight)) })
  const map = new MapView({
    container: box,
    style: style(tiles, maxzoom),
    ...(!moved && history.state ? history.state : focus?.point ? { center: focus.point, zoom: 16 } : { bounds: [west, south, east, north], fitBoundsOptions: { padding: room(), maxZoom: 16 } }),
    attributionControl: { compact: true, customAttribution: CREDIT },
    cooperativeGestures: true,
    dragRotate: false,
    touchPitch: false,
    locale: words.map.locale,
  })
  map.touchZoomRotate.disableRotation()
  map.keyboard.disableRotation()
  map.addControl(new NavigationControl({ showCompass: false }))
  // Going back to a page shows its map as it was left. Not on "Near me", because that would save where someone is.
  const tell = (event?: object) => moved
    ? (event && 'popup' in event) || moved(pinned.filter(({ point }) => map.getBounds().contains(point!)))
    : history.replaceState({ center: map.getCenter().toArray(), zoom: map.getZoom() }, '')
  map.on('moveend', tell)
  tell()
  // The dot follows you, and "here" with it, so the list sorts from where you are. The map slides only if you would walk off it.
  if (here) {
    const you = new Marker({ element: el('div', { class: 'you', role: 'img', 'aria-label': words.near.you }) }).setLngLat(here).addTo(map)
    navigator.geolocation.watchPosition(({ coords }) => {
      const seen = map.getBounds().contains(here)
      here.splice(0, 2, coords.longitude, coords.latitude)
      you.setLngLat(here)
      tell()
      if (seen && !map.getBounds().contains(here)) map.panTo(here)
    }, null, { enableHighAccuracy: true })
  }

  // The king cake baby, peeking from behind today's dot.
  const hides = pinned.find(({ key }) => key === box.dataset.baby)
  const baby = el('button', { type: 'button', class: 'baby', 'aria-label': words.eggs.baby }, icon('baby', 22))
  if (hides) {
    const found = el('div', {}, el('strong', {}, words.eggs.found), el('p', {}, words.eggs.cake), el('p', { class: 'sm' }, words.eggs.tomorrow))
    const popup = new Popup({ offset: 14 }).setDOMContent(found)
    popup.on('close', () => document.activeElement === document.body && baby.focus({ preventScroll: true }))
    // Its own tap, so Enter works after a mouse has been on the map too.
    baby.addEventListener('click', (event) => {
      event.stopPropagation()
      if (popup.isOpen()) popup.remove()
      else popup.setLngLat(hides.point!).addTo(map)
    })
    new Marker({ element: baby, offset: [15, -15] }).setLngLat(hides.point!).addTo(map)
  }

  // Not 'load', which waits for every street to download. The dots are ours and need none of them.
  map.once('style.load', () => {
    map.addSource('spots', {
      type: 'geojson',
      data: {
        type: 'FeatureCollection',
        features: pinned.map((spot) => ({
          type: 'Feature',
          geometry: { type: 'Point', coordinates: spot.point! },
          properties: { key: spot.key, kind: spot.kind, here: spot.key === focus?.key },
        })),
      },
    })
    map.addLayer({
      id: 'here',
      type: 'circle',
      source: 'spots',
      filter: ['get', 'here'],
      paint: { 'circle-radius': 24, 'circle-color': '#fff', 'circle-stroke-color': '#14213D', 'circle-stroke-width': 4 },
    })
    map.addLayer({
      id: 'dots',
      type: 'circle',
      source: 'spots',
      // Places still waiting sit on top of the rest.
      layout: { 'circle-sort-key': ['match', ['get', 'kind'], ['fix', 'sent'], 0, 1] },
      paint: {
        'circle-radius': ['interpolate', ['linear'], ['zoom'], 10, 3, 16, 10],
        'circle-color': ['match', ['get', 'kind'], 'new', '#F5B82E', 'mid', '#EE5A1C', 'old', '#6A3590', 'fix', '#fff', 'sent', '#3D8FD1', '#4C5870'],
        'circle-stroke-color': ['match', ['get', 'kind'], 'fix', '#1C7A4B', '#fff'],
        'circle-stroke-width': ['interpolate', ['linear'], ['zoom'], 10, ['match', ['get', 'kind'], 'fix', 1.2, 0.4], 16, ['match', ['get', 'kind'], 'fix', 4, 1.5]],
      },
    })
    const filter = () => {
      map.setFilter('dots', box.dataset.shown === undefined ? null : ['match', ['get', 'key'], box.dataset.shown.split('|'), true, false])
      // The baby goes when its dot does.
      baby.hidden = box.dataset.shown !== undefined && !box.dataset.shown.split('|').includes(hides?.key ?? '')
    }
    // What is pinned and what is really drawn, for the tests. The map can settle once on the old dots before the new ones arrive.
    map.on('idle', () => {
      const drawn = map.queryRenderedFeatures({ layers: ['dots'] }).map(({ properties }) => properties.key as string)
      box.dataset.pins = pinned.map(({ key }) => key).join('|')
      box.dataset.drawn = [...new Set(drawn)].sort().join('|')
    })
    box.addEventListener('filter', filter)
    filter()
    box.addEventListener('dance', dance)
    dance()
  })
  // The second line. Each dancer is a link to its place, and the map goes back to where it was.
  let dancers: Marker[] = []
  let before: { center: [number, number]; zoom: number } | undefined
  const dance = () => {
    dancers.forEach((dancer) => dancer.remove())
    const keys = box.dataset.dance?.split('|') ?? []
    const chosen = pinned.filter(({ key }) => keys.includes(key))
    dancers = chosen.map((spot, i) => new Marker({ element: el('a', { href: spot.path, class: `dancer step${i % 3}`, 'aria-label': spotName(spot) }) }).setLngLat(spot.point!).addTo(map))
    if (!chosen.length) return void (before && map.jumpTo(before))
    before ??= { center: map.getCenter().toArray(), zoom: map.getZoom() }
    const bounds = new LngLatBounds()
    chosen.forEach(({ point }) => bounds.extend(point!))
    map.fitBounds(bounds, { padding: room(), maxZoom: 14, animate: false })
  }
  box.addEventListener('filter', () => box.querySelector<HTMLButtonElement>('.maplibregl-popup-close-button')?.click())
  map.on('click', ({ point, originalEvent }) => {
    // The baby and the dancers answer for themselves.
    if (!map.getLayer('dots') || (originalEvent.target as Element).closest('.maplibregl-marker')) return
    // Dots are small when zoomed out, so a tap takes the closest one within a fingertip.
    const away = (spot: Spot) => map.project(spot.point!).dist(point)
    const keys = map.queryRenderedFeatures([[point.x - 16, point.y - 16], [point.x + 16, point.y + 16]], { layers: ['dots'] }).map(({ properties }) => properties.key)
    const spot = pinned.filter(({ key }) => keys.includes(key)).sort((a, b) => away(a) - away(b))[0]
    if (!spot) return
    const text = el('div', {}, el('a', { href: spot.path }, spotName(spot)), el('p', {}, spotLine(spot)))
    const popup = new Popup({ offset: 12, anchor: 'bottom', focusAfterOpen: false }).setLngLat(spot.point!).setDOMContent(text).addTo(map)
    // Focused without scrolling, because it may be off the screen until the map slides.
    text.querySelector('a')!.focus({ preventScroll: true })
    const on = popup.getElement().getBoundingClientRect(), frame = box.getBoundingClientRect(), { top, right, bottom } = room()
    const roof = Math.max(frame.top, document.querySelector('.top')!.getBoundingClientRect().bottom) + top
    const slide = (before: number, after: number) => Math.min(before, Math.max(0, after))
    map.panBy([slide(on.left - frame.left - 8, on.right - frame.right + right), slide(on.top - roof, on.bottom - frame.bottom + bottom)], {}, { popup: true })
  })
}
