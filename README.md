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
2. **Check the GitHub integration** under **Project Settings > Integrations > GitHub Integration**:
   - **Deploy to production** is on, and the production branch is `main`.
   - If it asks for the Supabase directory, give the repo root, which is the folder that contains `supabase/`.
   - Turn off any automatic preview branches for pull requests. They're billed by the hour, and the spending cap doesn't cover them.
3. **Push to `main`.** Supabase applies the migration, and the tables (`meals`, `meal_logs` and the others) then appear in the **Table Editor**. Your auth settings in the dashboard are not changed by pushes.
4. **Set up sign-in** in the dashboard, under **Authentication**:
   - **Sign In / Providers:** turn off **Allow new users to sign up**. Accounts are added by hand, and the app never creates them.
   - **Users:** **Add user > Create new user** with your email, and tick **Auto Confirm User**. You don't need to set a password.
   - **Email Templates > Magic Link:** add the code to the email body, e.g. `<p>Your sign-in code: {{ .Token }}</p>`. The app asks for this code.
   - **URL Configuration:** set **Site URL** to `http://localhost:8081` for now, so the link in the email also works for the web app during development.
5. **Connect the app:** copy `.env.example` to `.env.local` and fill in the project URL and the **publishable** key from **Project Settings > API Keys**. Never put the secret key in the app.
6. **Sign in:** restart the dev server (`npm run web`) and sign in with your email and the code from the email.

The built-in email sender only allows a few emails per hour, which is enough for one person. A code expires after an hour.

### Linking the CLI (for `db:types` and `db:push`)

`npm run db:types` reads the schema from the linked project. Link this checkout once:

```sh
npx supabase login
npx supabase link --project-ref <project-ref>
```

The project ref is the `xxxx` in `https://xxxx.supabase.co`. When `link` asks for the database password, you can leave it empty; it's only needed for `db:push`.
