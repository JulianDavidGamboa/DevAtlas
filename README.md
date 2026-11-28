# Dev Atlas

A static site in Spanish where developers learn programming concepts through light
animated diagrams, filtered by seniority level and area.

The product is specified in [`docs/SPEC.md`](docs/SPEC.md), the animations in
[`docs/ANIMATION-ENGINE.md`](docs/ANIMATION-ENGINE.md), and the approved designs
live in `design/`.

## Setup

Requires Node.js 22.23.4 or newer (`.nvmrc` pins the version used for the project).

```sh
npm install
npm run dev        # http://localhost:4321
```

## Scripts

| Command             | What it does                                                    |
| ------------------- | --------------------------------------------------------------- |
| `npm run dev`       | Development server with live reload                             |
| `npm run build`     | Static site in `dist/`; fails on inconsistent content           |
| `npm run preview`   | Serves the built `dist/`                                        |
| `npm run typecheck` | `astro check` in strict mode                                    |
| `npm run test`      | Vitest: logic, content, rendered pages and components           |
| `npm run assets`    | Regenerates the icons, the social card and the web app manifest |

## Configuration

There is a single setting.

| Variable   | Meaning                                                                   |
| ---------- | ------------------------------------------------------------------------- |
| `SITE_URL` | Public address of the site: the origin only, such as `https://your.domain` |

It is read from the environment, or from a `.env` file in the project root (not
committed):

```sh
# .env
SITE_URL=https://your.domain
```

Canonical links, Open Graph tags, structured data, `sitemap.xml` and `robots.txt`
are all built from it.

- A value with a path, query or credentials fails the build. The site must live at
  the root of its domain, because every link starts with `/`.
- Without a value, a local build uses the reserved placeholder
  `https://site-url-not-configured.example` and prints a warning. Do not deploy
  that output.
- Without a value and with `CI` set (as hosting services and CI runners do), the
  build fails.

## Project layout

| Path                     | Contents                                                  |
| ------------------------ | --------------------------------------------------------- |
| `src/content/`           | Concepts (one MDX file each), areas, glossary, routes, test |
| `src/pages/`             | Routes, plus `sitemap.xml`, `robots.txt` and the 404 page |
| `src/components/`        | Astro components and React islands                        |
| `src/lib/`               | Logic without UI, including the diagram engine            |
| `src/styles/tokens.css`  | The only place for color values                           |
| `public/`                | Generated icons and social card                           |
| `scripts/`               | Brand asset generator                                     |
| `seed/`, `design/`, `docs/` | Source material; read, never edited                    |

## Adding a concept

1. Create `src/content/concepts/<slug>.mdx`. The file name must equal the slug.
2. Write the frontmatter. These fields are required:

   ```yaml
   ---
   title: "Idempotencia"
   slug: idempotencia
   area: web            # an id from src/content/areas.json
   level: junior        # trainee | junior | semisenior | senior | master
   summary: "Repetir una petición sin repetir su efecto."
   thumbnail: flow      # flow | loop | bars
   ---
   ```

3. Run `npm run test` and `npm run build`. Both check the relations between files.

The concept then appears on the home page, in the route of its level and in the
search, without touching any component. Titles and descriptions must be unique
across pages; the tests enforce it.

Optional fields add the sections of the page. The complete example is
`src/content/concepts/balanceo-de-carga.mdx`, and the schema is
`src/lib/content-schema.ts`.

| Field                  | Section                                                       |
| ---------------------- | ------------------------------------------------------------- |
| `lead`                 | Introduction (the summary is used without it)                 |
| `diagram`, `algorithms` | Animated diagram, by the id registered for it                |
| `steps`                | Step by step guide; one per diagram step                      |
| `examples`             | "En la práctica" configuration                                |
| `senior`               | "Qué se espera de un senior"                                  |
| `path`                 | Learning path; it must include the concept itself             |
| `quiz`, `quizResult`   | Questions and score messages                                  |
| `code`, `codeIntro`    | Samples in Java, Node.js, Python, Go and PHP                  |

### Search engine indexing

A concept with none of `diagram`, `steps`, `examples`, `senior`, `quiz`, `code` or
a `path` leading to another concept is a placeholder: its page says it is under
construction, carries `noindex, follow`, and stays out of the sitemap. Adding any
of them makes it indexable on the next build. Nothing else needs to change.

### Adding an AWS Developer concept

Create `src/content/aws/<slug>.mdx`. It takes the fields above except `area`,
`level` and `senior` (AWS concepts have no seniority level), plus:

```yaml
skills: ["1.3.4"]            # from src/content/aws-exam.json; the first sets domain and task
services: ["Amazon DynamoDB"]
buildsOn: [sharding]         # optional: generic concepts it extends
examplesIntro: "..."         # optional: text shown above the configuration examples
sources:                     # https:// pages under aws.amazon.com, no credentials
  - title: "<page title>"
    url: "<official AWS URL>"
    checked: "2026-12-01"    # in quotes: an unquoted date fails the build
```

- The slug must be unique across both collections, and `simulacro` is reserved.
- `code`, when present, needs `node` and `python`; the other languages are optional.
- `path` lists AWS concepts.
- The search also finds a concept by the names in `services`.
- It is published only with a `diagram`. Until then it has no page, does not appear
  in the search and does not count as coverage.
- The complete example is `src/content/aws/reintentos-y-degradacion.mdx`; its claim
  tests are `src/content/retry-claims.test.ts`.
- `/aws` carries `noindex` and stays out of the sitemap until a concept is published.
  The build warns that the `aws` collection is empty until the first file exists.

### Adding a diagram

A diagram is a definition file in `src/lib/diagram/definitions/` registered in
`src/lib/diagram/registry.ts`. Two kinds of behavior are driven by its data:

- **Routing** (load balancer): each request goes to one of several targets and back.
- **Calls** (`calls` in the definition, retries and degradation): the entity at the end
  of the shared links calls one target. Each step sets `retry` (a strategy id, or
  `selected` for the reader's choice), and optionally `breaker` and `fallback`.
  Metrics with a `source` are computed from the calls of the last `history.seconds`
  instead of written. A step that fixes `retry` disables the selector, and
  `hidesOverload` keeps the target from glowing in a step.

`choiceLabel` and `legend` rename the selector and the packet marks. Anything else
(queues, fan-out, weighted traffic) still needs engine changes.

## Brand assets

`npm run assets` redraws `public/` from `src/styles/tokens.css`, the project fonts
and the texts in `scripts/generate-brand-assets.mjs`. It needs an installed Chrome
or Edge (set `CHROME_PATH` if it is not found) and adds no dependency. Commit the
results; the build only copies them.

## Deploying

The output is plain static files with no server code and no provider specific
configuration. It suits Vercel, Cloudflare Pages or any static host.

| Setting          | Value                       |
| ---------------- | --------------------------- |
| Build command    | `npm run build`             |
| Output directory | `dist`                      |
| Node.js version  | 22.23.4 or newer            |
| Environment      | `SITE_URL=<your address>`   |

Check after the first deploy:

- **Not found page.** The host must answer unknown addresses with `404.html` and
  status 404.
- **Trailing slash.** Pages are built as `<path>/index.html`, and canonical links
  and the sitemap use `/rutas/`. Links inside the site omit the slash. Some hosts
  serve both; others redirect `/rutas` to `/rutas/`. Both work.
- **Caching.** Files under `/_astro/` carry a content hash and can be cached for a
  year as immutable. HTML should be revalidated.
- **Compression.** Serve text files with gzip or Brotli.
- **Preview deployments.** They are built with the same `SITE_URL`, so their
  canonical links point to the public site.
- **Search engines.** Submit `https://<your domain>/sitemap.xml`, and check the
  social card with the preview tool of each network.

## Progress and privacy

There is no backend. Theme, route progress, quiz and test results and the paused
state of the card animations are kept in the browser's `localStorage`, and the
site works when storage is blocked.

## Known limits

- Search is client side over an index built with the site.
- The home, route, glossary, level test, search and concept pages need their
  scripts to be interactive. With scripting disabled they offer a readable
  fallback. When a script fails to download, only the home page recovers: if the
  code of its filters cannot be loaded (Astro tries twice), it lists the whole
  catalog.
- A download that stalls without ever failing triggers no recovery, and there is
  deliberately no timeout. Until it finishes or the browser gives up, the home
  filters stay visible but do nothing and only the default results are listed (a
  URL with filters first hides them for five seconds).
