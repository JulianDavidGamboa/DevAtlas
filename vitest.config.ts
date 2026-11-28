/// <reference types="vitest/config" />
import { getViteConfig } from 'astro/config';

// Astro's Vite config lets tests import `.astro` files and render them.
export default getViteConfig({
  test: {
    include: ['src/**/*.test.{ts,tsx}'],
    environment: 'node',
    // The first render of an .astro file compiles it, which takes longer than
    // the default 5 seconds when every test file runs at once.
    testTimeout: 20_000,
    hookTimeout: 30_000,
    // A forgotten `.only` must fail the run instead of skipping tests.
    allowOnly: false,
    // Stylesheets are stubbed by default, and some tests read their source.
    css: true,
  },
});
