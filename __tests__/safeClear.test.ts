/** Clear cache and the unset-look defaults: things you made must survive. */
import { storage, clearCaches } from '@/utils/cache'
import { getFontId, getAccentId } from '@/utils/settings'
import { activeFontId, activeAccentId } from '@/constants/theme'

it('Clear cache drops what rebuilds and keeps everything else', () => {
  storage.clearAll()
  const goes = ['playlists', 'analysis:p', 'tracks:p', 'palette:p', 'taste_profile', 'taste.preview.v1', 'artmiss2:x', 'stat_cache.v2.x']
  const stays = ['outbox.v1', 'queue_cart', 'playlist_order', 'game.rank.best', 'recap_hidden_years', 'taste_share_code', 'art_reports',
    'tracking_cursor', 'tutorial_seen_v1', 'patch_seen_version', 'spark.mode', 'plays.version', 'wrapped_stats', 'settings.accentId', 'a_key_added_later']
  for (const k of [...goes, ...stays]) storage.set(k, 'v')
  clearCaches()
  expect(storage.getAllKeys().sort()).toEqual([...stays].sort())
})

it('a look never chosen reads the same in Settings as the one in use', () => {
  storage.clearAll()
  expect(getFontId()).toBe(activeFontId())
  expect(getAccentId()).toBe(activeAccentId())
})
