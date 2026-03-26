import { Injectable, OnModuleInit, OnModuleDestroy, Logger as NestLogger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Kafka, Consumer, Producer, Partitioners } from 'kafkajs';
import { CloudEvent, Topics, CardRequestedEventData, CardIssuedEventData, CardFailedDLQEventData } from '@io/domain';

@Injectable()
export class ProcessorService implements OnModuleInit, OnModuleDestroy {
    private readonly logger = new NestLogger(ProcessorService.name);
    private kafka: Kafka;
    private consumer: Consumer;
    private producer: Producer;
    private eventIncrement = 1;

    // Local state DB simulation (in memory)
    private processedIds = new Set<string>();

    private readonly requestedTopic: string;
    private readonly issuedTopic: string;
    private readonly dlqTopic: string;
    private readonly maxRetries: number;
    private readonly retryDelays: number[];

    constructor(private readonly configService: ConfigService) {
        const broker = this.configService.get<string>('KAFKA_BROKER') || 'localhost:9092';
        this.requestedTopic = this.configService.get<string>('KAFKA_TOPIC_REQUESTED') || Topics.REQUESTED;
        this.issuedTopic = this.configService.get<string>('KAFKA_TOPIC_ISSUED') || Topics.ISSUED;
        this.dlqTopic = this.configService.get<string>('KAFKA_TOPIC_DLQ') || Topics.DLQ;
        
        this.maxRetries = parseInt(this.configService.get<string>('MAX_RETRIES') || '3', 10);
        this.retryDelays = (this.configService.get<string>('RETRY_DELAYS_MS') || '1000,2000,4000')
            .split(',')
            .map(x => parseInt(x, 10));

        this.kafka = new Kafka({ clientId: 'card-processor', brokers: [broker] });
        this.consumer = this.kafka.consumer({ groupId: 'card-processor-group' });
        this.producer = this.kafka.producer({ createPartitioner: Partitioners.LegacyPartitioner });
    }

    async onModuleInit() {
        await this.producer.connect();
        await this.consumer.connect();
        await this.consumer.subscribe({ topic: this.requestedTopic, fromBeginning: true });

        await this.consumer.run({
            eachMessage: async ({ message }) => {
                if (!message.value) return;
                const event: CloudEvent<CardRequestedEventData> = JSON.parse(message.value.toString());
                await this.handleRequestedEvent(event);
            },
        });
        this.logger.log('Card Processor listening on Kafka...');
    }

    async onModuleDestroy() {
        await this.consumer.disconnect();
        await this.producer.disconnect();
    }

    async handleRequestedEvent(event: CloudEvent<CardRequestedEventData>) {
        const { source, data } = event;

        // Idempotency check
        if (this.processedIds.has(source)) {
            this.logger.log(`[Idempotency] Ignoring already processed flow UUID: ${source}`);
            return;
        }

        let attempts = 1;

        while (true) {
            try {
                await this.simulateExternalProcessing(data.forceError);

                // Success: Publish to IO.CARDS.ISSUED.Vx
                const issuedEvent: CloudEvent<CardIssuedEventData> = {
                    id: this.eventIncrement++,
                    source: source,
                    type: this.issuedTopic,
                    time: new Date().toISOString(),
                    datacontenttype: 'application/json',
                    data: {
                        cardNumber: `4${Math.floor(Math.random() * 1000000000000000)
                            .toString()
                            .padStart(15, '0')}`,
                        expirationDate: '12/30',
                        cvv: '123',
                        type: data.type,
                        currency: data.currency,
                        documentNumber: data.documentNumber,
                    },
                };

                await this.producer.send({
                    topic: this.issuedTopic,
                    messages: [{ key: source, value: JSON.stringify(issuedEvent) }],
                });

                this.processedIds.add(source);
                this.logger.log(`Successfully issued card for source ${source} after ${attempts} attempt(s)`);
                return; // Complete logic
            } catch {
                if (attempts > this.maxRetries) {
                    this.logger.error(`All ${this.maxRetries} retries exhausted for source ${source}. Publishing to DLQ.`);
                    break;
                }
                const delay = this.retryDelays[attempts - 1] || 4000;
                this.logger.warn(`Attempt ${attempts} failed for ${source}. Retrying in ${delay}ms...`);

                attempts++;
                await new Promise((r) => setTimeout(r, delay));
            }
        }

        // Fully failed: Send to DLQ
        const dlqEvent: CloudEvent<CardFailedDLQEventData> = {
            id: this.eventIncrement++,
            source: source,
            type: this.dlqTopic,
            time: new Date().toISOString(),
            datacontenttype: 'application/json',
            data: {
                reason: 'Random algorithm explicit failure simulating external load drops or strict forceErrorSequence flag.',
                attempts: this.maxRetries,
                originalPayload: data,
                error: {
                    message: "Exceeded maximum retry logic",
                    code: "MAX_RETRIES_EXCEEDED"
                }
            },
        };

        await this.producer.send({
            topic: this.dlqTopic,
            messages: [{ key: source, value: JSON.stringify(dlqEvent) }],
        });

        this.processedIds.add(source);
    }

    private async simulateExternalProcessing(forceError?: boolean) {
        // delay 200 - 500 ms
        const sleepTime = Math.floor(Math.random() * 300) + 200;
        await new Promise((r) => setTimeout(r, sleepTime));

        if (forceError) {
            throw new Error('Forced Error in logic module');
        }

        // 20% random fail rate algorithm
        if (Math.random() < 0.2) {
            throw new Error('Simulated external service timeout');
        }
        return true;
    }
}
