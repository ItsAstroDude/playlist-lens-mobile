/**
 * The big card on Home (2.0.61): the one thing worth opening right now. The year in review
 * in season (until you've played it), your week once there's a bit of it, last week on a
 * Monday, the era you're in, or everything so far. `pickMoment` is pure; `readMoment`
 * gathers the facts from what's already saved, so the card is there at once.
 */
import { storage } from '@/utils/cache'
import { runSync, peekCached } from '@/utils/sqlJob'
import { localOffsetSec, periodComparison, periodStatsJob, yearsWithPlays, type PeriodStats } from '@/utils/stats'
import { eraRange, type Era } from '@/utils/eras'
import { reviewYear } from '@/utils/yearReview'
import { fmtListen } from '@/utils/story'
import { fmtHours, type WrappedStats } from '@/utils/wrapped'
import { trackingEnrolled } from '@/utils/tracking'
import { loadCachedWrapped } from '@/hooks/useWrapped'

export interface Moment {
  id:      'review' | 'week' | 'lastWeek' | 'era' | 'life' | 'empty'
  kicker:  string
  value:   string
  /** A name rather than a number: set smaller, and allowed two lines. */
  words?:  boolean
  line:    string
  /** Whose photo is behind it. */
  photo?:  string
  /** Say who's #1 in the corner. */
  top?:    boolean
  button?: string
  icon?:   'play' | 'hourglass-outline' | 'pulse'
  href?:   string
  /** Lines of the strip this card already says (utils/stripLines ids). */
  covers:  string[]
}

export interface HomeFacts {
  /** 0 = Sunday. */
  weekday:  number
  review:   { year: number; back: 0 | 1; ms?: number; topArtist?: string } | null
  week:     { ms: number; delta: number | null; topArtist?: string } | null
  lastWeek: { ms: number; topArtist?: string } | null
  era:      Era | null
  life:     { ms: number; topArtist?: string } | null
  tracked:  boolean
}

/** Less than this, and a week isn't worth the big card yet. */
const WEEK_MIN = 3_600_000

export function pickMoment(f: HomeFacts): Moment {
  const { review, week, lastWeek, era, life } = f
  if (review) return {
    id: 'review', kicker: 'Your year in review', value: String(review.year), photo: review.topArtist, top: true,
    line: review.ms ? `${fmtHours(review.ms)} of music, your eras and a poster to keep` : 'Your months, your eras and a poster to keep',
    button: 'Play it', icon: 'play', href: `/story?kind=year&back=${review.back}`, covers: ['s.review'],
  }
  if ((!week || week.ms < WEEK_MIN) && f.weekday === 1 && lastWeek && lastWeek.ms >= WEEK_MIN) return {
    id: 'lastWeek', kicker: 'Last week', value: fmtListen(lastWeek.ms), photo: lastWeek.topArtist, top: true,
    line: 'of music, start to finish', button: 'Play last week', icon: 'play', href: '/story?kind=week&back=1', covers: [],
  }
  const thisWeek = (): Moment => ({
    id: 'week', kicker: 'This week', value: fmtListen(week!.ms), photo: week!.topArtist, top: true,
    line: week!.delta === null ? 'of music so far' : `${week!.delta >= 0 ? '+' : ''}${week!.delta}% vs last week at this point`,
    button: 'Play your week', icon: 'play', href: '/story?kind=week', covers: ['w.time', 'w.artist'],
  })
  if (week && week.ms >= WEEK_MIN) return thisWeek()
  if (era) return {
    id: 'era', kicker: 'You’re in your', value: `${era.artist} era`, words: true, photo: era.artist,
    line: `${fmtHours(era.ms)} · ${eraRange(era).replace(/^S/, 's')}`,
    button: 'See your eras', icon: 'hourglass-outline', href: '/eras', covers: ['s.era'],
  }
  if (week && week.ms >= 60_000) return thisWeek()
  if (life && life.ms > 0) return {
    id: 'life', kicker: 'All time', value: fmtHours(life.ms), photo: life.topArtist, top: true,
    line: 'of listening, all in all', button: 'Play your story', icon: 'play', href: '/story?kind=all', covers: ['l.time', 'l.artist'],
  }
  return {
    id: 'empty', kicker: 'Your week in music', value: 'Starts here', words: true, covers: [],
    ...(f.tracked
      ? { line: 'Play something on Spotify and it shows up here within the hour.' }
      : { line: 'Save every play, and this fills up with your week.', button: 'Turn on listening tracking', icon: 'pulse' as const, href: '/settings' }),
  }
}

const SEEN = 'home.reviewSeen'
/** The review was opened: Home moves on. A finished year (January) gets the card again. */
export function markReviewSeen(year: number, back: number): void { storage.set(SEEN, `${year}:${back}`) }

const quiet = <T,>(f: () => T): T | null => { try { return f() } catch { return null } }

export function readMoment(now: Date = new Date()): Moment {
  const off = localOffsetSec(now)
  const life = peekCached<WrappedStats | null>('allTime') ?? quiet(loadCachedWrapped)
  const r = reviewYear(now)
  const showReview = r && storage.getString(SEEN) !== `${r.year}:${r.back}` && quiet(yearsWithPlays)?.includes(r.year)
  const y = r ? life?.byYear?.find(x => x.year === r.year) : undefined
  const c = quiet(() => periodComparison('week', now, off))
  const last = now.getDay() === 1
    ? quiet(() => runSync(periodStatsJob('week', { now, offsetSec: off, back: 1, topN: 1 })) as PeriodStats) : null
  return pickMoment({
    weekday: now.getDay(),
    review: showReview ? { ...r, ms: y?.ms, topArtist: y?.topArtist || undefined } : null,
    week: c ? { ms: c.current.ms, delta: c.deltaMs, topArtist: c.current.topArtists[0]?.name } : null,
    lastWeek: last ? { ms: last.ms, topArtist: last.topArtists[0]?.name } : null,
    // A saved "now" can be weeks old: only an era that reaches the last fortnight counts.
    era: peekCached<Era[]>('eras')?.find(e => e.now && e.end * 1000 > now.getTime() - 14 * 86_400_000) ?? null,
    life: life?.totalStreams ? { ms: life.totalMs, topArtist: life.topArtists?.[0]?.name } : null,
    tracked: trackingEnrolled(),
  })
}
