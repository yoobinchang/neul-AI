# Neul app

The caregiver app and Parent Mode, built with Next.js, React and Supabase. It runs in the browser and can be added to a phone's home screen.

## Run it on your computer

1. Use Node.js 22 or newer.
2. Copy `.env.example` to `.env.local` and fill in the two public Supabase settings.
3. Run `npm ci`, then `npm run dev`.
4. Open http://localhost:3000 and sign in.

The app uses whichever database `.env.local` points to. If that is the live one, anything you save is real.

## Where things are

| Path | What it holds |
| --- | --- |
| `src/app/page.tsx` | Caregiver screens: Home, Calls, Alerts, Location and Profile |
| `src/components/ParentMode.tsx` | The parent's screen, opened with `/?mode=parent` |
| `src/components/auth/AuthGate.tsx` | Sign-in and account creation |
| `src/lib/caregiver.ts` | Loads the family, calls and alerts |
| `src/lib/demoLocation.ts` | Shares and reads the parent's latest location |

## Check your changes

| Command | What it checks |
| --- | --- |
| `npm run lint` | Code style and common mistakes |
| `npm run typecheck` | Types |
| `npm run test:db` | Database rules, on a temporary database |
| `npm run test:ui` | The main screens in a real browser, with fictional data |

GitHub runs all four on every push. Vercel builds a preview for each branch and publishes `master` to the live app.
