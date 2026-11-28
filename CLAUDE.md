# Dev Atlas (BetterDev)

Sitio en español donde desarrolladores aprenden conceptos de programación con diagramas animados, ligeros y sutiles, filtrables por seniority (trainee, junior, semisenior, senior, master) y por área.

La referencia de estilo y animación es https://designed-to-scale.vercel.app/ (diagramas isométricos con paquetes que viajan entre componentes).

## Fuente de verdad
- `design/*.dc.html`: los diseños aprobados. Son HTML con una sintaxis propia de la herramienta de diseño (`<x-dc>`, `{{huecos}}`, `<sc-for>`, `<sc-if>`). NO se copian tal cual: se leen para sacar layout, textos, colores, espaciado y comportamiento, y se reimplementan como componentes reales.
- `design/canvas.json`: posición de cada pantalla (solo orientativo).
- `seed/*.json`: 63 conceptos, 32 términos de glosario y 9 áreas de ejemplo.
- `docs/SPEC.md`: producto, páginas, modelo de datos y criterios de aceptación.
- `docs/ANIMATION-ENGINE.md`: cómo funcionan las animaciones (lo más delicado).

## Stack
- Astro + TypeScript estricto, con islas de React solo donde hay interacción (diagrama, quiz, test, buscador, filtros).
- Contenido en MDX con frontmatter validado con Zod (content collections), un archivo por concepto.
- CSS con variables (tokens en `docs/SPEC.md`), sin framework de UI. Tema claro y oscuro con `[data-theme]`.
- Buscador con Pagefind o Fuse.js. Progreso del usuario en `localStorage` (sin backend en v1).
- Despliegue estático en Vercel o Cloudflare Pages.

## Reglas
1. Idioma de la interfaz y del contenido: español. Código, nombres de archivos y de variables: inglés.
2. Los colores salen de variables CSS, nunca hex sueltos. El modo oscuro debe verse bien, incluidos los diagramas.
3. Accesibilidad: objetivos táctiles de 44px, foco visible, `aria-*` en pestañas, grupos de opciones y resultados en vivo, y respetar `prefers-reduced-motion` (diagramas en estado estático con botón de reproducir).
4. Las animaciones deben ser ligeras: un solo `requestAnimationFrame` por diagrama, pausar cuando no está visible (IntersectionObserver) y cuando la pestaña está en segundo plano.
5. Cada concepto es contenido, no código: añadir un concepto nuevo = añadir un MDX + su configuración de diagrama, sin tocar componentes.
6. Sin dependencias pesadas de animación (nada de GSAP ni three.js). SVG + rAF propio.
7. Antes de dar algo por terminado: `npm run build`, `npm run typecheck` y probar la pantalla en móvil (390px) y escritorio (1440px).

## Orden de trabajo
1. Andamiaje, tokens, tema claro/oscuro, layout (header, footer, navegación).
2. Colección de contenido + cargar `seed/` + Inicio (filtros por área y nivel, búsqueda, tarjetas).
3. Motor de diagramas + el concepto "Balanceo de carga" completo (diagrama, guía paso a paso, código en 5 lenguajes, quiz).
4. Rutas por nivel con progreso, Glosario, Test de nivel, Buscador ⌘K.
5. Pulido: SEO, Open Graph, sitemap, rendimiento, accesibilidad.
Trabaja por pasos, cuéntame qué hiciste y espera mi visto bueno antes de pasar al siguiente.
