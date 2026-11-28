# Especificación

## Páginas (ver `design/`)
| Ruta | Diseño | Qué hace |
|---|---|---|
| `/` | Main.dc.html (MainDark) | Hero con diagrama animado. Barra lateral de áreas, pastillas de nivel con contadores, búsqueda dentro de la página, rejilla de tarjetas, estado vacío con "Quitar filtros". Por defecto: área Arquitectura, nivel Todos. |
| `/conceptos/[slug]` | Concept.dc.html (ConceptDark) | Diagrama animado grande con HUD de métricas, Repetir/Pausar, control de pasos, selector de algoritmo, guía paso a paso (OBSERVA / CAMBIA), config de ejemplo, "Qué se espera de un senior", ruta de aprendizaje, código real en Java/Node/Python/Go/PHP con copiar, quiz de 4 preguntas. |
| `/rutas` | Routes.dc.html | Una ruta por nivel: etapas con conceptos, casillas para marcar avance, barra de progreso, resultados al terminar, "Seguir con el siguiente nivel". Enlace al test. |
| `/glosario` | Glossary.dc.html | 32 términos de ejemplo, buscador, filtros por área con contadores, índice A–Z, nivel por término, enlace "Ver concepto". |
| `/test` | Test.dc.html | 10 preguntas (2 por nivel, subiendo dificultad). Resultado: ruta recomendada y puntaje por nivel. |
| `/buscar` y ⌘K / Ctrl K | Search.dc.html | Paleta con filtros Todo/Conceptos/Glosario/Rutas, flechas y Enter. En el sitio real se abre como modal sobre cualquier página. |

Navegación principal: Conceptos, Rutas por nivel, Glosario, botón Buscar ⌘K y botón de tema. Páginas distintas, con la página activa marcada.

## Modelo de datos
Áreas (`seed/areas.json`): prog, web, db, arq, devops, dist, sec, qa, net.
Niveles: trainee, junior, semisenior, senior, master (colores: verde #2a6f46, azul #1f5fa8, ámbar #a0560f, magenta #8a2f6a, tinta #1d1b18).

Frontmatter de un concepto (MDX):
```yaml
title: Balanceo de carga
slug: balanceo-de-carga
area: arq
level: senior
summary: Reparte las peticiones entre varios servidores.
diagram: load-balancer      # id de un diagrama registrado
algorithms: [round-robin, least-connections, ip-hash]
steps: [...]                # guía paso a paso: title, text, watch, delta
senior: [...]               # "qué se espera de un senior"
path: [slug, slug]          # ruta de aprendizaje
quiz: [{q, options, answer, explain}]
code: { java: ..., node: ..., python: ..., go: ..., php: ... }   # archivo + nota + código
```
`seed/concepts.json` solo trae título, resumen, área, nivel y tipo de miniatura (`flow`, `loop`, `bars`). Falta escribir el contenido completo de casi todos: úsalo como índice, no como contenido final.
`seed/glossary.json`: término, área, nivel, definición y concepto relacionado.

## Tokens
Fondo crema #f4ebe0, superficies #fbf6ee / #faf3e9, bordes #ddd3c5, tinta #1d1b18, texto secundario #5c554a, acento #8a2f6a. Tipografías: Fraunces (títulos), Inter (texto), JetBrains Mono (etiquetas y datos). Sombras duras tipo "1.5px 2px 0 tinta" en elementos activos. El tema oscuro se generó invirtiendo la luminosidad de cada color; hay que revisarlo a mano, sobre todo diagramas.

## Fuera de alcance en v1
Cuentas de usuario, base de datos, comentarios, pagos, panel de administración. El progreso (rutas, quiz, test) vive en `localStorage`.

## Criterios de aceptación
- Las 6 pantallas coinciden con los diseños en 1440px y se adaptan a 390px.
- Filtrar por área y nivel actualiza contadores y tarjetas sin recargar; el estado se refleja en la URL (`?area=arq&nivel=senior`).
- El concepto "Balanceo de carga" funciona completo, incluidos los 3 algoritmos y los 5 lenguajes de código.
- Lighthouse ≥ 95 en rendimiento, accesibilidad y SEO en la página de concepto.
- Todo funciona con teclado, y sin animación si el usuario prefiere movimiento reducido.
