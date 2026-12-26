import type { Data } from './serve.ts'

type Child = Node | string
type Value = string | number | null
type Item = Data['rows'][number]
/** `ours` marks what we worked out. Everything else is the city's own, unchanged. */
type Col<T> = { name: string; get: (row: T) => Value; show?: (row: T) => Child; ours?: boolean; line?: boolean }
type Tab<T> = { title: string; about: Child[]; find: string; rows: T[]; cols: Col<T>[]; sort: [column: string, way: 1 | -1] }

const el = <K extends keyof HTMLElementTagNameMap>(tag: K, attributes: Record<string, string> = {}, ...children: Child[]) => {
  const node = document.createElement(tag)
  for (const [name, value] of Object.entries(attributes)) node.setAttribute(name, value)
  node.append(...children)
  return node
}
function button(words: Child[], press: () => void, attributes: Record<string, string> = {}) {
  const node = el('button', { type: 'button', ...attributes }, ...words)
  node.addEventListener('click', press)
  return node
}
const paint = <T extends HTMLElement>(node: T, values: Record<string, string | number>) => {
  for (const [name, value] of Object.entries(values)) node.style.setProperty(name, String(value))
  return node
}
const number = (value: number) => value.toLocaleString('en-US')
const BLANK = '(blank)'
const blank = () => el('span', { class: 'blank' }, BLANK)
/** The city's value, exactly as it came. */
const exact = (value: unknown): Value => (value == null || value === '' ? null : typeof value === 'object' ? JSON.stringify(value) : String(value))
const order = new Intl.Collator('en', { numeric: true })
const numeric = /^-?\d+(\.\d+)?$/
const compare = (x: string | number, y: string | number) => (numeric.test(String(x)) && numeric.test(String(y)) ? Number(x) - Number(y) : order.compare(String(x), String(y)))
const words = (text: string) => text.toLowerCase().split(/\s+/).filter(Boolean)
const count = <T>(list: T[]) => [...Map.groupBy(list, (item) => item)].map(([item, all]) => [item, all.length] as const).sort((a, b) => b[1] - a[1])
const one = (selector: string) => document.querySelector<HTMLElement>(selector)!
const main = one('main')
const dialog = document.querySelector('dialog')!

/** The five groups we count by. Several of the city's statuses can share one. */
const COUNTED = { open: 'Open', city_fixed: 'Resolved', duplicate: 'Duplicate', sent_elsewhere: 'Sent elsewhere', closed_other: 'Closed another way' }
const HINT: Record<string, string> = {
  'Open over 30 days, and not changed after its first day': 'The city has not changed the record since that day.',
  'Changed a day or more after closing': 'The city edited the record after closing it. The data does not say what changed.',
  'No status label': "The city left Status blank, so we go by Request Status alone.",
  'Open, but a newer report at the same address is Resolved': 'This one may be done too.',
  'No place found': 'We could not turn the address into a block or corner.',
  'City gave no usable map point': "The city's point is missing or outside New Orleans.",
}

/** One filter box. A number means exactly that number, and >30 or <30 work too. */
function passes(value: Value, filter: string, exactly: boolean) {
  if (exactly) return (value === null ? BLANK : String(value)) === filter
  const limit = /^([<>]?)(=?)(\d+)$/.exec(filter.replace(/[\s,]/g, ''))
  if (limit && typeof value === 'number') {
    const edge = Number(limit[3])
    return ((!limit[1] || !!limit[2]) && value === edge) || (limit[1] === '>' && value > edge) || (limit[1] === '<' && value < edge)
  }
  const text = value === null ? BLANK : String(value).toLowerCase()
  return words(filter).every((word) => text.includes(word))
}

/** A table you can search, and sort and filter by every column. */
function table<T>({ title, about, find, rows, cols, sort }: Tab<T>, extra: { above?: Child[]; keep?: (row: T) => boolean; picked?: () => boolean; unpick?: () => void } = {}) {
  let [by, way] = [cols.findIndex(({ name }) => name === sort[0]), sort[1]]
  let shown = 100
  const values = rows.map((row) => cols.map(({ get }) => get(row)))
  const texts = values.map((cells) => cells.join(' ').toLowerCase())
  const search = el('input', { type: 'search', placeholder: find, 'aria-label': find })
  const total = el('strong', { role: 'status' })
  const body = el('tbody')
  const filters = cols.map(({ name }, i) => {
    const label = `Filter by ${name}`
    const options = count(values.map((cells) => cells[i]!))
    const numbers = values.some((cells) => typeof cells[i] === 'number')
    if (numbers || options.length > 30 || options.length === rows.length)
      return el('input', { type: 'search', 'aria-label': label, placeholder: numbers ? 'Like >30' : 'Filter' })
    return el('select', { 'aria-label': label }, el('option', { value: '' }, 'All'), ...options.map(([value]) =>
      el('option', { value: String(value ?? BLANK) })))
  })
  const draw = () => {
    const wanted = words(search.value)
    const active = filters.flatMap((filter, i) => (filter.value ? [[i, filter.value, filter instanceof HTMLSelectElement] as const] : []))
    for (const filter of filters) filter.classList.toggle('on', !!filter.value)
    const found: number[] = []
    // Each list counts what the other filters leave, so its numbers match what picking it shows.
    const left = filters.map(() => new Map<string, number>())
    for (const row of rows.keys()) {
      if (!(extra.keep?.(rows[row]!) ?? true) || !wanted.every((word) => texts[row]!.includes(word))) continue
      const failed = active.filter(([i, filter, exactly]) => !passes(values[row]![i]!, filter, exactly)).map(([i]) => i)
      if (!failed.length) found.push(row)
      if (failed.length > 1) continue
      for (const i of failed.length ? failed : left.keys()) {
        const value = String(values[row]![i] ?? BLANK)
        left[i]!.set(value, (left[i]!.get(value) ?? 0) + 1)
      }
    }
    filters.forEach((filter, i) => {
      if (filter instanceof HTMLSelectElement) for (const option of [...filter.options].slice(1)) {
        const many = left[i]!.get(option.value) ?? 0
        option.textContent = `${option.value} (${number(many)})`
        option.disabled = !many && !option.selected
      }
    })
    // Blanks always go last.
    found.sort((a, b) => {
      const [x, y] = [values[a]![by]!, values[b]![by]!]
      if (x === null || y === null) return Number(x === null) - Number(y === null)
      return way * compare(x, y)
    })
    titles.forEach((head, i) => (i === by ? head.setAttribute('aria-sort', way > 0 ? 'ascending' : 'descending') : head.removeAttribute('aria-sort')))
    total.textContent = found.length === rows.length ? `All ${number(rows.length)}` : `${number(found.length)} of ${number(rows.length)}`
    clear.hidden = !search.value && !active.length && !extra.picked?.()
    more.hidden = found.length <= shown
    body.replaceChildren(...found.slice(0, shown).map((row) => el('tr', {}, ...cols.map(({ show, ours, line }, i) => {
      const value = values[row]![i]!
      return el('td', { class: `${ours ? 'ours' : 'exact'} ${line ? 'line' : ''}` }, show?.(rows[row]!) ?? (value === null ? blank() : typeof value === 'number' ? number(value) : value))
    }))))
  }
  const redraw = () => { shown = 100; draw() }
  const reset = () => {
    for (const box of [search, ...filters]) box.value = ''
    extra.unpick?.()
    redraw()
  }
  const clear = button(['Clear filters'], () => { reset(); search.focus() }, { class: 'link' })
  const more = button(['Show 100 more'], () => { shown += 100; draw() }, { class: 'more' })
  const titles = cols.map(({ name, ours }, i) => el('th', { scope: 'col', class: ours ? 'ours' : '' }, button([name], () => {
    // Numbers start with the largest.
    way = by === i ? (way > 0 ? -1 : 1) : values.some((cells) => typeof cells[i] === 'number') ? -1 : 1
    by = i
    draw()
  })))
  for (const box of [search, ...filters]) box.addEventListener('input', redraw)
  draw()
  const node = el('div', {}, el('h1', {}, title), el('p', { class: 'small' }, ...about), ...(extra.above ?? []), el('div', { class: 'say' }, search, total, clear),
    el('div', { class: `scroll ${extra.keep ? 'reports' : ''}`, tabindex: '0', role: 'region', 'aria-label': title }, el('table', {}, el('thead', {}, el('tr', {}, ...titles),
      el('tr', {}, ...filters.map((filter, i) => el('td', { class: cols[i]!.ours ? 'ours' : '' }, filter)))), body)), more)
  return { node, redraw, reset }
}

const days = (from: string, to: string) => Math.max(0, Math.round((Date.parse(to) - Date.parse(from)) / 86_400_000))
const waited = ({ report }: Item, asOf: string) =>
  !report || (report.status !== 'open' && !report.closed) ? null : days(report.created, report.closed ?? asOf)
const place = ({ report }: Item) => report?.place ?? null

/** One report: each city value beside what we turn it into. */
function open(item: Item, { columns, summary }: Data) {
  const { row, report, where, placed, check } = item
  const wait = waited(item, summary.asOf)
  const made: Record<string, Value | undefined> = report ? {
    service_request: report.id, date_created: report.created, case_close_date: report.closed, address_councildis: report.district,
    request_status: report.status === 'open' ? 'Counted as open' : 'Counted as closed', status: `Counted as ${COUNTED[report.status].toLowerCase()}`, final_address: report.place, latitude: report.lat, longitude: report.lon,
  } : {}
  const facts: [string, string][] = [
    ['Days', wait === null ? 'No closing date' : `${number(wait)} ${report?.status === 'open' ? 'waiting' : 'until it was closed'}`],
    ['How we placed it', placed], ['Where it shows', where], ['To check', check.join('. ') || 'Nothing'],
  ]
  dialog.replaceChildren(
    el('div', { class: 'head' }, el('div', {}, el('h1', { id: 'which' }, exact(row.service_request) as string)), button(['×'], () => dialog.close(), { 'aria-label': 'Close' })),
    el('p', { class: 'says' }, `Request Status: ${exact(row.request_status) ?? BLANK}. Status: ${exact(row.status) ?? BLANK}`),
    el('table', {}, el('tr', {}, ...["City's column", "City's exact value"].map((head) => el('th', { scope: 'col' }, head)), el('th', { scope: 'col', class: 'ours' }, 'What we turn it into')),
      ...columns.filter(({ filled }) => filled !== null).map(({ name, fieldName, use }) => el('tr', {}, el('th', { scope: 'row' }, name), el('td', { class: 'exact' }, String(exact(row[fieldName]) ?? BLANK)),
        el('td', { class: 'ours' }, fieldName in made ? String(made[fieldName] ?? 'Nothing') : (use ?? 'Not used')))),
      ...facts.map(([name, value]) => el('tr', {}, el('th', { scope: 'row', class: 'ours' }, name), el('td', { class: 'ours' }), el('td', { class: 'ours' }, value)))),
  )
  dialog.showModal()
}

const isHome = (where: string) => /^(Home|"Not on)/.test(where)
const GROUPS: [name: string, color: string, has: (where: string) => boolean][] = [
  ['Older and closed, on its own page', '#7d89a3', (where) => where.startsWith('Its own')],
  ['Not on the map, but in search', 'var(--gray)', (where) => where.startsWith('Search')],
  ['On the home page', '#fff', isHome],
  ['Something is wrong with the row', 'var(--orange)', (where) => /^(Left out|Stops)/.test(where)],
]

function reports(data: Data) {
  const { rows, columns, summary } = data
  let [check, group, only] = ['', '', '']
  // The buttons themselves, not a search of the page: this tab may not be on it.
  const pressed = (buttons: Iterable<HTMLElement>, value: string) => {
    for (const node of buttons) node.setAttribute('aria-pressed', String(node.dataset.pick === value))
  }
  const pick = (newCheck: string, newGroup: string) => {
    [check, group] = [newCheck, newGroup]
    pressed(chips, check)
    pressed(document.querySelectorAll<HTMLElement>('.flow [data-pick]'), group)
    block.textContent = `Only ${only}, reports made since 2022`
    block.hidden = !only
    hint.textContent = HINT[check] ?? ''
    hint.hidden = !hint.textContent
  }
  const city = (fieldName: string, name: string): Col<Item> => ({ name, get: ({ row }) => exact(row[fieldName]), line: true })
  const named = new Map(columns.filter(({ filled }) => filled !== null).map(({ fieldName, name }) => [fieldName, city(fieldName, name)]))
  const first = ['service_request', 'final_address', 'request_status', 'status'].map((field) => {
    const col = named.get(field)
    if (!col) throw new Error(`The city no longer has ${field}`)
    named.delete(field)
    return col
  })
  first[0]!.show = (item) => button([exact(item.row.service_request) as string ?? BLANK], () => open(item, data), { class: 'open' })
  const cols: Col<Item>[] = [
    first[0]!, first[1]!, { name: 'Address we show', get: place, ours: true, line: true }, first[2]!, first[3]!,
    { name: 'Days', get: (item) => waited(item, summary.asOf), ours: true }, ...named.values(),
    { name: 'How we placed it', get: ({ placed }) => placed, ours: true, line: true }, { name: 'Where it shows', get: ({ where }) => where, ours: true },
    { name: 'To check', get: ({ check }) => check.join('. ') || 'Nothing', ours: true },
  ]
  const block = el('p', { class: 'hint', hidden: '' })
  const hint = el('p', { class: 'hint', hidden: '' })
  const chips = count(rows.flatMap(({ check }) => check)).map(([name, many]) => button([`${name} `, el('b', {}, number(many))], () => {
    pick(check === name ? '' : name, group)
    list.redraw()
  }, { 'data-pick': name, 'aria-pressed': 'false' }))
  const list = table({
    title: 'Pothole reports',
    about: [el('span', { class: 'key' }), "White is the city's data, exactly as it comes. ", el('span', { class: 'key ours' }), 'Yellow is what we work out from it.'],
    find: 'Search every column', rows, cols, sort: ['Date Created', -1],
  }, {
    above: [el('div', { class: 'chips', role: 'group', 'aria-label': 'To check' }, el('b', {}, 'To check:'), ...chips), hint, block],
    keep: (item) => (!only || (place(item) === only && item.report!.created >= '2022-01-01')) && (!check || item.check.includes(check)) && (!group || GROUPS.find(([name]) => name === group)![2](item.where)),
    picked: () => !!(check || group || only),
    unpick: () => { only = ''; pick('', '') },
  })
  return { ...list, showBlock: (name: string) => { list.reset(); only = name; pick('', ''); list.redraw() }, pickGroup: (name: string) => { only = ''; pick(check, group === name ? '' : name); list.redraw() } }
}

function render(data: Data) {
  const { rows, columns, reasons, busiest, summary, updated } = data
  const list = reports(data)
  const potholes = Number(reasons.find(({ request_reason }) => request_reason === 'Pothole')?.n)
  const most = Math.max(...reasons.map(({ n }) => Number(n)))
  const bar = (share: number) => el('span', { class: 'meter' }, paint(el('i'), { '--w': `${share * 100}%` }))
  const tabs: Record<string, [name: string, node: HTMLElement]> = {
    reports: ['Reports', list.node],
    busiest: ['Busiest blocks', table<Data['busiest'][number]>({
      title: 'The 20 busiest blocks', about: ['Reports made since 2022. Many are repeats of the same pothole.'], find: 'Find a block', rows: busiest, sort: ['Reports', -1],
      cols: [
        { name: 'Address we show', get: ({ place }) => place, show: ({ place }) => button([place], () => { list.showBlock(place); location.hash = 'reports' }, { class: 'open' }), ours: true },
        { name: 'District', get: ({ district }) => district, ours: true }, { name: 'Reports', ours: true, get: ({ total }) => total, show: ({ total }) => el('span', {}, el('b', {}, number(total)), bar(total / busiest[0]!.total)) },
        { name: 'Open', get: ({ open }) => open, ours: true }, { name: 'Resolved', get: ({ fixed }) => fixed, ours: true }, { name: 'Duplicate', get: ({ duplicate }) => duplicate, ours: true },
        { name: 'Newest', get: ({ newest }) => newest, line: true, ours: true },
      ],
    }).node],
    columns: ['City columns', table<Data['columns'][number]>({
      title: 'Every column the city offers', about: ["The city's file, and what we do with each column."], find: 'Find a column', rows: columns, sort: ['Reports with a value', -1],
      cols: [
        { name: 'Column', get: ({ name, fieldName }) => `${name} ${fieldName}`, show: ({ name, fieldName }) => el('span', {}, el('b', {}, name), el('br'), el('small', {}, fieldName)) },
        { name: 'Reports with a value', ours: true, get: ({ filled }) => filled, show: ({ filled }) => filled === null ? 'Not in our download' : el('span', {}, number(filled), bar(filled / rows.length)) },
        { name: 'What we do with it', get: ({ use }) => use ?? 'Not used', ours: true },
        { name: 'Values', ours: true, get: ({ top }) => top.map(([value]) => value).join(', ') || null, show: ({ top }) => top.length
          ? el('details', {}, el('summary', {}, `${top.length} different`), ...top.map(([value, many]) => el('div', {}, `${value}: ${number(many)}`))) : 'Too many to list' },
      ],
    }).node],
    kinds: ['Other 311 requests', table<Data['reasons'][number]>({
      title: 'Every kind of 311 request', about: ['Since 2012. We use only Pothole.'], find: 'Find a kind, such as drainage', rows: reasons, sort: ['Requests', -1],
      cols: [
        { name: 'Request Reason', get: ({ request_reason }) => exact(request_reason) },
        { name: 'Requests', get: ({ n }) => Number(n), show: ({ n }) => el('span', {}, number(Number(n)), bar(Number(n) / most)) },
      ],
    }).node],
  }
  const links = Object.entries(tabs).map(([id, [name]]) => el('a', { href: `#${id}` }, name))
  one('nav').append(...links)
  const go = () => {
    const now = tabs[location.hash.slice(1)] ? location.hash.slice(1) : 'reports'
    for (const link of links) link.hash === `#${now}` ? link.setAttribute('aria-current', 'page') : link.removeAttribute('aria-current')
    main.replaceChildren(tabs[now]![1])
  }
  const part = (many: number, color: string, name: string, press?: () => void) =>
    paint(button([paint(el('i'), { '--c': color }), el('strong', {}, number(many)), el('span', {}, name)], press ?? (() => {}), press ? { 'aria-pressed': 'false', 'data-pick': name } : { disabled: '' }), { '--n': many })
  const flow = el('div', { class: 'flow' }, part(potholes - rows.length, '#46536f', 'Older and closed, never pulled'), ...GROUPS.flatMap(([name, color, has]) => {
    const many = rows.filter(({ where }) => has(where)).length
    return many ? [part(many, color, name, () => {
      // From another tab, a press always shows the group.
      if (list.node.isConnected || flow.querySelector<HTMLElement>('[aria-pressed=true]')?.dataset.pick !== name) list.pickGroup(name)
      location.hash = 'reports'
    })] : []
  }))
  one('.navy').append(flow, el('div', { class: 'home' }, ...([[summary.city.waiting, 'locations waiting since 2023'], [summary.byReport.city.open, 'open reports since 2023']] as const)
    .map(([many, name]) => el('div', {}, el('strong', {}, number(many)), name))))
  one('footer').append(` The city last updated its file ${new Date(updated * 1000).toLocaleString('en-US', { dateStyle: 'long', timeStyle: 'short' })}. Its newest pothole report is from ${summary.asOf}. Reload to get the data again.`)
  addEventListener('hashchange', go)
  go()
}

dialog.addEventListener('click', ({ target }) => { if (target === dialog) dialog.close() })
try {
  const reply = await fetch('/data')
  if (!reply.ok) throw new Error()
  render((await reply.json()) as Data)
} catch {
  main.replaceChildren(el('p', { role: 'alert' }, "The city's data did not load. Reload the page to try again."))
}
