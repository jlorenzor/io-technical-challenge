import { Injectable, ConflictException, Logger, OnModuleInit, OnModuleDestroy } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { IssueCardDto } from './dto/issue-card.dto';
import { CardsRepository } from './cards.repository';
import { Kafka, Producer, Partitioners } from 'kafkajs';
import { CloudEvent, Topics, CardRequestedEventData } from '@io/domain';
import { v4 as uuidv4 } from 'uuid';

@Injectable()
export class CardsService implements OnModuleInit, OnModuleDestroy {
    private readonly logger = new Logger(CardsService.name);
    private kafka: Kafka;
    private producer: Producer;
    private eventIncrement = 1;
    private readonly requestedTopic: string;

    constructor(
        private readonly repository: CardsRepository,
        private readonly configService: ConfigService,
    ) {
        const broker = this.configService.get<string>('KAFKA_BROKER') || 'localhost:9092';
        this.requestedTopic = this.configService.get<string>('KAFKA_TOPIC_REQUESTED') || Topics.REQUESTED;
        
        this.kafka = new Kafka({ clientId: 'card-issuer', brokers: [broker] });
        this.producer = this.kafka.producer({ createPartitioner: Partitioners.LegacyPartitioner });
    }

    async onModuleInit() {
        await this.producer.connect();
        this.logger.log('Kafka Producer connected.');
    }

    async onModuleDestroy() {
        await this.producer.disconnect();
    }

    async issueCard(dto: IssueCardDto) {
        if (this.repository.exists(dto.customer.documentNumber)) {
            this.logger.warn(`Duplicate request block for document: ${dto.customer.documentNumber}`);
            throw new ConflictException(
                'Card application already pending or processed for this DocumentNumber (Only 1 allowed)',
            );
        }

        const sourceRequestId = uuidv4();
        this.repository.save(dto.customer.documentNumber, sourceRequestId);

        const event: CloudEvent<CardRequestedEventData> = {
            id: this.eventIncrement++,
            source: sourceRequestId,
            type: Topics.REQUESTED,
            time: new Date().toISOString(),
            datacontenttype: 'application/json',
            data: {
                documentType: dto.customer.documentType,
                documentNumber: dto.customer.documentNumber,
                fullName: dto.customer.fullName,
                email: dto.customer.email,
                age: dto.customer.age,
                type: dto.product.type,
                currency: dto.product.currency,
                forceError: dto.forceError,
            },
        };

        await this.producer.send({
            topic: this.requestedTopic,
            messages: [{ key: sourceRequestId, value: JSON.stringify(event) }],
        });

        this.logger.log({ msg: 'Event published', topic: this.requestedTopic, sourceRequestId });

        return { requestId: sourceRequestId, status: 'PENDING' };
    }
}
