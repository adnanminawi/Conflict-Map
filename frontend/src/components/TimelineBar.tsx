// The map timeline: ‹ 12 Mar 2025 › at the top left of the map.
// ‹ › go one change back / forward: to the previous / next date on which a frontline changed
// (not every day: most days nothing changes). "Today" goes back to the live map.

interface Props {
  dates: string[] // the dates with a frontline change, oldest first ("2025-03-10")
  date: string | null // the date shown, null = today (the live map)
  lastUpdate: string | null // the newest frontline version on the map now = the change being shown
  loading: boolean
  onChange: (date: string | null) => void
}

// "2025-03-12" → "12 Mar 2025"
function nice(date: string): string {
  return new Date(`${date}T00:00:00Z`).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' })
}

function todayText(): string {
  return new Date().toISOString().slice(0, 10)
}

export default function TimelineBar({ dates, date, lastUpdate, loading, onChange }: Props) {
  const today = todayText()
  const shown = date ?? today
  // The dates are text like "2025-03-10", so < and > compare them as dates.
  // current = the change the map shows now: the newest frontline version on it (else the newest date up to the shown day).
  // ‹ goes to the date just BEFORE it: one change back per click. (From "Today", the last change looks exactly like today.)
  const current = lastUpdate ?? [...dates].reverse().find((d) => d <= shown) ?? null
  const previous = current === null ? null : ([...dates].reverse().find((d) => d < current) ?? null)
  const next = date === null ? null : (dates.find((d) => d > shown) ?? null)

  // Today (or later) = the live map
  function go(to: string | null) {
    onChange(to === null || to >= today ? null : to)
  }

  return (
    <div className={date ? 'timeline-bar past' : 'timeline-bar'} role="group" aria-label="Map timeline">
      <button
        type="button"
        className="timeline-arrow"
        disabled={!previous || loading}
        onClick={() => go(previous)}
        aria-label="Previous change"
        title={previous ? `Previous change: ${nice(previous)}` : 'No earlier change'}
      >
        <svg viewBox="0 0 24 24" aria-hidden="true">
          <path d="M15 6l-6 6 6 6" />
        </svg>
      </button>

      <div className="timeline-date" aria-live="polite">
        <span className="timeline-date-main">{date ? nice(date) : 'Today'}</span>
        <span className="timeline-date-sub">
          {loading ? 'Loading…' : lastUpdate ? `Frontlines from ${nice(lastUpdate)}` : 'No frontlines yet'}
        </span>
      </div>

      <button
        type="button"
        className="timeline-arrow"
        disabled={date === null || loading}
        onClick={() => go(next)} // no later change = back to today
        aria-label="Next change"
        title={date === null ? 'This is today' : next ? `Next change: ${nice(next)}` : 'Back to today'}
      >
        <svg viewBox="0 0 24 24" aria-hidden="true">
          <path d="M9 6l6 6-6 6" />
        </svg>
      </button>

      {date && (
        <button type="button" className="timeline-today" onClick={() => go(null)}>
          Today
        </button>
      )}
    </div>
  )
}
