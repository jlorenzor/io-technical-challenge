# Diagrama de Componentes

Este diagrama muestra los contenedores físicos y lógicos que operan interactuando de forma desacoplada dentro de la arquitectura técnica (NestJS Monorepo y Docker Compose).

```mermaid
graph TD
    %% Definición de Actores y API REST
    Client[Aplicación Cliente] 
    
    subgraph NestJS Monorepo
        API(Card Issuer API\n - Helmet + Throttler\nPuerto: 3000)
        Worker(Card Processor Worker\n - Helmet\nPuerto: 3001)
        Lib[Librería de Dominio Compartida:\nDTOs, Enums, Eventos CloudEvents]
        
        API -.-> Lib
        Worker -.-> Lib
    end
    
    Client -->|1. POST /cards/issue| API
    Client -->|GET /health| API
    Client -->|GET /health| Worker

    subgraph Plataforma Event-Driven - Docker Compose
        K[Kafka Broker\nPuerto: 9092]
        Z[Zookeeper\nPuerto: 2181]
        UI[Kafka UI\nPuerto: 8080]
        Init[Init Topics\nBash Script]
        
        Z --- K
        Init -.->|Provisiona| K
        UI -.->|Monitorea| K
    end

    %% Flujos Kafka Action
    API ==>|2. Produce - io.card.requested.v1 | K
    K ==>|3. Consume| Worker
    Worker ==>|4a. Produce - io.cards.issued.v1| K
    Worker ==>|4b. Produce - io.card.requested.v1.dlq| K
```