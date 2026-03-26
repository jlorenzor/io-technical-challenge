import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { HealthIndicator, HealthIndicatorResult, HealthCheckError } from '@nestjs/terminus';
import { Kafka } from 'kafkajs';

@Injectable()
export class KafkaHealthIndicator extends HealthIndicator {
    private kafka: Kafka;

    constructor(private configService: ConfigService) {
        super();
        const broker = this.configService.get<string>('KAFKA_BROKER') || 'localhost:9092';
        this.kafka = new Kafka({ clientId: 'health-check', brokers: [broker] });
    }

    async isHealthy(key: string): Promise<HealthIndicatorResult> {
        const admin = this.kafka.admin();
        try {
            await admin.connect();
            await admin.disconnect();
            return this.getStatus(key, true, { message: 'Kafka is reachable' });
        } catch (error: unknown) {
            const err = error as Error;
            throw new HealthCheckError('Kafka check failed', this.getStatus(key, false, { message: err.message }));
        }
    }
}
