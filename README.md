# Food Tracker

A personal meal-reminder and weight-gain tracker for Android and the web (installable on Windows PCs). See [PLAN.md](PLAN.md) for the plan and decisions.

Built with Expo (React Native + TypeScript) and Expo Router. Screens live in `src/app/`.

## Commands

```sh
npm install          # install dependencies
npm run web          # run in the browser
npm run android      # build and install the Android development build, then start the dev server
npm start            # start the dev server for an already-installed development build
npm run lint         # lint
npm run typecheck    # TypeScript check
```

Add packages with `npx expo install <package>` so the versions match the Expo SDK.

`npm run android` needs Android Studio (SDK, `adb`, emulator) and `ANDROID_HOME` set. See "Dev environment setup" in PLAN.md.
