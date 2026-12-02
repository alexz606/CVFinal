# Worked example 02 — camera permission: when, how, and what if denied

Grounded in HIG Privacy (`../docs/02-…`) and the browser behavior verified in
`knowledge/frontend-engineer/examples/02-camera-capture` (`getUserMedia` errors: NotAllowedError, NotFoundError,
NotReadableError; HTTPS required).

## When to ask
- **Never at launch.** The app works without the camera ("Avoid requesting permission at launch unless the data or
  resource is required for your app to function").
- Ask only after the person taps **Take photo** ("Request permission only when your app clearly needs access").

## How to ask (first time only)
A small sheet in context, with **one** button that leads straight to the browser prompt (HIG: "Include only one button
and make it clear that it opens the system alert"):

> **Use your camera to capture colors**
> Your photo stays on this device. It's never uploaded.
> [ Continue ]        (sheet close button: "Not now")

Don't show this sheet again once the browser has remembered a decision. If the Permissions API says `granted`, open the
camera directly.

## Outcomes
| Result | What the person sees | Recovery |
|---|---|---|
| granted | live preview sheet with a large shutter button (≥ 44 pt) and "Cancel" | — |
| `NotAllowedError` | "Camera access is turned off for this site." + how to re-enable it in the browser's site settings (one line) | primary: **Choose a photo instead** |
| `NotFoundError` | "No camera found." | **Choose a photo instead** |
| `NotReadableError` | "Your camera is being used by another app." | **Try again** / Choose a photo |
| insecure context / no API | hide *Take photo* entirely | — |

## Rules
- The camera light must go off as soon as the photo is taken or the sheet closes (stop all tracks, verified in the
  frontend example).
- Never show the pre-permission sheet in a way that mimics the browser's own prompt (HIG: never "confuse or mislead").
