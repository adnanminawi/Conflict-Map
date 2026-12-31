import { useActiveWars } from '../hooks/useActiveWars'

interface Props {
  current?: string // the War Room page that is open (its slug): its button is marked as the current page
  ar?: boolean
  className?: string // 'war-link-menu' in a phone menu: a plain row instead of a red button
}

// The red "War Room" button in the top bars, one per war going on. Nothing shows when no war is going on.
export default function WarRoomLink({ current, ar = false, className = '' }: Props) {
  const wars = useActiveWars()
  if (wars.length === 0) return null
  return (
    <>
      {wars.map((w) => (
        <a
          key={w.id}
          className={`war-link ${className}`}
          href={`/war/${w.slug}${ar ? '?lang=ar' : ''}`}
          aria-current={current === w.slug ? 'page' : undefined}
          title={ar ? w.title_ar ?? w.title : w.title}
        >
          <span className="war-link-dot" aria-hidden="true" />
          {wars.length > 1 ? (ar ? w.title_ar ?? w.title : w.title) : ar ? 'غرفة الحرب' : 'War Room'}
        </a>
      ))}
    </>
  )
}