---
"better-themes": patch
---

Escape the inline theme script so props like `forcedTheme` can't inject code, and ignore stored values that aren't in `themes` or `value` (falls back to `defaultTheme`). Also: add `nonce` to the `disableTransitionOnChange` style, don't crash without `matchMedia`, keep `systemTheme` and `setTheme` up to date, and stop writing storage back on cross-tab sync.
