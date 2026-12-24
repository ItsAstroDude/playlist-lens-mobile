# Festive 2026: playlist.lens app (2.0.67)

## What users see
A string of lights across the top of Home: three loops of wire hooked on small pins,
nine bulbs in warm glass colours (amber, red, green, warm white, blue) that hang over the
big card's top edge. They clear the card's top row (the label and the `#1 artist` link),
and the numbers, charts, playback and contrast are unchanged. The bulbs breathe slowly
between half and full brightness, each at a different moment.
Lights appear only on Home, nowhere else in the app. What's new shows one short
entry, 2.0.67 "Lights up".

- **Season:** on from 1 Dec 2026 through the end of 1 Jan 2027 in the phone's local time
  (`utils/festive.ts` `isFestive`). Home checks again each time it comes back into view,
  so the lights come down by themselves on 2 Jan with no new release.
- **Reduce motion** (the phone's setting or the app's own): bulbs stay lit, no twinkle.
- **Touch and screen readers:** `pointerEvents="none"`, hidden from TalkBack.
- **Lag:** one twinkle clock for all nine bulbs, started when Home comes into view and
  cancelled when it leaves. When the lights are down, no animated views exist at all.
  Nothing scrolls or re-renders. Outside the season, Home's layout is exactly as before.
  While the lights are up, it has a 10 px strip above the card.
- **Nothing else changes:** auth, data, API, storage and tracking are untouched. No new
  dependencies: react-native-svg and Reanimated are already in the build. JS only.

## Base: the live branch, not master
`master` is 2.0.54 but the phone runs **2.0.66**, which lives on
`claude/funny-hypatia-6ppu2a` (master is its ancestor). Building from master would have
rolled the phone back twelve releases, so this branch starts from 2.0.66 (`9604fac`),
as CLAUDE.md requires. Runtime still resolves to the installed APK's
`c1dfa221734edc73cc8aac3ffeed4b3ac38321ff` (versionCode 6).

## Tests
- `npx tsc --noEmit`: clean.
- `npx jest`: 66 suites, **512 passed**. New: `__tests__/festive.test.ts` covers on
  (24 Dec, 31 Dec, 1 Jan), the boundary (1 Jan 23:59:59.999 on, 2 Jan 00:00 off), off
  (before 1 Dec, after 2 Jan, next Christmas), and the garland geometry.
- **Screenshots:** this project has no web build, so I checked the look on an HTML
  replica of Home's card that uses the same geometry code. That led to three changes:
  bigger bulbs, pins at the hooks, and bulbs tilted to follow the wire. The glow also
  became a soft radial fade. **Not yet seen on the phone.**

## Ship steps
```bash
git checkout festive-2026      # it is 2.0.66 + this commit
npx expo-updates runtimeversion:resolve --platform android   # must print c1dfa221734edc73cc8aac3ffeed4b3ac38321ff
export EXPO_TOKEN=dummy-token-proxy-injects
npx eas-cli@latest update --branch preview --platform android --message "2.0.67 Lights up: festive lights across the top of Home" --non-interactive
```
Then merge `festive-2026` into master. That brings master up to the live app too.

**Can this environment ship it?** Yes. The cloud session that made this branch has the
Expo token injected for api.expo.dev, and it published 2.0.53/2.0.54 this way. It was
told not to publish this time.

## What else would go out with it
- Nothing unreleased from the live branch: its top commit is 2.0.66, the newest update
  on `preview`.
- Merging into master will also bring 2.0.55–2.0.66 onto master. They are already on the
  phone, so this changes nothing for users.
- **Not included:** `fix/rewind-lag` has one commit that is on no release, `51c431c`
  "Skip the Reanimated leak patch if its internal API is gone". It is worth a look
  separately.
