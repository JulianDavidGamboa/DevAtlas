# Plan: sección «AWS Developer» (DVA-C03)

Propuesta para revisar, con fecha 28-11-2026. No cambia código ni contenido del producto. El examen DVA-C03 se usa desde el 1-12-2026.

Orden de lectura: **1. Resumen** y las [decisiones](#decisiones). El resto es detalle.

**Cambios del 28-11-2026, pedidos al preparar la primera ficha completa:**

1. Los conceptos AWS **no tienen nivel de seniority** (ni en el esquema, ni en tarjetas, página, búsqueda u orden, y sin el bloque «Qué se espera de un senior»). Los conceptos genéricos conservan sus niveles.
2. Un concepto AWS **solo se publica con diagrama**. Reemplaza la decisión 6.

## 1. Resumen

Una sección en `/aws`, con entrada propia en la navegación, organizada por los dominios del examen, con progreso por dominio y espacio para un simulacro futuro. No es una décima área del Inicio (ya decidido).

### Totales

| Dominio | Peso | Tareas | Habilidades | Conceptos | Prioridad 1 |
|---|---|---|---|---|---|
| 1. Desarrollo con servicios de AWS | 30 % | 3 | 18 | 18 | 10 |
| 2. Seguridad | 26 % | 3 | 19 | 13 | 6 |
| 3. Pruebas y despliegue | 22 % | 3 | 19 | 13 | 3 |
| 4. Resolución de problemas y optimización | 22 % | 3 | 16 | 12 | 3 |
| **Total** | 100 % | 12 | 72 | 56 | 22 |

- **Cobertura:** 72 de 72 habilidades asignadas; 55 de 56 servicios dentro de alcance mapeados (sin cubrir: Amazon Quick).
- **Contraste con la lectura anterior:** sin diferencias. La guía oficial tiene 4 dominios (30/26/22/22 %), 12 tareas, 72 habilidades y 56 servicios.
- **Diagramas:** los 56 conceptos necesitan diagrama para publicarse. La clasificación inicial marcaba 10 como imprescindibles, 27 como mejora y 19 sin diagrama: esos 19 aún no tienen familia elegida.
- **Prioridad:** P1 22 · P2 27 · P3 7.

### Lo que condiciona el plan

1. **Hay poco que reutilizar.** Solo 1 de los 63 conceptos actuales (`balanceo-de-carga`) tiene contenido; los demás son título y resumen. «Ampliar» un concepto existente hoy significa enlazarlo, no heredar material.
2. **El motor solo sabe una cosa.** Cada petición va a **un** destino y vuelve. No copia un mensaje a varios (fan-out), no tiene colas, ramas ni secuencias.
3. **La cabecera no admite el nuevo enlace tal cual** (según cálculo): a 390 y 320 px la navegación pasa a dos filas, y entre 820 y 919 px la cabecera de escritorio no cabe en una.
4. **La guía menciona herramientas que han cambiado** (AWS Copilot, SDK de X-Ray). Ver la [sección 7](#7-plan-de-exactitud).

### Qué mueve el esfuerzo

| Factor | Dimensión |
|---|---|
| Conceptos completos | 56 nuevos. Referencia medida del único terminado: 570 líneas de MDX (22 KB), 213 líneas de definición de diagrama y 445 líneas de pruebas de sus afirmaciones |
| Código | 28 conceptos con ejemplos de SDK, 15 con plantillas, 8 con comandos, 5 sin código. Hoy el esquema exige 5 lenguajes si hay código |
| Motor | 6 familias de diagrama nuevas y adaptaciones a la actual |
| Exactitud | Cada afirmación técnica se contrasta con documentación oficial |

No hay estimación en horas ni en tokens: la dará el [piloto](#6-piloto).

### Orden recomendado

1. Resolver las [decisiones](#decisiones). **Hecho:** aprobadas el 28-11-2026.
2. Andamiaje: datos del examen, colección, `/aws`, navegación, búsqueda, SEO y pruebas.
3. Piloto de 3 conceptos, con medición. Punto de control: confirmar o recortar el alcance.
4. Resto de conceptos P1, cada uno con su diagrama: primero los que caben en familias ya construidas.
5. Familias de diagrama en el orden E, C, G, F, D, B (A se adapta en el piloto), cada una con sus conceptos; contenido P2 y P3 según el peso del dominio.
6. Más adelante: simulacro.

Como indica `CLAUDE.md`, cada paso espera aprobación antes del siguiente.

## 2. Mapa de habilidades a conceptos

Las habilidades están parafraseadas; el texto oficial está en las [páginas de la guía](#fuentes). Resúmenes y servicios delimitan el alcance: **todavía no son contenido verificado**.

| Columna | Significado |
|---|---|
| Diagrama | Letra de la familia ([sección 4](#4-motor-de-diagramas)). «(opc.)» y «—» son la clasificación inicial: hoy todos necesitan diagrama; «—» es familia sin elegir |
| Código | SDK: ejemplos en lenguajes · IaC: plantillas o configuración · CLI: comandos |
| Relación | «amplía»: enlaza un concepto genérico existente. 36 amplían y 20 son nuevos |
| P | 1: base del dominio, primero · 2: segunda tanda · 3: al final |

Cada concepto se agrupa bajo la tarea de su primera habilidad. Cruza dominios: `cache-en-aws` (1.3.3, 4.3.4).

### Dominio 1 · Desarrollo con servicios de AWS (30 %)

#### Tarea 1.1 · Programar aplicaciones alojadas en AWS

- **1.1.1** Reconocer acoplamiento fuerte o débil y desacoplar con servicios → `desacoplar-sincrono-asincrono`
- **1.1.2** Elegir entre patrón síncrono o asíncrono → `desacoplar-sincrono-asincrono`, `step-functions`
- **1.1.3** Tolerar fallos: reintentos con espera creciente y degradación controlada → `reintentos-y-degradacion`, `step-functions`
- **1.1.4** Crear y mantener APIs, con validación y transformaciones → `api-gateway-validacion`
- **1.1.5** Llamar a servicios de AWS con sus API y SDK → `sdk-y-serializacion`
- **1.1.6** Gestionar datos en streaming → `streaming-kinesis`
- **1.1.7** Serializar y deserializar datos entre código y servicios → `sdk-y-serializacion`
- **1.1.8** Implementar patrones orientados a eventos → `patrones-de-eventos`
- **1.1.9** Generar, revisar y mejorar código con asistentes de IA → `programar-con-ia`
- **1.1.10** Integrar servicios de IA gestionados → `ia-gestionada-en-apps`

| Concepto y habilidades | Resumen | Servicios | Diagrama | Código | Relación | P |
|---|---|---|---|---|---|---|
| **Desacoplar: síncrono o asíncrono**<br>`desacoplar-sincrono-asincrono`<br>1.1.1, 1.1.2 | Cuándo esperar la respuesta y cuándo dejar el trabajo en una cola. | SQS, API Gateway, EventBridge | E | SDK | amplía `colas-y-mensajeria`, `monolito-vs-microservicios` | P1 |
| **Patrones orientados a eventos**<br>`patrones-de-eventos`<br>1.1.8 | Colas, temas y buses: quién recibe cada evento. | EventBridge, SNS, SQS, S3 | E | SDK | amplía `colas-y-mensajeria` | P1 |
| **Reintentos, backoff y degradación**<br>`reintentos-y-degradacion`<br>1.1.3 | Reintentar sin empeorar el fallo y ofrecer una respuesta reducida. **Escrito.** | Lambda | A | SDK | amplía `idempotencia-y-reintentos`, `circuit-breaker` | P2 |
| **Orquestar flujos con Step Functions**<br>`step-functions`<br>1.1.2, 1.1.3 | Coordinar pasos, decisiones y errores en un flujo. | Step Functions | D (opc.) | IaC | nuevo | P2 |
| **API Gateway: validar y transformar**<br>`api-gateway-validacion`<br>1.1.4 | Rechazar peticiones inválidas y adaptar datos antes del backend. | API Gateway, WAF | D (opc.) | IaC | amplía `api-rest` | P1 |
| **Llamar a AWS desde tu código**<br>`sdk-y-serializacion`<br>1.1.5, 1.1.7 | Clientes del SDK, errores, paginación y formato de los datos. | Lambda, DynamoDB, SQS | — | SDK | nuevo | P1 |
| **Streaming con Kinesis y Data Firehose**<br>`streaming-kinesis`<br>1.1.6 | Flujos continuos de datos, su orden y sus consumidores. | Kinesis, Data Firehose | E (opc.) | SDK | amplía `colas-y-mensajeria` | P2 |
| **Programar con asistentes de IA**<br>`programar-con-ia`<br>1.1.9 | Especificar, generar, revisar y analizar la seguridad del código. | Kiro | — | — | nuevo | P2 |
| **Integrar IA gestionada**<br>`ia-gestionada-en-apps`<br>1.1.10 | Invocar modelos y servicios de IA desde una aplicación. | Bedrock, Bedrock AgentCore | B (opc.) | SDK | nuevo | P2 |

#### Tarea 1.2 · Programar para AWS Lambda

- **1.2.1** Dar a una función Lambda acceso a recursos privados en una VPC → `lambda-en-vpc`
- **1.2.2** Configurar funciones: memoria, concurrencia, timeout, runtime, handler, capas, extensiones, variables → `lambda-configuracion`
- **1.2.3** Tratar errores y ciclo de los eventos (destinos, colas de mensajes fallidos) → `lambda-errores-y-dlq`
- **1.2.4** Conectar Lambda con otros servicios (código, event source mappings, destinos) → `lambda-origenes-de-eventos`

| Concepto y habilidades | Resumen | Servicios | Diagrama | Código | Relación | P |
|---|---|---|---|---|---|---|
| **Configurar una función Lambda**<br>`lambda-configuracion`<br>1.2.2 | Handler, runtime, recursos, variables, capas y extensiones. | Lambda | — | SDK | nuevo | P1 |
| **Lambda dentro de una VPC**<br>`lambda-en-vpc`<br>1.2.1 | Llegar a recursos privados y entender qué cambia en la red. | Lambda, VPC, RDS | B (opc.) | IaC | amplía `ip-y-puertos` | P2 |
| **Errores en Lambda, destinos y DLQ**<br>`lambda-errores-y-dlq`<br>1.2.3 | Qué pasa con un evento que falla según cómo se invocó. | Lambda, SQS, SNS | E | SDK | amplía `idempotencia-y-reintentos`, `colas-y-mensajeria` | P1 |
| **Conectar Lambda con otros servicios**<br>`lambda-origenes-de-eventos`<br>1.2.4 | Invocación directa, asíncrona y por event source mapping. | Lambda, API Gateway, DynamoDB, SQS, Kinesis | E (opc.) | SDK | nuevo | P1 |

#### Tarea 1.3 · Usar almacenes de datos

- **1.3.1** Gestionar el ciclo de vida de los datos (reglas de S3, TTL, retención) → `ciclo-de-vida-de-datos`
- **1.3.2** Elegir almacén según los patrones de acceso → `elegir-almacen-de-datos`
- **1.3.3** Decidir la caché adecuada según el almacén → `cache-en-aws`
- **1.3.4** Configurar DynamoDB: claves, índices, consistencia, query y scan → `dynamodb-claves-e-indices`, `dynamodb-consultas-y-consistencia`

| Concepto y habilidades | Resumen | Servicios | Diagrama | Código | Relación | P |
|---|---|---|---|---|---|---|
| **Ciclo de vida de los datos**<br>`ciclo-de-vida-de-datos`<br>1.3.1 | Mover, caducar y borrar datos con reglas. | S3, S3 Glacier, DynamoDB, CloudWatch Logs | — | IaC | nuevo | P2 |
| **Elegir dónde guardar los datos**<br>`elegir-almacen-de-datos`<br>1.3.2 | Objetos, relacional, clave-valor, caché, búsqueda, bloques o archivos. | S3, RDS, Aurora, DynamoDB, ElastiCache, OpenSearch Service, EBS, EFS | — | — | amplía `tablas-filas-y-claves` | P1 |
| **Caché en AWS**<br>`cache-en-aws`<br>1.3.3, 4.3.4 | Qué caché usar delante de cada almacén y cómo aplicarla. | ElastiCache, DynamoDB, CloudFront | D | SDK | amplía `cache`, `proxy-inverso-y-cdn` | P2 |
| **DynamoDB: claves e índices**<br>`dynamodb-claves-e-indices`<br>1.3.4 | Elegir la clave de partición para repartir bien y consultar por índices. | DynamoDB | A | SDK | amplía `sharding`, `indices-en-bases-de-datos` | P1 |
| **DynamoDB: query, scan y consistencia**<br>`dynamodb-consultas-y-consistencia`<br>1.3.4 | Qué lee cada operación y qué garantiza cada lectura. | DynamoDB | E (opc.) | SDK | amplía `consistencia-eventual` | P1 |

### Dominio 2 · Seguridad (26 %)

#### Tarea 2.1 · Autenticación y autorización

- **2.1.1** Implementar identidad federada → `cognito-identidad`
- **2.1.2** Controlar el acceso: permisos finos, tokens de seguridad, MFA → `iam-politicas-y-permisos`, `sts-asumir-roles`, `cognito-identidad`
- **2.1.3** Configurar el acceso programático a AWS → `credenciales-y-llamadas-firmadas`
- **2.1.4** Dar acceso temporal con URL prefirmadas (S3, CloudFront) → `urls-prefirmadas`
- **2.1.5** Hacer llamadas autenticadas a servicios de AWS → `credenciales-y-llamadas-firmadas`
- **2.1.6** Definir permisos de identidades IAM y de recursos → `iam-politicas-y-permisos`
- **2.1.7** Asumir un rol de IAM → `sts-asumir-roles`

| Concepto y habilidades | Resumen | Servicios | Diagrama | Código | Relación | P |
|---|---|---|---|---|---|---|
| **IAM: políticas y permisos**<br>`iam-politicas-y-permisos`<br>2.1.6, 2.1.2 | Cómo se decide si una identidad puede actuar sobre un recurso. | IAM | D (opc.) | IaC | amplía `autenticacion-vs-autorizacion` | P1 |
| **Asumir un rol con STS**<br>`sts-asumir-roles`<br>2.1.7, 2.1.2 | Credenciales temporales para actuar con otros permisos. | STS, IAM | F (opc.) | SDK | amplía `zero-trust` | P1 |
| **Credenciales y llamadas firmadas**<br>`credenciales-y-llamadas-firmadas`<br>2.1.3, 2.1.5 | Cómo obtienen y usan credenciales la CLI, el SDK y tu aplicación. | CLI, CloudShell, IAM | — | CLI | nuevo | P1 |
| **Usuarios e identidad federada**<br>`cognito-identidad`<br>2.1.1, 2.1.2 | Registro, inicio de sesión, proveedores externos y MFA. | Cognito | F (opc.) | SDK | amplía `oauth-2-0-y-openid-connect`, `cookies-sesiones-y-jwt` | P2 |
| **URL prefirmadas**<br>`urls-prefirmadas`<br>2.1.4 | Compartir un objeto por tiempo limitado sin entregar credenciales. | S3, CloudFront | F (opc.) | SDK | nuevo | P2 |

#### Tarea 2.2 · Cifrado y datos sensibles

- **2.2.1** Cifrar en reposo y en tránsito → `cifrado-en-aws`
- **2.2.2** Gestionar certificados (ACM, Private CA) → `certificados-y-claves-ssh`
- **2.2.3** Elegir cifrado en el cliente o en el servidor → `cifrado-en-aws`, `kms-y-cifrado-de-sobre`
- **2.2.4** Cifrar y descifrar con claves de cifrado → `kms-y-cifrado-de-sobre`
- **2.2.5** Generar certificados y claves SSH para desarrollo → `certificados-y-claves-ssh`
- **2.2.6** Identificar, enmascarar y restringir datos sensibles → `datos-sensibles-y-logs`
- **2.2.7** Guardar secretos en un servicio de gestión de secretos → `secretos-y-parametros`

| Concepto y habilidades | Resumen | Servicios | Diagrama | Código | Relación | P |
|---|---|---|---|---|---|---|
| **Cifrado en tránsito y en reposo**<br>`cifrado-en-aws`<br>2.2.1, 2.2.3 | Dónde se cifra y si lo hace el cliente o el servicio. | KMS, S3, ACM | B (opc.) | SDK | amplía `https-y-tls` | P1 |
| **Claves con KMS**<br>`kms-y-cifrado-de-sobre`<br>2.2.4, 2.2.3 | Cifrar datos con claves protegidas por KMS y controlar su uso. | KMS | F (opc.) | SDK | nuevo | P1 |
| **Certificados y claves SSH**<br>`certificados-y-claves-ssh`<br>2.2.2, 2.2.5 | Emitir y gestionar certificados; crear claves para desarrollo. | ACM, Private CA, EC2 | — | CLI | amplía `https-y-tls` | P3 |
| **Secretos fuera del código**<br>`secretos-y-parametros`<br>2.2.7 | Guardar, leer y rotar secretos. | Secrets Manager, SSM | F (opc.) | SDK | nuevo | P1 |
| **Datos sensibles y logs**<br>`datos-sensibles-y-logs`<br>2.2.6, 2.3.5 | Detectar, enmascarar y no filtrar datos personales, también en usos de IA. | CloudWatch Logs, IAM, Bedrock | — | SDK | nuevo | P2 |

#### Tarea 2.3 · Riesgos de integrar servicios de IA

- **2.3.1** Pedir y administrar el acceso a servicios de IA → `ia-acceso-y-privacidad`
- **2.3.2** Proteger la privacidad de lo que se envía a la IA → `ia-acceso-y-privacidad`
- **2.3.3** Filtrar y controlar entradas y salidas del modelo → `ia-filtros-de-contenido`
- **2.3.4** Asegurar las interacciones de agentes de IA → `ia-agentes-seguros`
- **2.3.5** Proteger contenido sensible en los logs de uso de IA → `datos-sensibles-y-logs`

| Concepto y habilidades | Resumen | Servicios | Diagrama | Código | Relación | P |
|---|---|---|---|---|---|---|
| **Acceso privado a servicios de IA**<br>`ia-acceso-y-privacidad`<br>2.3.1, 2.3.2 | Permisos de acceso, conexión privada y uso de los datos enviados. | Bedrock, IAM, VPC, PrivateLink | B (opc.) | IaC | amplía `zero-trust` | P2 |
| **Filtrar lo que entra y sale de un modelo**<br>`ia-filtros-de-contenido`<br>2.3.3 | Contenido, datos sensibles, temas vetados e inyección de instrucciones. | Bedrock | D (opc.) | SDK | amplía `owasp-inyeccion-y-xss` | P2 |
| **Agentes de IA con límites**<br>`ia-agentes-seguros`<br>2.3.4 | Autorizar herramientas, aislar sesiones y pedir aprobación humana. | Bedrock AgentCore | D (opc.) | SDK | amplía `zero-trust` | P2 |

### Dominio 3 · Pruebas y despliegue (22 %)

#### Tarea 3.1 · Preparar artefactos

- **3.1.1** Gestionar dependencias dentro de los paquetes → `dependencias-y-empaquetado`
- **3.1.2** Construir y gestionar imágenes de contenedor → `imagenes-en-ecr`
- **3.1.3** Usar repositorios de código en los entornos de despliegue → `repositorios-y-versiones`
- **3.1.4** Gestionar la configuración propia de cada entorno → `configuracion-por-entorno`
- **3.1.5** Usar etapas, URL y endpoints de API Gateway → `etapas-y-entornos`

| Concepto y habilidades | Resumen | Servicios | Diagrama | Código | Relación | P |
|---|---|---|---|---|---|---|
| **Empaquetar código y dependencias**<br>`dependencias-y-empaquetado`<br>3.1.1, 3.3.1 | Zip, capas o imagen, y de dónde vienen las dependencias. | Lambda, CodeArtifact, ECR | — | CLI | nuevo | P2 |
| **Imágenes de contenedor en ECR**<br>`imagenes-en-ecr`<br>3.1.2 | Construir, etiquetar, publicar y limpiar imágenes. | ECR | — | CLI | amplía `docker-imagenes-y-contenedores` | P2 |
| **Repositorios, ramas y etiquetas**<br>`repositorios-y-versiones`<br>3.1.3, 3.3.8 | Cómo el repositorio alimenta cada entorno y cada versión. | CodePipeline, Amplify | — | CLI | amplía `git-commits-y-ramas` | P3 |
| **Configuración por entorno**<br>`configuracion-por-entorno`<br>3.1.4 | Separar la configuración del código en cada entorno. | AppConfig, SSM, Secrets Manager, API Gateway, Lambda | B (opc.) | SDK | nuevo | P2 |
| **Etapas, alias y entornos**<br>`etapas-y-entornos`<br>3.1.5, 3.2.4 | Publicar varias versiones a la vez con etapas, alias, etiquetas y ramas. | API Gateway, Lambda, Amplify, ECR | C (opc.) | IaC | nuevo | P2 |

#### Tarea 3.2 · Probar en entornos de AWS

- **3.2.1** Desarrollar y validar pruebas (SAM, CDK, CloudFormation) → `pruebas-con-sam`
- **3.2.2** Simular APIs de dependencias externas → `mocks-de-api`
- **3.2.3** Crear eventos de prueba en JSON para Lambda y API Gateway → `pruebas-con-sam`
- **3.2.4** Crear y configurar entornos (alias, etiquetas, ramas, APIs) → `etapas-y-entornos`
- **3.2.5** Generar pruebas y automatizar su ejecución con IA de AWS → `ia-en-pruebas-y-entrega`

| Concepto y habilidades | Resumen | Servicios | Diagrama | Código | Relación | P |
|---|---|---|---|---|---|---|
| **Probar con eventos y plantillas**<br>`pruebas-con-sam`<br>3.2.1, 3.2.3 | Eventos JSON de prueba y validación de aplicaciones definidas como código. | SAM, CDK, CloudFormation, Lambda, API Gateway | — | SDK | amplía `pruebas-de-integracion-y-mocks`, `pruebas-unitarias` | P2 |
| **Simular APIs externas**<br>`mocks-de-api`<br>3.2.2 | Probar sin depender del servicio real. | API Gateway | A (opc.) | IaC | amplía `pruebas-de-integracion-y-mocks` | P3 |
| **IA en pruebas y entrega**<br>`ia-en-pruebas-y-entrega`<br>3.2.5, 3.3.9 | Generar pruebas, analizar resultados y apoyar aprobaciones y validaciones. | Kiro, CodeBuild, CodePipeline | — | — | amplía `tdd-y-cobertura`, `ci-cd` | P3 |

#### Tarea 3.3 · Desplegar con CI/CD

- **3.3.1** Elegir el empaquetado de Lambda (zip, imagen, capas) → `dependencias-y-empaquetado`
- **3.3.2** Desplegar contenedores (ECS, EKS, Fargate, actualización progresiva) → `desplegar-contenedores`
- **3.3.3** Usar plantillas de infraestructura como código → `iac-en-aws`
- **3.3.4** Desplegar revisiones con CodeDeploy → `estrategias-de-despliegue`
- **3.3.5** Orquestar el CI/CD con CodePipeline → `pipelines-con-codepipeline`
- **3.3.6** Aplicar estrategias blue/green, canary y rolling → `estrategias-de-despliegue`
- **3.3.7** Revertir despliegues de forma automática o manual → `rollback-de-despliegues`
- **3.3.8** Gestionar versiones y publicaciones con ramas y etiquetas → `repositorios-y-versiones`
- **3.3.9** Apoyar el CI/CD con herramientas de IA de AWS → `ia-en-pruebas-y-entrega`

| Concepto y habilidades | Resumen | Servicios | Diagrama | Código | Relación | P |
|---|---|---|---|---|---|---|
| **Desplegar contenedores**<br>`desplegar-contenedores`<br>3.3.2 | Tareas de ECS, manifiestos de EKS, Fargate y actualización progresiva. | ECS, EKS, ECR | C (opc.) | IaC | amplía `kubernetes-pods-y-servicios` | P2 |
| **CloudFormation, SAM y CDK**<br>`iac-en-aws`<br>3.3.3 | Describir la aplicación en plantillas y desplegarla. | CloudFormation, SAM, CDK | — | IaC | amplía `infraestructura-como-codigo` | P1 |
| **Pipelines con CodePipeline**<br>`pipelines-con-codepipeline`<br>3.3.5 | Del repositorio a varios entornos, etapa por etapa. | CodePipeline, CodeBuild, CodeDeploy | F (opc.) | IaC | amplía `ci-cd` | P1 |
| **Blue/green, canary y rolling**<br>`estrategias-de-despliegue`<br>3.3.6, 3.3.4 | Cómo pasa el tráfico a la versión nueva en cada estrategia. | CodeDeploy, Lambda, Elastic Beanstalk, ELB, Route 53 | C | IaC | amplía `balanceo-de-carga`, `ci-cd` | P1 |
| **Revertir un despliegue**<br>`rollback-de-despliegues`<br>3.3.7 | Volver a la versión anterior, a mano o ante una alarma. | CodeDeploy, CloudFormation, CloudWatch | C (opc.) | IaC | nuevo | P2 |

### Dominio 4 · Resolución de problemas y optimización (22 %)

#### Tarea 4.1 · Ayudar a encontrar la causa raíz

- **4.1.1** Depurar defectos de código y de integración → `depurar-fallos-en-aws`
- **4.1.2** Interpretar métricas, logs y trazas → `leer-metricas-logs-y-trazas`
- **4.1.3** Consultar logs para encontrar datos relevantes → `consultar-logs`
- **4.1.4** Diagnosticar despliegues fallidos con sus logs → `depurar-fallos-en-aws`
- **4.1.5** Analizar errores y obtener sugerencias con IA de AWS → `ia-para-diagnosticar`

| Concepto y habilidades | Resumen | Servicios | Diagrama | Código | Relación | P |
|---|---|---|---|---|---|---|
| **Depurar integraciones y despliegues**<br>`depurar-fallos-en-aws`<br>4.1.1, 4.1.4 | Seguir un fallo entre servicios y leer los logs de un despliegue. | CloudWatch Logs, CloudTrail, CloudFormation, CodeBuild, CodeDeploy | B (opc.) | CLI | amplía `depuracion-leer-un-error` | P1 |
| **Consultar logs**<br>`consultar-logs`<br>4.1.3 | Filtrar y agregar registros para responder una pregunta concreta. | CloudWatch Logs, Athena, OpenSearch Service | — | CLI | nuevo | P2 |
| **Leer métricas, logs y trazas**<br>`leer-metricas-logs-y-trazas`<br>4.1.2 | Qué responde cada señal y cómo cruzarlas. | CloudWatch, CloudWatch Logs, X-Ray | — | — | amplía `observabilidad-a-escala` | P1 |
| **IA para diagnosticar y optimizar**<br>`ia-para-diagnosticar`<br>4.1.5, 4.3.6 | Pedir hipótesis y mejoras, y comprobarlas. | Kiro, CloudWatch | — | — | nuevo | P3 |

#### Tarea 4.2 · Logs, monitorización y observabilidad

- **4.2.1** Registrar comportamiento y estado con logs estructurados → `logging-estructurado`
- **4.2.2** Emitir métricas propias desde el código → `metricas-y-alertas`
- **4.2.3** Avisar ante hechos concretos (cuotas, fin de despliegue) → `metricas-y-alertas`
- **4.2.4** Implementar trazas → `trazas-distribuidas`
- **4.2.5** Vigilar la salud: health checks, liveness y readiness → `salud-de-la-carga`

| Concepto y habilidades | Resumen | Servicios | Diagrama | Código | Relación | P |
|---|---|---|---|---|---|---|
| **Logs estructurados**<br>`logging-estructurado`<br>4.2.1 | Registrar eventos con campos que luego se puedan consultar. | CloudWatch Logs, Lambda | — | SDK | nuevo | P2 |
| **Métricas propias y alertas**<br>`metricas-y-alertas`<br>4.2.2, 4.2.3 | Emitir métricas desde el código y avisar cuando algo ocurre. | CloudWatch, SNS, EventBridge | B (opc.) | SDK | nuevo | P2 |
| **Trazas distribuidas**<br>`trazas-distribuidas`<br>4.2.4 | Seguir una petición por varios servicios con X-Ray y OpenTelemetry. | X-Ray, Lambda, API Gateway | B | SDK | amplía `observabilidad-a-escala` | P2 |
| **Health checks y sondas**<br>`salud-de-la-carga`<br>4.2.5 | Cómo se detecta que una instancia o un contenedor no debe recibir tráfico. | ELB, ECS, EKS, Route 53 | A | IaC | amplía `balanceo-de-carga` | P2 |

#### Tarea 4.3 · Optimizar aplicaciones

- **4.3.1** Aplicar concurrencia: Lambda, Auto Scaling, pools de hilos y conexiones → `lambda-concurrencia`, `escalado-y-pools`
- **4.3.2** Ajustar memoria y cómputo → `rendimiento-y-cuellos-de-botella`
- **4.3.3** Optimizar la mensajería (colas, fan-out) → `optimizar-mensajeria`
- **4.3.4** Implementar caché con servicios de AWS → `cache-en-aws`
- **4.3.5** Detectar cuellos de botella → `rendimiento-y-cuellos-de-botella`
- **4.3.6** Buscar mejoras de rendimiento y recursos con IA de AWS → `ia-para-diagnosticar`

| Concepto y habilidades | Resumen | Servicios | Diagrama | Código | Relación | P |
|---|---|---|---|---|---|---|
| **Concurrencia en Lambda**<br>`lambda-concurrencia`<br>4.3.1 | Entornos de ejecución, límites y concurrencia aprovisionada. | Lambda | G | IaC | amplía `autoescalado` | P1 |
| **Auto Scaling y pools**<br>`escalado-y-pools`<br>4.3.1 | Escalar instancias y reutilizar hilos y conexiones. | EC2, RDS | G (opc.) | SDK | amplía `autoescalado`, `concurrencia-hilos-y-locks` | P3 |
| **Rendimiento y cuellos de botella**<br>`rendimiento-y-cuellos-de-botella`<br>4.3.2, 4.3.5 | Medir, encontrar el límite y ajustar memoria y cómputo. | Lambda, CloudWatch, EC2 | — | CLI | amplía `pruebas-de-carga-y-caos` | P2 |
| **Optimizar colas y fan-out**<br>`optimizar-mensajeria`<br>4.3.3 | Ajustar consumo y reparto de mensajes. | SQS, SNS | E (opc.) | SDK | amplía `colas-y-mensajeria` | P3 |

## 3. Comprobación de cobertura

Verificado con un script contra las páginas oficiales descargadas el 28-11-2026:

- **Habilidades:** 72 de 72. Por dominio: 1.1.1–1.1.10, 1.2.1–1.2.4, 1.3.1–1.3.4 (18); 2.1.1–2.1.7, 2.2.1–2.2.7, 2.3.1–2.3.5 (19); 3.1.1–3.1.5, 3.2.1–3.2.5, 3.3.1–3.3.9 (19); 4.1.1–4.1.5, 4.2.1–4.2.5, 4.3.1–4.3.6 (16).
- **Servicios:** 55 de 56 mapeados. Los marcados con † (27) no aparecen por su nombre en el texto de ninguna habilidad: su asignación es criterio editorial.
- La guía nombra en habilidades **AWS Fargate** (3.3.2), **AWS Copilot** (3.2.4) y **DAX** (4.3.4), que no figuran como entradas de la lista de servicios; la propia lista se declara no exhaustiva.

- **Analytics**
  - Amazon Athena † → `consultar-logs`
  - Amazon Data Firehose † → `streaming-kinesis`
  - Amazon Kinesis † → `streaming-kinesis`, `lambda-origenes-de-eventos`
  - Amazon OpenSearch Service † → `elegir-almacen-de-datos`, `consultar-logs`
- **Application Integration**
  - Amazon EventBridge → `desacoplar-sincrono-asincrono`, `patrones-de-eventos`, `metricas-y-alertas`
  - Amazon SNS → `patrones-de-eventos`, `lambda-errores-y-dlq`, `metricas-y-alertas`, `optimizar-mensajeria`
  - Amazon SQS → `desacoplar-sincrono-asincrono`, `patrones-de-eventos`, `sdk-y-serializacion`, `lambda-errores-y-dlq`, `lambda-origenes-de-eventos`, `optimizar-mensajeria`
  - AWS Step Functions † → `step-functions`
- **Compute**
  - Amazon EC2 → `certificados-y-claves-ssh`, `escalado-y-pools`, `rendimiento-y-cuellos-de-botella`
  - AWS Elastic Beanstalk † → `estrategias-de-despliegue`
  - AWS Lambda → `reintentos-y-degradacion`, `sdk-y-serializacion`, `lambda-configuracion`, `lambda-en-vpc`, `lambda-errores-y-dlq`, `lambda-origenes-de-eventos`, `dependencias-y-empaquetado`, `configuracion-por-entorno`, `etapas-y-entornos`, `pruebas-con-sam`, `estrategias-de-despliegue`, `logging-estructurado`, `trazas-distribuidas`, `lambda-concurrencia`, `rendimiento-y-cuellos-de-botella`
- **Containers**
  - Amazon ECR → `dependencias-y-empaquetado`, `imagenes-en-ecr`, `etapas-y-entornos`, `desplegar-contenedores`
  - Amazon ECS → `desplegar-contenedores`, `salud-de-la-carga`
  - Amazon EKS → `desplegar-contenedores`, `salud-de-la-carga`
- **Database**
  - Amazon Aurora † → `elegir-almacen-de-datos`
  - Amazon DynamoDB → `sdk-y-serializacion`, `lambda-origenes-de-eventos`, `ciclo-de-vida-de-datos`, `elegir-almacen-de-datos`, `cache-en-aws`, `dynamodb-claves-e-indices`, `dynamodb-consultas-y-consistencia`
  - Amazon ElastiCache → `elegir-almacen-de-datos`, `cache-en-aws`
  - Amazon RDS → `lambda-en-vpc`, `elegir-almacen-de-datos`, `escalado-y-pools`
- **Developer Tools**
  - AWS Amplify → `repositorios-y-versiones`, `etapas-y-entornos`
  - AWS CloudShell † → `credenciales-y-llamadas-firmadas`
  - AWS CodeArtifact † → `dependencias-y-empaquetado`
  - AWS CodeBuild † → `ia-en-pruebas-y-entrega`, `pipelines-con-codepipeline`, `depurar-fallos-en-aws`
  - AWS CodeDeploy → `pipelines-con-codepipeline`, `estrategias-de-despliegue`, `rollback-de-despliegues`, `depurar-fallos-en-aws`
  - AWS CodePipeline → `repositorios-y-versiones`, `ia-en-pruebas-y-entrega`, `pipelines-con-codepipeline`
  - AWS X-Ray † → `leer-metricas-logs-y-trazas`, `trazas-distribuidas`
- **Machine Learning and Artificial Intelligence**
  - Amazon Bedrock † → `ia-gestionada-en-apps`, `datos-sensibles-y-logs`, `ia-acceso-y-privacidad`, `ia-filtros-de-contenido`
  - Amazon Bedrock AgentCore † → `ia-gestionada-en-apps`, `ia-agentes-seguros`
  - Amazon Quick → **sin cubrir**: ninguna habilidad la menciona y no se verificó qué necesita saber de ella un desarrollador. No confundir con Amazon Quick Sight, que figura fuera de alcance.
  - Kiro † → `programar-con-ia`, `ia-en-pruebas-y-entrega`, `ia-para-diagnosticar`
- **Management and Governance**
  - AWS AppConfig → `configuracion-por-entorno`
  - AWS CDK → `pruebas-con-sam`, `iac-en-aws`
  - AWS CloudFormation → `pruebas-con-sam`, `iac-en-aws`, `rollback-de-despliegues`, `depurar-fallos-en-aws`
  - AWS CloudTrail † → `depurar-fallos-en-aws`
  - Amazon CloudWatch → `rollback-de-despliegues`, `leer-metricas-logs-y-trazas`, `ia-para-diagnosticar`, `metricas-y-alertas`, `rendimiento-y-cuellos-de-botella`
  - Amazon CloudWatch Logs † → `ciclo-de-vida-de-datos`, `datos-sensibles-y-logs`, `depurar-fallos-en-aws`, `consultar-logs`, `leer-metricas-logs-y-trazas`, `logging-estructurado`
  - AWS CLI † → `credenciales-y-llamadas-firmadas`
  - AWS SAM → `pruebas-con-sam`, `iac-en-aws`
  - AWS Systems Manager → `secretos-y-parametros`, `configuracion-por-entorno`
- **Networking and Content Delivery**
  - Amazon API Gateway → `desacoplar-sincrono-asincrono`, `api-gateway-validacion`, `lambda-origenes-de-eventos`, `configuracion-por-entorno`, `etapas-y-entornos`, `pruebas-con-sam`, `mocks-de-api`, `trazas-distribuidas`
  - Amazon CloudFront → `cache-en-aws`, `urls-prefirmadas`
  - Elastic Load Balancing (ELB) † → `estrategias-de-despliegue`, `salud-de-la-carga`
  - AWS PrivateLink † → `ia-acceso-y-privacidad`
  - Amazon Route 53 † → `estrategias-de-despliegue`, `salud-de-la-carga`
  - Amazon VPC → `lambda-en-vpc`, `ia-acceso-y-privacidad`
- **Security, Identity, and Compliance**
  - AWS Certificate Manager (ACM) → `cifrado-en-aws`, `certificados-y-claves-ssh`
  - Amazon Cognito † → `cognito-identidad`
  - AWS IAM → `iam-politicas-y-permisos`, `sts-asumir-roles`, `credenciales-y-llamadas-firmadas`, `datos-sensibles-y-logs`, `ia-acceso-y-privacidad`
  - AWS KMS † → `cifrado-en-aws`, `kms-y-cifrado-de-sobre`
  - AWS Private CA → `certificados-y-claves-ssh`
  - AWS Secrets Manager → `secretos-y-parametros`, `configuracion-por-entorno`
  - AWS STS † → `sts-asumir-roles`
  - AWS WAF † → `api-gateway-validacion`
- **Storage**
  - Amazon EBS † → `elegir-almacen-de-datos`
  - Amazon EFS † → `elegir-almacen-de-datos`
  - Amazon S3 → `patrones-de-eventos`, `ciclo-de-vida-de-datos`, `elegir-almacen-de-datos`, `urls-prefirmadas`, `cifrado-en-aws`
  - Amazon S3 Glacier † → `ciclo-de-vida-de-datos`

## 4. Motor de diagramas

### Qué hace hoy (comprobado en `src/lib/diagram/`)

| Capacidad | Estado |
|---|---|
| Recorrido | Origen → saltos comunes opcionales (`via`) → **uno** de N destinos → respuesta por el mismo camino |
| Llamadas con reintentos | El último salto común llama al destino: respuestas de error, reintentos (sin espera, backoff, jitter), circuit breaker, respuesta reducida y línea de tiempo de llamadas |
| Elección de destino | Rotación, menos conexiones o hash CRC-32 de la IP del cliente |
| Fallos | Probabilidad **solo en el último enlace** (en los saltos `via` se ignora sin avisar) y una caída de destino por paso |
| Tiempo de proceso | Solo en el destino final |
| Métricas | Textos escritos en la definición, o calculadas en los diagramas con llamadas; las conexiones activas se calculan |
| Tipos de entidad | Lista cerrada: `server`, `balancer`, `clients`, `function` |
| Textos fijos | «letra = cliente (una IP fija)»; el título del selector y la leyenda los define cada diagrama |
| Pasos | Cada paso fija entidades, enlaces y rutas; la guía debe tener los mismos pasos |
| Diagramas registrados | 3: dos de balanceo de carga y uno de reintentos |

### Familias necesarias

Los tamaños (S a L) son una estimación relativa, sin medir.

| Familia | Hoy | Qué falta | Tamaño | Imprescindible para | Opcional para |
|---|---|---|---|---|---|
| **A** Reparto petición/respuesta | Existe. Un destino por petición; reintentos y circuit breaker | Iconos de cada servicio nuevo | S | `dynamodb-claves-e-indices`, `salud-de-la-carga`, `reintentos-y-degradacion` (hecho) | `mocks-de-api` |
| **B** Cadena de saltos y zonas | Parcial: saltos compartidos (`via`) hasta un destino | Latencia y fallo en cada salto (hoy el fallo solo actúa en el último enlace); dibujo de zonas (VPC) | M | `trazas-distribuidas` | `ia-gestionada-en-apps`, `lambda-en-vpc`, `cifrado-en-aws`, `ia-acceso-y-privacidad`, `configuracion-por-entorno`, `depurar-fallos-en-aws`, `metricas-y-alertas` |
| **C** Tráfico ponderado y versiones | No. Solo rotación, menos conexiones y hash | Estrategia con pesos, etiqueta de versión por entidad, sustitución de instancias y vuelta atrás | S–M | `estrategias-de-despliegue` | `etapas-y-entornos`, `desplegar-contenedores`, `rollback-de-despliegues` |
| **D** Bifurcación y decisión | No | Decisión en un nodo intermedio (acierto/fallo, permitir/denegar) con respuesta anticipada | M | `cache-en-aws` | `step-functions`, `api-gateway-validacion`, `iam-politicas-y-permisos`, `ia-filtros-de-contenido`, `ia-agentes-seguros` |
| **E** Colas, eventos y streams | No. Toda llegada genera respuesta | Mensajes sin respuesta, cola con profundidad visible, consumidores a su ritmo, reintentos, DLQ, copia a varios destinos (fan-out), particiones | L | `desacoplar-sincrono-asincrono`, `patrones-de-eventos`, `lambda-errores-y-dlq` | `streaming-kinesis`, `lambda-origenes-de-eventos`, `dynamodb-consultas-y-consistencia`, `optimizar-mensajeria` |
| **F** Secuencia guionizada | No. Todo parte de un único origen | Mensajes ordenados entre cualquier par, con etiqueta (token, clave), esperas y aprobación | M–L | — | `sts-asumir-roles`, `cognito-identidad`, `urls-prefirmadas`, `kms-y-cifrado-de-sobre`, `secretos-y-parametros`, `pipelines-con-codepipeline` |
| **G** Capacidad y escalado | No. Las entidades de cada paso son fijas | Instancias que aparecen y desaparecen, límite de concurrencia, rechazo, arranque en frío | M | `lambda-concurrencia` | `escalado-y-pools` |

Notas sobre la familia A: el hash existente permite ilustrar claves de partición cambiando textos e iconos. Debe presentarse como **simplificación**: no reproduce el reparto interno de DynamoDB.

### Requisito común antes de la primera familia nueva

- Un campo de familia en la definición (unión discriminada). Hoy motor, fotograma y escena asumen peticiones con respuesta, y todo paso exige `routing`.
- Tipos de entidad ampliables: icono, color con tokens claro y oscuro, y etiqueta.
- Leyenda y título del selector definidos por el diagrama: **hecho**. Falta el panel lateral.
- Por familia: fotograma estático para `prefers-reduced-motion`, recorte legible a 390 px, un solo `requestAnimationFrame` y pruebas de que el texto de la guía coincide con la simulación.

Con esto, un concepto nuevo vuelve a ser MDX más definición, sin tocar componentes.

### Orden por dependencia

| Orden | Familia | Imprescindible | Opcional | Imprescindible y P1 |
|---|---|---|---|---|
| 1 | A Reparto petición/respuesta | 3 | 1 | 1 |
| 2 | E Colas, eventos y streams | 3 | 4 | 3 |
| 3 | C Tráfico ponderado y versiones | 1 | 3 | 1 |
| 4 | G Capacidad y escalado | 1 | 1 | 1 |
| 5 | F Secuencia guionizada | 0 | 6 | 0 |
| 6 | D Bifurcación y decisión | 1 | 5 | 0 |
| 7 | B Cadena de saltos y zonas | 1 | 7 | 0 |

A se adapta primero. Después E, C y G, que tienen conceptos P1 (E es la que más). F, D y B pueden esperar: sus conceptos son P2 o P3 en su mayoría, y no se publican hasta tener su familia.

`reintentos-y-degradacion` estaba previsto para la familia F. Se construyó extendiendo la petición/respuesta (reintentos y circuit breaker), que ya permite mostrarlo, y solo con Lambda: SQS queda para `lambda-errores-y-dlq`.

### Publicación solo con diagrama

Un concepto sin `diagram` queda como borrador: no tiene página, tarjeta, resultado de búsqueda ni cuenta en la cobertura. Cada tarjeta necesita además una miniatura (`flow`, `loop` o `bars`).

## 5. Diseño de la sección

### Rutas y página

- `/aws`: índice de la sección.
- `/aws/<slug>`: concepto, con la misma plantilla que hoy.
- `/aws/simulacro`: ruta reservada; no se crea ni se muestra un botón todavía.

```text
Cabecera
AWS Developer
Guía de estudio para DVA-C03. Complementa la práctica, no la sustituye.
Sitio no afiliado a AWS.  [Guía oficial]

Tu avance                         Habilidades cubiertas: X de 72
 1 Desarrollo        30 %  ████░░░░  3 de 8 vistos
 2 Seguridad         26 %  ░░░░░░░░  0 de 5 vistos
 3 Pruebas/despliegue 22 % ...
 4 Problemas/optimiz. 22 % ...        (cada fila enlaza a su sección)

Dominio 1 · Desarrollo con servicios de AWS · 30 %
  Tarea 1.1 · Programar aplicaciones alojadas en AWS
  [tarjeta][tarjeta][tarjeta]        tarjeta actual + casilla «Visto»
  Tarea 1.2 ...
Pie
```

A 390 px: una columna. Números del ejemplo ilustrativos.

### Modelo de datos

- `src/content/aws-exam.json`: código del examen, dominios y pesos, tareas, habilidades (número y paráfrasis) y servicios.
- `src/content/aws/<slug>.mdx`: el esquema actual sin `area`, `level` ni `senior`, con `diagram` para publicarse, más estos campos:

```yaml
skills: ["1.3.4"]            # first entry sets the primary task and domain
services: ["Amazon DynamoDB"]
buildsOn: [sharding, indices-en-bases-de-datos]
sources:
  - title: "<page title>"
    url: "<official AWS URL>"
    checked: "2026-12-01"    # entre comillas
```

- **Varios dominios:** sí. Los dominios se deducen de los números de habilidad.
- **Reutilización:** `buildsOn` muestra «Base: …» hacia el concepto genérico, solo cuando este tenga contenido. El genérico se mantiene independiente del proveedor.
- **Comprobaciones al construir:** habilidad existente, slug único entre ambas colecciones (progreso y quiz se guardan por slug), `buildsOn` válido, al menos una fuente oficial.
- Con colección propia, Inicio, Rutas, Test de nivel y glosario no cambian.

### Progreso

Se reutiliza `localStorage` con la clave actual `dev-atlas:routes` (lista de slugs vistos). Las rutas ya ignoran los slugs ajenos y al marcar se conservan, así que no hay migración. El avance por dominio se calcula: vistos / publicados. El quiz sigue en `dev-atlas:quiz:<slug>`.

### Navegación

Nuevo elemento en `MAIN_NAV` (aparece también en el pie); `/aws/…` queda marcado como sección activa. Anchos calculados con las métricas de las fuentes del proyecto, **no medidos en navegador**:

| Opción de etiquetas | A 390 px (358 útiles) | A 320 px (288 útiles) | Cabecera de una fila desde |
|---|---|---|---|
| Hoy (3 enlaces) | 292: cabe | 284: cabe | 761 px (corte actual: 820) |
| Con «AWS Developer» | 429: dos filas | 416: dos filas | 920 px |
| «AWS» y «Rutas por nivel» | 359: no cabe por 1 px | 347: dos filas | 844 px |
| «Rutas» y «AWS» | 297: cabe | 284: cabe, margen 4 px | 774 px |

- Con etiquetas completas, la fila de navegación cabe desde 489 px.
- El corte móvil de `SiteHeader.astro` (819 px) debe subir a unos 959 px si en escritorio se escribe «AWS Developer».
- A 320 px la primera fila ya mide 303 px hoy, así que los botones bajan de línea; el cambio no lo empeora.
- Las etiquetas cortas conservan el nombre completo para lectores de pantalla.

### Búsqueda y SEO

- **Búsqueda:** los conceptos publicados entran en `search-index.json` y en la lista sin JavaScript, con enlace `/aws/<slug>` y «AWS Developer» como palabra de búsqueda.
- **SEO:** `/aws` y cada concepto publicado en el sitemap, canónicas, migas «AWS Developer / Dominio / Concepto» y datos estructurados. Sin logotipos de AWS y sin prometer animaciones donde no las haya (ya hay una prueba que lo vigila en las secciones actuales).
- **Código afectado:** `navigation.ts`, `seo.ts`, `site-search.ts`, `sitemap.xml.ts`, `ConceptCard.tsx` y `LearningPath.astro` (enlaces fijos a `/conceptos/`), plantilla de concepto extraída a un componente compartido, destino final del quiz, y sus pruebas.

### Queda para después

Simulacro, preguntas por dominio, términos AWS en el glosario, filtros por servicio en `/aws`, progreso por habilidad, ruta de estudio AWS, otros exámenes, otros idiomas, cuentas y sincronización.

### Decisiones

**Decididas el 28-11-2026:** se aprobaron las nueve recomendaciones (opción A). Después, ese mismo día, se cambió la 6 y se añadió la 10.

| N.º | Decisión | Decidido | Alternativa descartada | Motivo |
|---|---|---|---|---|
| 1 | ¿Conceptos AWS en «Todas las áreas» del Inicio? | **No: solo bajo `/aws`** | Sí, asignando un área a cada uno | Coherente con la sección aparte; 56 fichas casi duplicarían el catálogo |
| 2 | Modelo de datos | **Colección propia** | Misma colección, bloque `aws` y `area` opcional | Nada actual cambia de comportamiento; a cambio, hay dos colecciones |
| 3 | Dirección del concepto | **`/aws/<slug>`** | `/conceptos/<slug>` | Navegación y migas correctas |
| 4 | Lenguajes de código | **Node.js y Python obligatorios; el resto opcional (los conceptos actuales no cambian)** | Los cinco | Menos escritura y revisión; Go y PHP no tienen runtime gestionado en Lambda |
| 5 | Conceptos sin escribir | **Mostrar solo publicados y el contador de cobertura** | Mostrar los 56 como «en construcción» | Honesto y sin páginas vacías |
| 6 | Diagramas | **Publicar solo con diagrama** (reemplaza «publicar sin él y añadirlo después») | Publicar sin él | La sección se juzga por sus gráficos y explicaciones claras |
| 7 | Concepto con varios dominios | **Cuenta para el avance solo en su dominio principal** | Cuenta en cada dominio | Los totales suman; hoy solo afecta a 1 |
| 8 | Cabecera estrecha | **«Rutas» y «AWS» por debajo de 500 px, con el nombre completo como nombre accesible** | Etiquetas completas en dos filas | Cabe a 320 px sin ganar altura |
| 9 | Resultados de búsqueda | **Dentro de «Conceptos»** | Filtro propio «AWS» | No añade una quinta pestaña |
| 10 | Nivel de seniority en AWS | **Sin nivel** | Un nivel por concepto, como en los genéricos | La guía del examen organiza por dominios, no por seniority |

## 6. Piloto

| Concepto | Dominio | Qué pone a prueba |
|---|---|---|
| `dynamodb-claves-e-indices` | 1 (30 %) | Contenido completo con código y adaptación pequeña del motor actual (A) |
| `iam-politicas-y-permisos` | 2 (26 %) | Costo de un tema que necesita la familia D y revisión de un tema donde la precisión es crítica |
| `lambda-errores-y-dlq` | 1 (30 %) | El caso caro: requisito común del motor y familia E |

Los tres son P1 y necesitan diagrama: motor actual y dos familias nuevas. A cambio, no prueban los dominios 3 y 4. El andamiaje de la sección se hace antes y se mide aparte.

**Qué se mide**, por concepto y por fase (investigación, texto, código, diagrama, pruebas, revisión):

| Medida | Cómo |
|---|---|
| Tiempo | Reloj de trabajo del agente y minutos de revisión humana, por separado |
| Tokens | Entrada y salida, según el registro de la sesión |
| Esfuerzo de revisión | Rondas, errores técnicos encontrados, líneas cambiadas tras revisar |
| Exactitud | Afirmaciones con fuente / afirmaciones totales |
| Reutilización | Archivos fuera del contenido tocados por concepto (objetivo: ninguno una vez creada la familia) |
| Calidad | `npm run build`, `typecheck`, pruebas, 390 y 1440 px, movimiento reducido, Lighthouse ≥ 95 |

El motor (requisito común y familia E) se contabiliza separado del contenido. Con eso se proyecta: conceptos de texto × su costo + conceptos con diagrama × su costo + familias × su costo. Los umbrales para seguir o recortar se fijan al ver los datos.

## 7. Plan de exactitud

### Proceso por concepto

1. Escribir desde documentación oficial (`docs.aws.amazon.com`, `aws.amazon.com`), no de memoria.
2. Guardar en `sources` título, enlace y fecha de consulta; mostrarlos en la página como «Fuentes».
3. Toda cifra, límite o comportamiento por defecto lleva fuente. Si no aporta al concepto, se omite. Lo no verificable no se publica.
4. Código: comprobar sintaxis o compilación e indicar si se ejecutó (en AWS o en local). Sin credenciales ni datos reales en ejemplos.
5. Diagramas: pruebas que unen cada frase de la guía con la simulación, como `claims.test.ts`; rotular las simplificaciones.
6. Revisión independiente: otra persona o un agente sin el contexto del autor contrasta cada afirmación con su enlace; aprobación humana final.
7. Reverificar cuando cambie la guía (AWS anuncia las revisiones al menos un mes antes) y al detectar cambios en un servicio.

### Reglas visibles

- El sitio **no sustituye la práctica** en una cuenta de AWS.
- **No se usan volcados de examen.** Las preguntas son originales y salen de la documentación.
- No se copia texto de AWS. El sitio no está afiliado ni respaldado por AWS.

### Avisos detectados

| Tema | Hallazgo (consultado el 28-11-2026) | Efecto |
|---|---|---|
| 3.2.4, AWS Copilot | La herramienta [llegó a su fin de soporte el 12-06-2026](https://aws.amazon.com/blogs/containers/announcing-the-end-of-support-for-the-aws-copilot-cli/) | Explicarlo; no recomendarla |
| 4.2.4, trazas | Los SDK y el daemon de X-Ray están [en modo mantenimiento desde el 25-02-2026](https://docs.aws.amazon.com/xray/latest/devguide/xray-sdk-daemon-timeline.html); AWS recomienda OpenTelemetry | Enseñar la instrumentación con OpenTelemetry |
| Lambda | [Runtimes gestionados](https://docs.aws.amazon.com/lambda/latest/dg/lambda-runtimes.html): Java, Python, Node.js, .NET y Ruby; Go usa un runtime solo de sistema operativo; para otros lenguajes, runtime propio o de terceros | Afecta a la decisión 4 |
| 2.3.3 | Pide filtrar entradas y salidas, pero la guía excluye como tarea del puesto «implementar guardrails» | Enfocar en usar los controles, no en diseñarlos |
| Profundidad | También quedan fuera diseñar arquitecturas y pipelines, administrar usuarios IAM e ingeniería de prompts | No convertir los conceptos en cursos de esos temas |
| Comparativa C02/C03 | Una fila «mueve» IaC de la tarea 3.3 a la misma 3.3; dice que los dominios personalizados de API Gateway pasan a la tarea 3.1, pero 3.1.5 no los menciona | Tomar como referencia las páginas de dominio |

### Sin verificar

- Duración y precio de DVA-C03: la [página de la certificación](https://aws.amazon.com/certification/certified-developer-associate/) indica 130 minutos y 150 USD, pero su texto visible no dice a qué versión se refiere. La guía sí confirma 50 preguntas puntuadas, 15 sin puntuar y aprobado con 720 en una escala de 100 a 1000.
- El comportamiento técnico de los servicios resumidos en la sección 2: se verifica al escribir cada concepto.
- Qué debe saber un desarrollador de Amazon Quick.
- Anchos de cabecera en un navegador real.
- Tamaños de las familias de diagrama y clasificación «imprescindible / opcional».

### Fuentes

Guía del examen, consultada el 28-11-2026: [portada](https://docs.aws.amazon.com/aws-certification/latest/developer-associate-03/developer-associate-03.html) · [dominio 1](https://docs.aws.amazon.com/aws-certification/latest/developer-associate-03/developer-associate-03-domain1.html) · [dominio 2](https://docs.aws.amazon.com/aws-certification/latest/developer-associate-03/developer-associate-03-domain2.html) · [dominio 3](https://docs.aws.amazon.com/aws-certification/latest/developer-associate-03/developer-associate-03-domain3.html) · [dominio 4](https://docs.aws.amazon.com/aws-certification/latest/developer-associate-03/developer-associate-03-domain4.html) · [servicios dentro de alcance](https://docs.aws.amazon.com/aws-certification/latest/developer-associate-03/dva-03-in-scope-services.html) · [fuera de alcance](https://docs.aws.amazon.com/aws-certification/latest/developer-associate-03/dva-03-out-of-scope-services.html) · [comparativa](https://docs.aws.amazon.com/aws-certification/latest/developer-associate-03/dva-03-comparison.html)
