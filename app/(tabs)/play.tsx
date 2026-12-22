import React, { useState } from 'react'
import { View, Text, StyleSheet, Pressable } from 'react-native'
import { ScrollView } from 'react-native-gesture-handler'
import { SafeAreaView } from 'react-native-safe-area-context'
import { router } from 'expo-router'
import { Colors, FontFamily, FontSize, Spacing } from '@/constants/theme'
import { haptic } from '@/constants/animation'
import { TabHeader, IconButton, Card, ListRow } from '@/components/ui'
import { Icon } from '@/components/ui/Icon'
import { useNowPlayingGutter } from '@/hooks/useNowPlayingGutter'
import { MoreOrLess } from '@/components/play/MoreOrLess'
import { BlindFive } from '@/components/play/BlindFive'
import { RankIt } from '@/components/play/RankIt'
import { WhenGame } from '@/components/play/WhenGame'

type GameId = 'more' | 'blind' | 'rank' | 'when'
const GAMES: GameId[] = ['more', 'blind', 'rank', 'when']

/**
 * The Play tab: minigames on your own listening, in Wrapped's old slot while Wrapped is
 * rebuilt (it lives in Settings › About › Labs for now). Four games (components/play),
 * one under the other (2.0.40; chips in 2.0.39): press Play on one and it has the screen
 * to itself, with "all games" to come back.
 */
export default function PlayTab() {
  const gutter = useNowPlayingGutter()
  const [active, setActive] = useState<GameId | null>(null)
  // Back to all games: the game left starts over at its own card (a new key remounts it).
  const [gen, setGen] = useState<Record<GameId, number>>({ more: 0, blind: 0, rank: 0, when: 0 })
  const back = () => {
    if (!active) return
    haptic.light()
    setGen(x => ({ ...x, [active]: x[active] + 1 }))
    setActive(null)
  }

  return (
    <View style={styles.container}>
      <SafeAreaView style={styles.safe} edges={['top']}>
        <TabHeader
          title="play"
          subtitle="How well do you know your own listening?"
          titleRight={
            <>
              <IconButton icon="time-outline" label="History: every play, searchable, by day" onPress={() => router.push('/history')} />
              <IconButton icon="albums-outline" label="Recaps: past weeks, months, seasons and years" onPress={() => router.push('/recaps')} />
            </>
          }
        />

        <ScrollView contentContainerStyle={{ paddingHorizontal: Spacing.lg, paddingBottom: 130 + gutter, gap: Spacing.md }}
          showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled">

          {/* Rewind is still being rebuilt: one quiet row, out of the way during a game. */}
          {!active && (
            <Card>
              <ListRow icon="time-outline" label="Rewind" hint="Your week in music · being rebuilt"
                onPress={() => { haptic.light(); router.push('/wrapped') }} last />
            </Card>
          )}

          {active && (
            <Pressable onPress={back} hitSlop={8} style={styles.back} accessibilityRole="button" accessibilityLabel="All games">
              <Icon name="chevron-back" size={16} color={Colors.textSecondary} />
              <Text style={styles.backText}>all games</Text>
            </Pressable>
          )}
          {GAMES.map(id => (active == null || active === id) && (
            <View key={`${id}-${gen[id]}`} style={{ gap: Spacing.md }}>
              {id === 'more' && <MoreOrLess onStart={() => setActive('more')} />}
              {id === 'blind' && <BlindFive onStart={() => setActive('blind')} />}
              {id === 'rank' && <RankIt onStart={() => setActive('rank')} />}
              {id === 'when' && <WhenGame onStart={() => setActive('when')} />}
            </View>
          ))}
        </ScrollView>
      </SafeAreaView>
    </View>
  )
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: 'transparent' },
  safe:      { flex: 1 },
  back:      { flexDirection: 'row', alignItems: 'center', gap: 4, alignSelf: 'flex-start', minHeight: 32 },
  backText:  { fontFamily: FontFamily.monoMedium, fontSize: FontSize.sm, color: Colors.textSecondary },

})
