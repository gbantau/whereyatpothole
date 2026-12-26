// What the city's published counts allow us to say. Never adds two of them together.
import { age } from './data.ts'

export type Count = { from: string; through: string; filled: number; filledBeforeGoalApprox?: number; filledBeforeGoalSource?: string; published: string; source: string }
/** The shape of data/city-counts.json. */
export type Counts = {
  weeklyGoals: { potholes: number; from: string }[]
  potholesFilled: Count[]
}
export type Verdict = 'beat' | 'met' | 'close' | 'behind' | 'streak' | 'zero'

const isWeek = ({ from, through }: Count) => age(from, through) <= 6

export const goalOn = ({ weeklyGoals }: Counts, date: string) =>
  weeklyGoals.findLast(({ from }) => from <= date) ?? weeklyGoals[0]!

function verdict(data: Counts, weeks: Count[]): Verdict {
  const { filled, through } = weeks.at(-1)!
  const goal = goalOn(data, through).potholes
  if (filled === 0) return 'zero'
  if (filled >= goal) return filled > goal ? 'beat' : 'met'
  const three = weeks.slice(-3)
  const inARow =
    three.length === 3 &&
    three.every((week, i) => week.filled < goalOn(data, week.through).potholes && (!i || age(three[i - 1]!.through, week.through) === 7))
  return inARow ? 'streak' : filled >= goal * 0.8 ? 'close' : 'behind'
}

export function score(data: Counts, today: string) {
  const year = today.slice(0, 4)
  const all = data.potholesFilled.toSorted((a, b) => a.through.localeCompare(b.through))
  const weeks = all.filter(isWeek)
  // The year so far. A month or a quarter on its own is not a total.
  const total = all.findLast((count) => !isWeek(count) && count.from.endsWith('-01-01'))!
  const newest = weeks.at(-1)
  // A week leads only while it is the latest word. After 14 days nothing says behind, met or beat.
  const week = newest && newest.through >= total.through && age(newest.through, today) <= 14 ? newest : undefined
  const goal = goalOn(data, week?.through ?? today)
  // Only what was filled after the goal began counts toward the average.
  const before = total.filledBeforeGoalApprox ?? 0
  const from = before ? data.weeklyGoals[0]!.from : total.from
  const since = total.filled - before
  const weeksCounted = (age(from, total.through) + 1) / 7
  return {
    year,
    goal: goal.potholes,
    weeks,
    week,
    verdict: week && verdict(data, weeks),
    total,
    count: week ?? total,
    before,
    since,
    weeksCounted,
    average: Math.round(since / weeksCounted / 10) * 10,
    /** Nothing for this year yet, as on January 1. */
    noCount: !week && ![newest, total].some((count) => count?.through.startsWith(year)),
  }
}
