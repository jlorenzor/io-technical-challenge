# Diagrama de Secuencia - Proceso de Emisión de Tarjeta

Este diagrama ilustra el flujo de los eventos desde que el cliente solicita la emisión de la tarjeta hasta su procesamiento asíncrono y los diferentes caminos (éxito, intentos fallidos y ruteo final a la cola de mensajes muertos/DLQ).

```mermaid
sequenceDiagram
    autonumber
    
    participant C as Cliente (App/Web)
    participant I as Card Issuer API (Rest)
    participant DB as Repositorio (Memoria)
    participant K as Kafka Broker
    participant P as Card Processor Worker

    %% Fase de Petición y Recepción
    C->>I: POST /cards/issue (Payload DTO)
    
    %% Capa de Seguridad
    I->>I: Verifica Rate Limit (ThrottlerGuard)
    alt Límite Excedido (> 10 req/min)
        I-->>C: 429 Too Many Requests
    else Petición Permitida
        I->>I: Valida DTO (class-validator)
        
        %% Validación de Idempotencia
        I->>DB: Verifica si el documentNumber ya existe
    
        alt Ya existe la solicitud
            DB-->>I: True (Existe)
            I-->>C: 409 Conflict (Duplicate Request)
        else Solicitud Nueva
            DB-->>I: False (No existe)
            I->>DB: Guarda documentNumber y requestId
            
            %% Publicación de evento
            I->>K: Publica Mensaje [io.card.requested.v1]
            I-->>C: 201 Created { requestId, status: 'PENDING' }
        end
    end

    %% Fase de Procesamiento (Worker Background)
    K-->>P: Consume Mensaje [io.card.requested.v1]
    P->>P: Verifica idempotencia (source UUID)
    
    P->>P: Simula procesamiento (Delay 200-500ms)
    
    alt Camino Exitoso
        P->>K: Publica Mensaje [io.cards.issued.v1]
    else Camino con Errores (forceError o Flaky Network)
        loop Máximo 3 Reintentos
            P-->>P: Fallo detectado
            P->>P: Delay progresivo (1000ms, 2000ms, 4000ms)
            P->>P: Reintenta simulación
        end
        
        %% Agotamiento de Reintentos
        P->>K: Publica Mensaje [io.card.requested.v1.dlq]
    end
```