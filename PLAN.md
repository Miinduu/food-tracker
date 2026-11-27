# Food Tracker: Plan

A personal app for a weight-gain journey. It reminds me when to eat and what, makes logging a single tap, and keeps me consistent with forgiving streaks. It runs on my Android phone, home PC and work PC, all synced.

**Status (2026-11-27):** Expo project scaffolded (SDK 58, Expo Router, TypeScript) with placeholder Today / Plan / Meals / Weight tabs. Supabase project live: schema, row level security and magic-link sign-in. A real sign-in hasn't been confirmed yet on web, and Android hasn't been tried (no dev build yet). No features yet.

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
| Backend | Supabase: Postgres, Auth (magic link by email), Row Level Security, Realtime, Edge Functions, pg_cron |
| Database changes | SQL migrations in `supabase/migrations/`, applied by Supabase's GitHub integration on every push to `main` (no preview branches). Table access comes from the project's automatic grants; every table has RLS |
| Android push | Firebase Cloud Messaging (FCM) |
| Desktop push | Web Push (VAPID) |
| Android extras | `react-native-android-widget` (home screen widget), `react-native-health-connect` (weight from smart-scale apps) |
| Builds | Build locally with `npx expo run:android` and install the APK directly (no Play Store). Add EAS Update later for over-the-air updates |
| Web hosting | Cloudflare Pages or Vercel (free tier) |

### Sign-in

- **A magic link by email.** Opening the link signs in the device it's opened on: on Android it opens the app (`foodtracker://sign-in`, which must be in Supabase's Redirect URLs), and on a PC it opens the web app in the default browser. Each device signs in once, and the session then refreshes itself.
- **Why not a code:** a code could be read on the phone and typed on the work PC. But Supabase's built-in email sender doesn't allow editing the email, and its default email has only the link. Switching to a code needs custom SMTP (e.g. a Gmail app password), which also lifts the built-in sender's few-emails-per-hour limit. Revisit if opening the email on each device becomes a problem.
- **Accounts are created in the Supabase dashboard only.** Public sign-ups are turned off and the app never creates accounts (`shouldCreateUser: false`).
- **Signing out affects only that device**, not the others.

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

## Data model

Defined in `supabase/migrations/`. Every table has `user_id uuid default auth.uid()` and an RLS policy of `user_id = auth.uid()`. References between tables include `user_id`, so rows can only point at the same user's rows.

- `profiles`: time zone (set from the device, used for reminder times) and which weekdays are workdays. Created automatically on sign-up.
- `targets`: daily kcal and protein targets, each with an `effective_from` date, so past days are judged against the target that applied then.
- `meals`: name, kcal, protein_g, notes. Archived rather than deleted, so past logs keep their meal.
- `plan_slots`: either a day type (workday/weekend) or a specific weekday, plus time of day and meal. Weekday-specific slots replace that day's day-type slots.
- `meal_logs`: the local date it counts toward, eaten_at, slot, planned meal, swapped_meal_id, portion (1.0 / 0.5). kcal and protein are snapshotted by a trigger, so editing a meal doesn't change past days. One log per slot per day.
- `weigh_ins`: one per day: date, kg, source (manual / health_connect).
- `devices`: name, platform, FCM token or Web Push subscription, notification window (days plus from/until time).
- `streak_freezes`: earned_on, used_on.
- `daily_totals` (view): kcal and protein per day against that day's target, and whether the day counts toward the streak (≥90% of the calorie target).
- Still to add: reminder bookkeeping (sent / nudged) with the reminders work, and the streak calculation with the Today screen.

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
