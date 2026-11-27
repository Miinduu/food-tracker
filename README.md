# Food Tracker

A personal meal-reminder and weight-gain tracker for Android and the web (installable on Windows PCs). See [PLAN.md](PLAN.md) for the plan and decisions.

Built with Expo (React Native + TypeScript) and Expo Router, with Supabase as the backend. Screens live in `src/app/`; the database schema is in `supabase/migrations/`.

## Commands

```sh
npm install          # install dependencies
npm run web          # run in the browser
npm run android      # build and install the Android development build, then start the dev server
npm start            # start the dev server for an already-installed development build
npm run lint         # lint
npm run typecheck    # TypeScript check
npm run db:types     # regenerate src/lib/database.types.ts from the linked Supabase project
npm run db:push      # apply migrations by hand (normally GitHub does this, see below)
```

Add packages with `npx expo install <package>` so the versions match the Expo SDK.

`npm run android` needs Android Studio (SDK, `adb`, emulator) and `ANDROID_HOME` set. See "Dev environment setup" in PLAN.md.

## Database changes

The Supabase project is connected to this GitHub repo. **Every push to `main` applies new files in `supabase/migrations/` to the live database**, so test a migration before pushing it.

To change the schema, add a new migration (`npx supabase migration new <name>`) rather than editing one that has already been pushed.

## Supabase setup (once)

1. **Create the project** at [supabase.com](https://supabase.com):
   - Save the database password in your password manager.
   - Under **Data access**, tick all three boxes:
     - **Enable Data API**: the app talks to the database through it.
     - **Grant API access to new tables automatically**: required, because the migrations don't grant table access themselves.
     - **Enable RLS on new tables automatically**: a safety net. The migrations already turn on row level security for every table.
   - **GitHub:** connect this repo.
   - Keep the default **Postgres** type.
2. **Set up the GitHub integration** under **Project Settings > Integrations > GitHub Integration**:
   - **Working directory:** `.` (the repo root, which contains the `supabase/` folder).
   - **Deploy to production:** on, with **Production branch name** `main`. It's off by default, and without it pushes deploy nothing.
   - **Automatic branching:** leave it off. It's Pro-plan only, and preview branches are billed by the hour.
   - Click **Save changes**.
3. **Push to `main`.** Supabase applies the migration, and the tables (`meals`, `meal_logs` and the others) then appear in the **Table Editor**. Deploy logs are on the **Branches** page, under the `main` branch. Your auth settings in the dashboard are not changed by pushes.
4. **Set up sign-in** in the dashboard, under **Authentication**:
   - **Sign In / Providers:** turn off **Allow new users to sign up**. Accounts are added by hand, and the app never creates them.
   - **Users:** **Add user > Create new user** with your email, and tick **Auto Confirm User**. You don't need to set a password.
   - **URL Configuration:**
     - **Site URL:** `http://localhost:8081` for now, so the link in the email opens the web app during development. Once the web app is deployed, change it to that address.
     - **Redirect URLs:** add `foodtracker://**`, so the link in the email can open the Android app.
5. **Connect the app:** copy `.env.example` to `.env.local` and fill in the project URL and the **publishable** key from **Project Settings > API Keys**. Never put the secret key in the app.
6. **Sign in:** restart the dev server (`npm run web`), enter your email, then open the link from the email **on the device you're signing in**. On a computer it opens the web app in your default browser; on the phone it opens the app. Each device signs in once and then stays signed in.

The built-in email sender only allows a few emails per hour, which is enough for one person. A link expires after an hour and works once. The email templates can't be edited without custom SMTP, so the email has a link but no code to type in.

### Linking the CLI (for `db:types` and `db:push`)

`npm run db:types` reads the schema from the linked project. Link this checkout once:

```sh
npx supabase login
npx supabase link --project-ref <project-ref>
```

The project ref is the `xxxx` in `https://xxxx.supabase.co`. When `link` asks for the database password, you can leave it empty; it's only needed for `db:push`.
