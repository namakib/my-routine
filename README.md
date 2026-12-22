# My routine

A playful daily routine tracker for a two-month coding and interview study plan. It runs as an installable app on **iPhone, iPad and Mac**, keeps your progress **in sync across devices**, and sends **reminders even when the app is closed**.

**Open the app:** https://namakib.github.io/my-routine/

![App icon](icons/icon-192.png)

## Features

- **Now:** the current block with a countdown ring, what to do right now, and what's up next.
- **Today:** the day's timeline, a before-bed checklist, a star rating and a note on what was hard. Pick any date to see its routine.
- **Problems:** each day's problems, with a hint, step-by-step help, a story-style explanation, a TypeScript code editor that runs your code against test cases (types are removed before running, not checked), an animated walkthrough of the solution, and a link to the matching LeetCode problem.
- **Progress:** levels, stars, streaks, a streak calendar, badges, the build project, and a job application tracker.
- **Sync:** sign in with email and password, and your Mac and phone share the same progress, updated live.
- **Notifications:** six kinds, each one switchable:
  | Reminder | When |
  |---|---|
  | Each block starts | Gym, learning, problems, lunch, sleep… |
  | 5-minute heads-up | Before learning, problems, building and job applications |
  | Next problem | When it's time to move on to the next problem |
  | Before bed | 30 minutes before sleep: checklist left, and rate your day |
  | Streak saver | 9 pm, only if today's problems aren't finished |
  | Job hunt goal | Friday 5:30 pm, only if you're behind on the week's applications |
- **Works offline:** the plan and problems are cached on the device.
- Light and dark mode.

## Install

### iPhone / iPad (iOS 16.4 or later)
1. Open https://namakib.github.io/my-routine/ in **Safari**.
2. Tap **Share → Add to Home Screen**, then open **My routine** from the Home Screen.
3. Sign in (or create an account).
4. Go to **Progress → Notifications & sync → Turn on**, allow notifications, then tap **Test**.

> iPhone only allows web app notifications for apps added to the Home Screen.

### Mac
1. Open the link in **Safari** (macOS Sonoma or later) and choose **File → Add to Dock**. Chrome or Edge also work: use **Install app** in the address bar.
2. Sign in with the **same email** you use on your phone.
3. Turn on notifications under **Progress → Notifications & sync**.

## How it works

```
 iPhone app ─┐                      ┌─ docs        (your progress, one row per day + jobs)
             ├──  Supabase  ────────┼─ push_subs   (devices that get notifications)
 Mac app ────┘   (auth + database)  └─ reminders   (the next 36 hours of reminders)
                                              │
                  pg_cron, every minute ──▶ Edge Function "send-reminders" ──▶ Web Push ──▶ your devices
```

- The app is a static site (HTML, CSS and JavaScript, no build step), hosted on GitHub Pages.
- **Supabase** handles sign-in and stores your data. Row-level security means each account can only read and write its own rows.
- Each time you open the app or change something, it works out the next 36 hours of reminders and saves them to Supabase. A scheduled job runs every minute and sends the ones that are due as Web Push notifications, so they arrive even when the app is closed.
- A service worker caches the app for offline use and shows the notifications.

## Editing problems and test cases

Problems live in two Supabase tables, so you can change them in **Table Editor** without touching any code:

- **`problems`**: one row per problem, with `title`, `question`, `hint`, `steps`, `edge_cases`, `time_complexity`, `space_complexity`, `starter` (the code shown in the editor at first), `solution`, `test_fn`, `test_mode`, `test_options`, `leetcode` and `story`.
- **`test_cases`**: one row per test, with `problem_id`, `position` (the order tests run in), `input` (the arguments as a JSON list, for example `[[2,7,11,15], 9]`) and `expected` (for example `[0,1]`).

To add a test, insert a row in `test_cases` with the problem's id. Your changes show up the next time the app opens. Anyone can read these tables, but only you can change them, from the dashboard. Supabase is the only source of problems. If it can't be reached, the app uses the last copy it loaded on that device.

## Files

| Path | What it is |
|---|---|
| `index.html` | The whole app: layout, styles and logic |
| `runner.js` | Runs your code against the test cases in a sandbox |
| `data/plan.json` | The day-by-day plan: topics, problems, afternoon track and resources |
| `data/schedule.json` | Daily time blocks for weekdays, weekends and days off, plus the checklist |
| `content.js` | Loads problems, test cases and stories from Supabase, and keeps the last copy for offline use |
| `sync.js` | Supabase sign-in and live sync |
| `notify.js` | Push subscription, reminder scheduling and the settings card |
| `sw.js` | Service worker: offline cache and push notifications |
| `config.js` | Supabase URL, public key and Web Push public key |
| `manifest.webmanifest`, `icons/` | What makes it installable |
| `vendor/supabase.js` | Supabase JavaScript client (v2.49.4) |
| `vendor/sucrase.js` | Sucrase 3.35.1, turns your TypeScript into JavaScript in the browser |

## Run your own copy

1. **Create a Supabase project** at [supabase.com](https://supabase.com) (the free plan is enough).
2. **Create the progress tables:** run the setup SQL in **SQL Editor**. It creates `docs`, `push_subs` and `reminders`, turns on row-level security and live updates, and schedules the reminder job with `pg_cron` and `pg_net`.
3. **Create the problem tables:** run the content SQL (the table definitions, then the data files, in order). It creates and fills `problems` and `test_cases`.
4. **Make Web Push keys** (VAPID), for example with `npx web-push generate-vapid-keys`.
5. **Deploy the Edge Function** `send-reminders`, which sends due reminders with the `web-push` library:
   - Turn off **Enforce JWT verification** for it. It checks its own `x-cron-secret` header instead.
   - Add the secrets `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY` and `CRON_SECRET`.
6. **Set up sign-in:** in **Authentication → URL Configuration**, set **Site URL** to your app's address and add it to **Redirect URLs**.
7. **Edit `config.js`** with your project URL, your **publishable / anon** key and your **public** VAPID key.
8. **Host the folder** on any static host with HTTPS (for example GitHub Pages).

> Never put the `service_role` key, the VAPID **private** key or the cron secret in this repo. The anon key and the VAPID public key are meant to be public.

## Run it locally

```bash
python3 -m http.server 8766
```

Then open http://localhost:8766. Push notifications need HTTPS, except on `localhost`.

## Privacy

Your progress, notes and job applications live in your own Supabase project, and only your signed-in account can read them. This repo holds only the app and the study plan.
