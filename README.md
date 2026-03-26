# Prueba Técnica: Backend Engineer - Emisión de Tarjetas (BCP IO)

Hola. Este repositorio contiene mi solución a la prueba técnica para el rol de Backend Engineer. El reto consistió en orquestar un flujo de emisión de tarjetas basado en eventos que debía ser resiliente, tolerante a fallos de red y asegurar mediante idempotencia que no se generen tarjetas duplicadas.

## 🚀 Cómo levantarlo en local

Todo está preparado a nivel de infraestructura para no complicarnos la vida, aunque los componentes core viven directamente en un monorepo de NestJS.

1. **Instala las dependencias y copia las variables de entorno**
```bash
npm install
cp .env.example .env
```

2. **Levanta la infraestructura de eventos (Kafka)**
Esto levanta Zookeeper, Kafka, UI para monitoreo y además corre un script de bash que inicializa automáticamente los 3 tópicos requeridos (`requested`, `issued` y `dlq`).
```bash
docker compose up -d
```

3. **Inicia los microservicios (en terminales separadas)**
* **La API (Issuer):** `npm run start:issuer` (Puerto 3000)
* **El Worker (Processor):** `npm run start:processor` (Puerto 3001)

## 📁 Arquitectura y Componentes

Dividí la lógica en un monorepo (`apps/`) que engloba un dominio compartido (`libs/domain`) para centralizar los contratos de CloudEvents y DTOs evitando repetir código. 

* **`card-issuer`**: Es el Gateway REST. Expone `POST /cards/issue`, sanitiza y valida fuertemente el payload (Rate Limiting dinámico, class-validator) y registra en una DB efímera. Emite el inicio del flujo a `io.card.requested.v1`.
* **`card-processor`**: Es el consumidor asíncrono. Escucha los eventos que caen, procesa, simula latencia y éxito/fallo. Tiene la lógica explícita de efectuar **hasta 3 reintentos** progresivos si falla la carga externa, para luego derivar irremediablemente el payload a la **DLQ** (`io.card.requested.v1.dlq`). Si todo va bien, despacha a `io.cards.issued.v1`.

### 📚 Documentación Técnica (Diagramas)

Diseñé los diagramas directamente en Mermaid para que vivan junto al código. Están en la carpeta `/docs` y se pueden previsualizar directo desde tu editor o la web:

- [Diagrama de Componentes](./docs/component-diagram.md) - Cómo se integra el monorepo con los contenedores.
- [Diagrama de Secuencia](./docs/sequence-diagram.md) - El viaje de la petición completa.
- [Diagrama de Clases](./docs/class-diagram.md) - Relaciones y abstracciones OOP.

> 🛠️ **Para hacer QA rápido**: Dejé una colección exportada en `docs/postman-collection.json` con los 5 escenarios listos para disparar.

## 🛡️ Deuda Técnica Consciente (Trade-offs)

Al tratarse de una PR técnica mantuve un *scope* razonable, pero hay elementos listos para conversar en la entrevista:

1. **Almacenamiento Efímero "Split-Brain"**: Al usar memoria EFÍMERA mapeada a 2 procesos V8 distintos, la BD está aislada. En prod mitigo esto con PostgreSQL y Redis (para locks).
2. **Auto-Commits en KafkaJS**: Aceptamos el auto-commit por default en los loops por tiempo. En la industria financiera lo transiciono a commits transaccionales de offset manuales en caso de caídas de Pods.
3. **OWASP Embebido**: Blindé la API con Helmet y ThrottlerGuard previendo un ataque DoS.

Si decides correr los linters (`npm run lint`) o los unit tests (`npm run test`), verás que todo reporta verde y usa tipados estrictos TypeScript nativos.
