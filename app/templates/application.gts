import "#app/styles.css";

import { ExternalLink, Shell, StickyFooter } from "nvp.ui";
import { ThemeToggle } from "nvp.ui/theme-toggle";

import { RefreshRate } from "#components/refresh-rate.gts";
import { SmoothnessTest } from "#components/smoothness-test.gts";

<template>
  <Shell>
    <StickyFooter class="layout__footer">
      <:content>
        <div class="layout">
          <header class="layout__header">
            <h1>Cursor smoothness test</h1>
            <div class="layout__header-end">
              <ThemeToggle />
            </div>
          </header>

          <main>
            <p>
              A cursor looks smooth when each screen refresh gets a new position. This page measures
              the refresh rate of your screen, and how often the OS gives the browser a new pointer
              position.
            </p>

            <RefreshRate />
            <SmoothnessTest />
          </main>
        </div>
      </:content>
      <:left>
        <span>Made by
          <a href="https://nullvoxpopuli.com">NullVoxPopuli</a></span>
      </:left>
      <:right>
        <ExternalLink href="https://github.com/NullVoxPopuli/cursor-smoothness-test">
          Source on GitHub
        </ExternalLink>
        <ExternalLink href="https://github.com/sponsors/NullVoxPopuli">
          Sponsor
        </ExternalLink>
      </:right>
    </StickyFooter>
  </Shell>
</template>
