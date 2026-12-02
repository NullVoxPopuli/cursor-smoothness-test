# cursor-smoothness-test

A cursor looks smooth when each screen refresh gets a new pointer position.
This app measures the refresh rate of your screen.
Then you move the mouse all over the window for 5 seconds, or drag a finger or pen on a touch screen. The app records every position that the OS gives the browser.

The result shows:

- how often the pointer reports a position, and how often the browser dispatches `pointermove`
- how many frames got no new position, so the cursor stood still on them
- how even the time between reports is, and how many reports repeat a position

Chrome and Firefox give every position that the OS reports (`getCoalescedEvents()`).
Other browsers give one position per event, so the app cannot see the real report rate there.

The app is generated with [ember.nvp](https://github.com/NullVoxPopuli/ember.nvp).

## Getting Started

### Prerequisites

- Node.js >= 24
- pnpm

### Installation

```sh
pnpm install
```

### Development

To start the local development server:

```sh
pnpm dev
```

### Production build

To build the app, then serve the build on `$PORT` (default 4200):

```sh
pnpm build
pnpm preview
```

## Features & Tooling

### Styling

#### Scoped CSS

[ember-scoped-css](https://github.com/auditboard/ember-scoped-css) scopes the CSS of each component to that component.
Put the CSS in a `<style scoped>` block in the template, or in a `.css` file next to the component.

### GitHub Actions

Continuous Integration (CI) is configured under `.github/workflows/ci.yml` for automated testing and linting.

### Prettier

Code formatting is managed with [Prettier](https://prettier.io/).

- `pnpm format` - Format code
- `pnpm lint:prettier` - Check code formatting

### TypeScript

This project uses TypeScript 7 and [ember-content-mapper](https://github.com/NullVoxPopuli/ember-content-mapper) for static type checking.

- `pnpm lint:types` - Typecheck code with TypeScript
- Imports of `.gts` and `.gjs` modules must include the extension
- Editor setup: see [ember-content-mapper's editors section](https://github.com/NullVoxPopuli/ember-content-mapper#editors)
