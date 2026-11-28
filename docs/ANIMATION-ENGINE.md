# Motor de animación

El usuario aprobó que el diagrama de "Balanceo de carga" se comporta igual que la referencia. La implementación de los diseños está en `design/Concept.dc.html` (métodos `ensure`, `mk`, `failP`, `pickServer`, `stepPk`, `metrics`, `tick`). Pórtala a un módulo TypeScript puro, sin React dentro del bucle, y deja que React solo pinte.

## Modelo
- Escenario SVG (viewBox fijo) con entidades isométricas (losas con degradado), cuadrícula isométrica con máscara radial, y enlaces como rutas con flecha.
- Entidades del ejemplo: usuarios, balanceador, servidores A, B y C. Posiciones (x, y): usuarios [100, 270], balanceador [290, 175], A [500, 175], B [500, 70], C [500, 280].
- Paquetes: viajan por el enlace a 155 unidades/s y se detienen 0,16 s en cada cambio de segmento. Al llegar, rebotan como respuesta verde. Cada enlace tiene probabilidad de fallo; un fallo termina el paquete en rojo. Se emiten en ráfagas (ok / fallo).
- Una entidad sobrecargada emite un pulso de brillo.
- HUD: chips con barras de nivel que parpadean al cambiar (peticiones, éxito, latencia, carga por servidor).
- Herramientas: Repetir y Pausar. Control de pasos (5 pasos: un servidor, balanceador, más servidores, algoritmo, un fallo) que reconfigura enlaces y entidades.
- Algoritmos: round robin, menos conexiones, hash de IP. Cambiarlos cambia `pickServer()`.

## Reglas de implementación
- Una clase `DiagramEngine` por diagrama con `start()`, `stop()`, `setStep(i)`, `setAlgorithm(id)`, `replay()`, `pause()` y un `subscribe(cb)` que entrega el estado a pintar (paquetes, ráfagas, entidades, chips).
- Un único `requestAnimationFrame`, con paso de tiempo `dt` acotado. Pausa automática fuera de pantalla y en pestaña oculta.
- Los efectos (brillo, destello de chips) se calculan por edad desde el estado, no con keyframes CSS.
- Con `prefers-reduced-motion`: sin bucle; muestra un fotograma estático y un botón "Reproducir".
- Diagramas futuros (caché, colas, sharding, circuit breaker…) deben reutilizar el motor: se describen con datos (entidades, enlaces, pasos, políticas), no con código nuevo cada vez.
