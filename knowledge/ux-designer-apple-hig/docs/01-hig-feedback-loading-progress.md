# Apple HIG — Feedback, Loading, Progress indicators, Launching

**Sources** (read Dec 2026 via developer.apple.com HIG JSON)
- Feedback: https://developer.apple.com/design/human-interface-guidelines/feedback
- Loading: https://developer.apple.com/design/human-interface-guidelines/loading
- Progress indicators: https://developer.apple.com/design/human-interface-guidelines/progress-indicators
- Launching: https://developer.apple.com/design/human-interface-guidelines/launching

## Feedback
- "Feedback helps people know what's happening, discover what they can do next, understand the results of actions,
  and avoid mistakes."
- "The most effective feedback tends to match the significance of the information to the way it's delivered."
- "Make sure all feedback is accessible." "Consider integrating status feedback into your interface."
- "Use alerts to deliver critical — and ideally actionable — information."
- "Warn people when they initiate a task that can cause data loss that's unexpected and irreversible."
- "When it makes sense, confirm that a significant action or task has completed."
- "Show people when a command can't be carried out and help them understand why."

## Loading
- "The best content-loading experience finishes before people become aware of it."
- "**Show something as soon as possible.**" "Let people do other things in your app or game while they wait for
  content to load." For this app: show the photo preview immediately, and let people pick a photo while the engine loads.
- "Clearly communicate that content is loading and how long it might take to complete."
- "Improve installation and launch time by downloading large assets in the background." Here, the 10.96 MB opencv.js
  loads in the worker.

## Progress indicators
- Two types: determinate ("a task with a well-defined duration") and indeterminate ("unquantifiable tasks").
- "When possible, use a determinate progress indicator." "Keep progress indicators moving so people know something
  is continuing to happen." "When possible, switch a progress bar from indeterminate to determinate."
- "If it's helpful, display a description that provides additional context for the task." For example, the stage text
  "Reading colors…".

## Launching
- "Launch instantly." "Restore the previous state when your app restarts so people can continue where they left off."
  For example, reopen the library at the last palette.
- "Design a launch screen that's nearly identical to the first screen". "Don't advertise."
