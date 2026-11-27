# Food Tracker: Plan

A personal app for a weight-gain journey. It reminds me when to eat and what, makes logging a single tap, and keeps me consistent with forgiving streaks. It runs on my Android phone, home PC and work PC, all synced.

**Status (2026-11-27):** Expo project scaffolded (SDK 58, Expo Router, TypeScript) with placeholder Today / Plan / Meals / Weight tabs. No features or backend yet.

## Decisions

### Platforms

- **Android only.** iOS support is not needed. The phone gets a native Android app.
- **PCs (home and work, Windows)** run the same codebase as an installable web app (PWA) in Edge or Chrome.
- **Develop on native Windows, not WSL2.** Android Studio, USB `adb`, the emulator, and the phone loading code over Wi-Fi all work there without workarounds. Keep the repo on the Windows side only: `node_modules` contains OS-specific binaries, so don't share one checkout between WSL and Windows.

### Stack

| Layer | Choice |
|---|---|
| App | Expo (React Native + TypeScript), Expo Router. Use a development build, not Expo Go, because of the native modules |
| Desktop | The same Expo code exported for web and made installable as a PWA, with a hand-written service worker for Web Push |
| Backend | Supabase: Postgres, Auth (magic link), Row Level Security, Realtime, Edge Functions, pg_cron |
| Android push | Firebase Cloud Messaging (FCM) |
| Desktop push | Web Push (VAPID) |
| Android extras | `react-native-android-widget` (home screen widget), `react-native-health-connect` (weight from smart-scale apps) |
| Builds | Build locally with `npx expo run:android` and install the APK directly (no Play Store). Add EAS Update later for over-the-air updates |
| Web hosting | Cloudflare Pages or Vercel (free tier) |

### Architecture

```
Android phone ── Expo app (native) ─────┐
Home PC ─┐                               ├── Supabase (Postgres + Auth + Realtime)
Work PC ─┴── same code, as a web app ───┘        │
                                   pg_cron (every 5 min) → Edge Function
                                     ├── FCM → Android
                                     └── Web Push → PCs
```

- **The server sends the reminders.** The Edge Function checks which planned meals are due and not yet logged, then sends the push. This makes three things possible:
  - no reminder for a meal that was already logged
  - one follow-up nudge if a meal is still not logged about 30 minutes later
  - evening catch-up suggestions
- **Per-device notification windows** (e.g. work PC weekdays 09–17, home PC evenings, phone always), so the same reminder doesn't arrive on three devices.
- **Repeat notifications share a tag**, so they replace each other instead of stacking.
- **Realtime sync:** a meal logged on one device shows up on the others immediately.

## Product principles

1. **Not a calorie counter.**
   - A library of go-to meals with calories and protein pre-filled.
   - A weekly plan made of meal slots.
   - The notification says exactly what to eat.
   - Logging is one tap: **Ate it / Ate half / Swapped**.
2. **Track the weight trend.**
   - Daily weigh-ins, shown as a 7-day moving average.
   - Target gain: 0.25–0.5% of bodyweight per week.
   - If the trend stalls for 2 weeks, suggest about +250 kcal (e.g. an extra snack).
3. **Forgiving streaks.**
   - A day counts at ≥90% of the calorie target.
   - Earn a streak freeze for every 7-day streak, with up to 2 saved.
   - Show a weekly score (e.g. 6/7) alongside the streak.
   - "Never miss twice": warn after 2 missed days in a row.
4. **Easy catch-up.**
   - Calorie-dense add-ons: +190 kcal for 2 tbsp peanut butter, +120 kcal for 1 tbsp olive oil.
   - Shakes.
   - An evening suggestion like "you're 600 kcal short → here's a 600 kcal shake".
5. **Less friction.**
   - A morning preview ("Today: 3,100 kcal in 5 meals").
   - A weekly shopping/prep list built from the plan.
6. **Motivation.**
   - A weight trend chart.
   - Milestones (first kg gained, 30-day streak).
   - Optional monthly progress photos.
   - A home screen widget with the streak, today's progress and the next meal.

## First version (MVP)

1. Meal library and weekly plan, with separate workday and weekend schedules.
2. Server-sent push reminders with one-tap logging (notification action buttons) and one follow-up nudge.
3. Daily calorie and protein progress, plus the forgiving streak.
4. Weigh-ins with a 7-day average chart.

**Next:**
- Home screen widget
- Automatic calorie adjustment
- Catch-up suggestions
- Shopping list
- Health Connect weight import (moves into the MVP if I have a smart scale)
- Lift tracking

## Data model (draft)

Every table has `user_id uuid default auth.uid()` and an RLS policy of `user_id = auth.uid()`.

- `meals`: name, kcal, protein_g, notes
- `plan_slots`: day type (workday/weekend) or weekday, time, meal_id
- `meal_logs`: slot, meal, eaten_at, portion (1.0 / 0.5), swapped_meal_id
- `weigh_ins`: date, kg, source (manual / health_connect)
- `devices`: platform, push token or subscription, notification windows
- `streak_freezes`: earned_at, used_on
- Daily totals and streaks are computed with SQL views or functions.

## Open questions

- Can the work PC show browser notifications, or does IT block them?
- Is there a smart scale? If yes, Health Connect import goes into the MVP.
- Do I lift weights? That decides whether lift tracking comes early.

## Dev environment setup (Windows)

1. Node.js (LTS) and Git for Windows.
2. Android Studio, which includes the SDK, `adb`, the emulator and a bundled JDK. Set `ANDROID_HOME` as described in Expo's Android Studio setup guide.
3. On the phone: turn on Developer options, then USB debugging.
4. Supabase: use a free hosted project for development. Docker Desktop is only needed to run Supabase locally.
5. A Firebase project for FCM, needed once Android push is wired up.
