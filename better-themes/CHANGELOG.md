# better-themes

## 1.2.0

### Minor Changes

- [#132](https://github.com/SaviruFr/better-themes/pull/132) [`f531123`](https://github.com/SaviruFr/better-themes/commit/f531123e271dd10361474cabcf5cb9dc5dc87c56) Thanks [@SaviruFr](https://github.com/SaviruFr)! - Add `"use client"` to the root entry so `better-themes` works in React Server Components, and deprecate `better-themes/rsc`

## 1.1.2

### Patch Changes

- [#128](https://github.com/SaviruFr/better-themes/pull/128) [`000dedc`](https://github.com/SaviruFr/better-themes/commit/000dedc20ef4a503894cda0b3e44382c7df21f1d) Thanks [@SaviruFr](https://github.com/SaviruFr)! - Escape the inline theme script so props like `forcedTheme` can't inject code, and ignore stored values that aren't in `themes` or `value` (falls back to `defaultTheme`). Also: add `nonce` to the `disableTransitionOnChange` style, don't crash without `matchMedia`, keep `systemTheme` and `setTheme` up to date, and stop writing storage back on cross-tab sync.

## 1.1.1

### Patch Changes

- [#108](https://github.com/SaviruFr/better-themes/pull/108) [`f7040f3`](https://github.com/SaviruFr/better-themes/commit/f7040f3fc6eaed7637fd8ea1b114f1ba2bed69f5) Thanks [@SaviruFr](https://github.com/SaviruFr)! - Render the theme script only during SSR to avoid React's client-side script warning during StrictMode remounts. Thanks @himself65 for the report and suggested fix.

## 1.1.0

### Minor Changes

- [`1634183`](https://github.com/SaviruFr/better-themes/commit/16341837570899ba4062ca78807aee37686bb888) Thanks [@SaviruFr](https://github.com/SaviruFr)! - Add sessionStorage support. The new `storage` prop allows choosing between `localStorage` (default) and `sessionStorage`.
