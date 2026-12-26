// Which of the city's street projects each waiting place is on. clean.ts cleans the city's text.
import { cleanProject, meters, simple, type Piece, type Project, type ProjectRow, type Report, type Streets } from './clean.ts'

export type PlacedProject = Project & { places: string[] }

/** The street pieces a place is on: its block, or every piece that ends at its corner. */
function piecesAt({ place, kind, lat, lon }: Report, pieces: Piece[]) {
  const [, first, street] = place?.match(/^(First|\d+) block of (.+)$/) ?? []
  if (street) return pieces.filter(({ name, hundred }) => name === simple(street) && hundred === (Number(first) || 0) / 100)
  if (kind !== 'intersection' || lat === null) return []
  const names = place!.split(' at ').map(simple)
  return pieces.filter(({ name, line }) => names.includes(name) && [line[0]!, line.at(-1)!].some((end) => meters(end, [lon!, lat]) <= 30))
}

/** The city's dated street projects at these reports' places. The city lists each project's street pieces by number. */
export function toProjects(rows: ProjectRow[], reports: Report[], { pieces }: Streets, today: string) {
  const places = Map.groupBy([...new Map(reports.map((report) => [report.place, report])).values()]
    .flatMap((report) => piecesAt(report, pieces).map(({ id }) => ({ id, place: report.place! }))), ({ id }) => id)
  const projects = new Map<string, PlacedProject>()
  for (const row of rows) {
    const here = places.get(Number(row.segmentid))
    const project = here && cleanProject(row, today)
    if (!project) continue
    const key = Object.values(project).join('|')
    const known = projects.get(key)?.places ?? []
    projects.set(key, { ...project, places: [...new Set([...known, ...here.map(({ place }) => place)])].sort() })
  }
  return [...projects].sort(([a], [b]) => (a < b ? -1 : 1)).map(([, project]) => project)
}
