# Diagrama de Clases (Monorepo NestJS)

Diagrama de las clases principales del sistema demostrando la composición de los Controladores, Servicios, Repositorios y estructuras de Datos (DTOs y Eventos).

```mermaid
classDiagram
    direction TB
    
    %% --- CARD ISSUER APP ---
    class AppModule {
        +imports: [ThrottlerModule, TerminusModule, ...]
        +providers: [ThrottlerGuard, ...]
    }

    class CardsController {
        -CardsService cardsService
        +issue(dto: IssueCardDto) Promise~any~
    }
    
    AppModule --> CardsController : Registers
    
    class CardsService {
        -CardsRepository repository
        -Kafka kafka
        -Producer producer
        +onModuleInit()
        +onModuleDestroy()
        +issueCard(dto: IssueCardDto) Promise~Object~
    }
    
    class CardsRepository {
        -Map~string, string~ memoryStore
        +exists(documentNumber: string) boolean
        +save(documentNumber: string, requestId: string) void
    }

    CardsController --> CardsService : Injects
    CardsService --> CardsRepository : Injects

    %% --- SHARED DOMAIN / DTO ---
    class IssueCardDto {
        +CustomerDto customer
        +ProductDto product
        +boolean forceError
    }
    
    class CustomerDto {
        +string documentType
        +string documentNumber
        +string fullName
        +number age
        +string email
    }
    
    class ProductDto {
        +CardBrand type
        +Currency currency
    }

    IssueCardDto *-- CustomerDto : contains
    IssueCardDto *-- ProductDto : contains
    CardsService ..> IssueCardDto : uses

    %% --- CARD PROCESSOR APP ---
    class ProcessorService {
        -Kafka kafka
        -Consumer consumer
        -Producer producer
        -Set~string~ processedIds
        +onModuleInit()
        +onModuleDestroy()
        +handleRequestedEvent(event: CloudEvent) Promise~void~
        -simulateExternalProcessing(forceError?: boolean) Promise~boolean~
    }
    
    %% --- NOTAS IMPORTANTES ---
    note for CardsService "Publica: io.card.requested.v1"
    note for ProcessorService "Consume: io.card.requested.v1 \nPublica: io.cards.issued.v1 ó \nio.card.requested.v1.dlq"
```