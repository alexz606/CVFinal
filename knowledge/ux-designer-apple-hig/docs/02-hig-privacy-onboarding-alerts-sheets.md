# Apple HIG — Privacy (permission requests), Onboarding, Alerts, Sheets, Buttons, Writing

**Sources** (read Dec 2026 via developer.apple.com HIG JSON)
- Privacy: https://developer.apple.com/design/human-interface-guidelines/privacy
- Onboarding: https://developer.apple.com/design/human-interface-guidelines/onboarding
- Alerts: https://developer.apple.com/design/human-interface-guidelines/alerts
- Sheets: https://developer.apple.com/design/human-interface-guidelines/sheets
- Buttons: https://developer.apple.com/design/human-interface-guidelines/buttons
- Writing: https://developer.apple.com/design/human-interface-guidelines/writing
- Layout: https://developer.apple.com/design/human-interface-guidelines/layout

## Privacy and permission requests (camera)
- "Request access only to data that you actually need." "Be transparent about how your app collects and uses people's
  data." "**Process data on the device where possible.**" (All processing in this app is on-device.)
- "Request permission only when your app clearly needs access to the data or resource."
- "Avoid requesting permission at launch unless the data or resource is required for your app to function." So ask
  for the camera only when the person taps *Take photo*.
- "Write copy that clearly describes how your app uses the ability, data, or resource you're requesting." The HIG
  contrasts a good purpose string ("The app records during the night to detect snoring sounds.") with vague ones
  ("Microphone access is needed for a better experience.").
- Pre-permission screen: "Ideally, the current context helps people understand why you're requesting their
  permission." "Include only one button and make it clear that it opens the system alert." "Never precede the
  system-provided alert with a custom screen or window that could confuse or mislead people."

## Onboarding
- "Ideally, people can understand your app or game simply by experiencing it, but if onboarding is necessary, design a
  flow that's fast, fun, and optional." "Teach through interactivity." "Postpone nonessential setup flows".
- "If your app … needs access to private data or resources before it can function, consider integrating the permission
  request into your onboarding flow." Not needed here, because upload works without permissions.

## Alerts
- "Use alerts sparingly." "Avoid using an alert merely to provide information." "Avoid displaying alerts for common,
  undoable actions, even when they're destructive." Delete with Undo, no alert. "Avoid showing an alert when your app starts."
- "In all alert copy, be direct, and use a neutral, approachable tone." "Write a title that clearly and succinctly
  describes the situation." Up to three buttons.

## Sheets
- "A sheet helps people perform a scoped task that's closely related to their current context." Examples here: Settings,
  camera capture, crop confirmation.
- Buttons: Cancel/Close dismisses without saving; Done dismisses after completing; Back for multi-step flows.
  "Avoid showing all three buttons — Cancel, Done, and Back — together." "Display only one sheet at a time".
- "For complex or prolonged user flows, consider alternatives to sheets."
- Web implementation: `<dialog>` with `showModal()` (focus, inert background and Esc were verified in accessibility-expert example 02).

## Buttons
- "In general, use a button that has a prominent visual style for the most likely action in a view." That is *Add photo*.
- "Use style — not size — to visually distinguish the preferred choice". "Always include a press state for a custom button."
- "Ensure that each button clearly communicates its purpose."
- Hit region "at least 44x44 pt".

## Writing
- "Determine your app's voice." "Match your tone to the context." "Be clear." "Write for everyone." "Be action oriented."
- "Build language patterns" and "Adopt capitalization rules … then apply them consistently." This app uses sentence case.

## Layout
- "Order content by relative importance." "Group related items". "Use progressive disclosure". "Differentiate controls from content."
