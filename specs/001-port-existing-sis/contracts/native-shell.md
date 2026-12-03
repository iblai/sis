# Contract: Native Shell

The Tauri 2 shell around the live SIS, as the native journeys (NAT-01 to NAT-17) need it. The shell
holds no app logic (constitution Platform & Stack Constraints).

## Identity

- App name "SIS"; identifier `ai.ibl.sis`; window title "SIS", 1200 × 800, centred, resizable down
  to phone width.
- URL scheme `iblai-sis://`, registered on iOS and Android; the sign-in app's `iblai-mentor://`
  return is handled inside the web view.

## What it loads

- `build.devUrl` and `build.frontendDist` are both the deployed SIS host; there is no
  `beforeDevCommand`. Working on the web app inside the shell overrides the dev URL for that run
  (quickstart).
- No network at launch: a bundled page says the SIS can't be reached and offers Retry (D-77).

## Navigation

| Target                                                                | Desktop                              | iOS, Android                                      |
| --------------------------------------------------------------------- | ------------------------------------ | ------------------------------------------------- |
| the SIS host (localhost only when a dev run points there), `*.iblai.app`, `*.iblai.org`, `*.stripe.com` | in the window                        | in the web view                                   |
| any other site                                                        | the system browser (D-76)            | the system browser                                |
| a URL without a host (`about:`, `data:`, `blob:`)                     | never in the window                  | never in the web view                             |
| a new-window request (`target=_blank`, `window.open`)                 | the system browser (D-74)            | the system browser (D-74)                         |
| a download                                                            | saved to the user's downloads (D-75) | handed to the system's save or share sheet (D-75) |

Pages on `*.iblai.app` may ask the shell to open a link in the system browser or a window; the sign-in app's Google and Apple buttons use it on phones (NAT-08). No other site reaches the shell in a release build, except this one exchange: on close or quit the shell asks the SIS's own page whether it holds unsaved changes before it lets the window go, and with some the page asks "Leave without saving?" (NAT-15, D-85). The SIS's host (`sis.iblai.me` in `src-tauri/tauri.conf.json`) is outside `*.iblai.app`, so the shell grants that host this exchange alone.

## Sign-in

- The sign-in app opens in the window with the shell's scheme. Every return the shell accepts —
  `sso-login-complete`, `sso-login`, `mobile-sso-login`, on either scheme — lands on the SIS's
  `/sso-login-complete` with its payload (D-78).
- Google and Apple: the system sign-in sheet on macOS and iOS; a "Sign In" window on Windows and
  Linux; the default browser on Android, handing back through `iblai-sis://`.
- Checkout and "Create Your Own Platform" open in the system browser on every app (D-78).

## Builds

- macOS: universal, signed and notarized, on an `app-v*` release; Windows: x64 and Arm64 installers
  and an MSIX package (its wide-tile logo present); Linux: AppImage; iOS and Android from the shell
  scripts. Release builds carry no inspector (D-79).

## Checks

`pnpm shell:smoke` (Linux, macOS, Windows) asserts: its own test pages load; a foreign site is
refused or handed to the system browser; both sign-in returns reach the sign-in landing; nothing
host-less loads. The `shell:touch` scripts run the live app per platform and print the steps a
person checks (contract: journey tests, Native journeys).
