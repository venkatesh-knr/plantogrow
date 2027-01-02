# PlanToGrow

**Plan. Do. Grow.** A private personal planner and habit builder for to-dos, shopping, reading, study, work, plans, travel, keeping in touch, watch lists and habits — built for people who note down a lot and want to actually finish it.

- **Android app** (APK built by GitHub Actions): reminders ring on the phone even when the app is closed.
- **Web app** (GitHub Pages): the same app in any browser, e.g. on your laptop. Reminders only while it is open.

## How it helps you follow through

| Why things get missed | What the app does |
| --- | --- |
| No plan | 2-minute **Plan my day**: pick at most 3 (configurable), each with a tiny first step and a time of day |
| Forgot | **Today** brings together focus items, things due, the habit routine for right now, people to call and what's coming up. Reminders for the morning plan, evening review, items and habits |
| Lost focus | **Focus** button: 25-minute timer on one item. **Steps** break big items down; the next step shows on Today |
| Repeating misses | **Evening review** records why (too big, no time, forgot, lost focus, not needed), gives a tip, and lets you move, park or drop each item. **Needs a decision** clears out stale items. **Insights** shows the pattern |
| Motivation | Points, levels, streaks, weekly follow-through %, **weekly review**, a small celebration on every finish |

## Features

- 21 lists in 9 groups (To do, Work, Buy, Study, Read, Plan, Travel, Talk to, Watch) plus an Inbox
- Quick capture from the + button: only the title is required
- "When?" on every item: Today, Tomorrow, This week, This month, Long term, Not decided
- Lists **By list** or **By time**, with search
- Item **steps** (sub-tasks) and list-specific details: book pages, shopping budget and decision, travel dates, study topic, watch platform, and more
- **Takes more than a day**: a progress bar for long tasks, by percent, steps or a count (pages, albums). "Done for today" counts as a win and the task is back in tomorrow's Top 3. **In progress** (in Lists) shows all of them, quiet ones first
- **What is new**: shown once after an update, and any time from Settings. To announce a change, add it in `src/components/WhatIsNew.tsx` and raise `NEWS` in `src/config.ts`
- "Buy later" moves through Research → Review → Ready to buy → Bought
- Habits grouped into Morning / Day / Evening / Night routines (hours adjustable), with streaks, habit stacking and reminders
- Keep in touch weekly / monthly / quarterly / yearly
- **Needs a decision**: one stale item at a time — do it this week, break it down, keep for later, or let it go
- **Review**: Today (evening review) · This week (stats, wins, reflection, next week's 3 goals) · Insights
- Settings: reminder times, Top-N limit, routine hours, JSON backup & restore, CSV export, erase

## Privacy and security

- No account, no server, no analytics. Everything is stored on the device (IndexedDB inside the app).
- Uninstalling the app or clearing browser data deletes it: use **Settings → Backup and data → Download backup** regularly (on Android it opens the share sheet, so you can save it to Drive or Files).
- Android reminders are scheduled on the phone itself; nothing is sent anywhere. Open the app at least once every two weeks to keep them scheduled.
- Planned later: sync between devices.

## Journal, notes and Tonight

- One journal entry per day (`journal` table), notes (`notes` table), both in the same on-device database.
- **Tonight** (5 pm to 4 am) is one page: mood and a few lines go straight into the day's journal entry; open items and prompts are saved with "Good night". Prompts and closing phrases live in `src/lib/night.ts`.
- The journal lock (`src/lib/lock.ts`) stores a salted hash of the PIN, never the PIN, and leaves it out of backups. With "Lock notes too" it also covers the notes, and both are then encrypted in backups. It keeps people out of the journal screens; it does not encrypt the data on the phone.
- Ways back in after a forgotten PIN: the phone's screen lock (Android), a question the person writes, or a recovery code. Only hashes are kept.
- The page is kept above the on-screen keyboard by `MainActivity.java` (Android 15+) and `src/lib/keyboard.ts`.
- With the lock on, the journal goes into backups encrypted (AES-256-GCM) with a password you choose. Nobody can recover that password.

## Security

What the app itself does:

- **No outside connections.** A strict Content-Security-Policy allows only the app's own bundled files; fonts and images are inside the app. There are no ads, analytics, trackers or third-party SDKs, and no server.
- **Few permissions.** Notifications, exact alarms (to ring on time), start-up after reboot (to re-arm reminders), and the internet permission Android's WebView needs to show the app's own files. No contacts, location, camera, microphone, SMS, files or accessibility access, so it cannot read or touch other apps.
- **No cloud backup of app data** (`allowBackup=false`): your lists don't leave the phone unless you export a backup yourself.
- Release builds are signed with your own key; debugging is off in release builds; no clear-text (http) traffic.

What you should do:

1. **Install only the APK from your own GitHub Actions run or Release.** Never from a forwarded or downloaded copy.
2. **Turn "Install unknown apps" off again** for the browser or Files app after installing or updating.
3. **Protect your GitHub account with two-factor authentication.** Whoever controls the repository can build an update signed with your key.
4. **Keep `android-signing/` private** (never commit, email or share it) and keep a safe copy.
5. **Treat backup files as private:** they are plain JSON with your lists. Store them in a private folder or drive.
6. Keep Android updated and use a screen lock. Google Play Protect may say the app is "unrecognized": that's normal for apps not from the Play Store; you can scan it with Play Protect if you like.

## Run locally

Requires Node.js 22.

```bash
npm install
npm run dev        # http://localhost:5173
npm test           # unit tests
npm run build      # production web build in dist/
npm run android    # build + copy into the Android project (open android/ in Android Studio to run on a phone)
```

## One-time GitHub setup

1. Create a new repository on GitHub, e.g. `plantogrow` (empty, no README).
2. **Android signing key** (so every new APK installs over the previous one and keeps your data):
   open `android-signing/HOW-TO.txt` in this folder and add the two secrets it lists under
   **Settings → Secrets and variables → Actions → New repository secret**.
   The `android-signing` folder is ignored by git; keep a copy somewhere safe.
3. Push the code:
   ```bash
   git init
   git add .
   git commit -m "PlanToGrow release 2"
   git branch -M main
   git remote add origin https://github.com/<your-user>/plantogrow.git
   git push -u origin main
   ```
4. **Settings → Pages → Build and deployment → Source: GitHub Actions**.
5. Watch **Actions**. The workflow runs lint, type check and tests, publishes the web app, and builds the APK.

## Install the Android app

1. Open the finished workflow run in **Actions** and download **PlanToGrow-apk** (a zip with `PlanToGrow.apk`).
   Tip: push a tag (`git tag v2.0.0 && git push --tags`) and the APK is also attached to a **Release**, which is easier to open on the phone.
2. On the phone, open the APK and allow **Install unknown apps** for your browser or Files app when asked.
3. Open PlanToGrow, allow notifications, and in **Settings** allow **Alarms & reminders** if the app asks, so reminders ring on time.
4. Updates: install the newer APK the same way; your data stays.

## Web app

After the workflow, the web version is at `https://<your-user>.github.io/plantogrow/`.
Note: GitHub Pages sites are public even for private repositories on free plans. The page holds no data — your lists live only on your device — but anyone with the link can open an empty copy.

## Project structure

```
src/
  config.ts          lists, areas, routines, list-specific fields, defaults
  types.ts           data model
  store.ts           app state + all actions (saves to IndexedDB)
  lib/db.ts          IndexedDB (Dexie) schema
  lib/logic.ts       dates, buckets, streaks, suggestions (unit tested)
  lib/native.ts      Android: reminder scheduling, back button, file sharing (unit tested)
  lib/reminders.ts   web: in-app reminders while open
  components/        item row, capture sheet, editor, focus timer
  views/             Today, Plan my day, Lists, List, Habits, Needs a decision, Review, Settings, Onboarding
android/             Capacitor Android project (icons, splash, permissions, signing)
.github/workflows/   build, test, web deploy, APK
```

To add a new list, add an entry to `LISTS` in `src/config.ts`. To change the data shape, bump the Dexie version in `src/lib/db.ts` with an upgrade step so existing data is kept.
