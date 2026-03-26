import { Test, TestingModule } from '@nestjs/testing';
import { ConfigService } from '@nestjs/config';
import { ProcessorService } from './processor.service';
import { Topics, CardBrand, Currency } from '@io/domain';
import { Logger } from '@nestjs/common';
import { Kafka, Producer, Consumer } from 'kafkajs';

// Type helper to access private properties in tests safely
interface TestableProcessorService {
    kafka: Kafka;
    producer: Producer;
    consumer: Consumer;
    handleRequestedEvent: ProcessorService['handleRequestedEvent'];
}

describe('ProcessorService', () => {
    let service: TestableProcessorService;

    const mockProducer = {
        connect: jest.fn(),
        disconnect: jest.fn(),
        send: jest.fn().mockResolvedValue(true),
    };

    const mockConsumer = {
        connect: jest.fn(),
        subscribe: jest.fn(),
        run: jest.fn(),
        disconnect: jest.fn(),
    };

    const mockKafka = {
        producer: jest.fn(() => mockProducer),
        consumer: jest.fn(() => mockConsumer),
    };

    beforeEach(async () => {
        // Mock the external kafkajs dependency entirely for isolation
        jest.mock('kafkajs', () => {
            return {
                Kafka: jest.fn().mockImplementation(() => mockKafka),
            };
        });

        const module: TestingModule = await Test.createTestingModule({
            providers: [
                ProcessorService,
                {
                    provide: ConfigService,
                    useValue: {
                        get: jest.fn((key: string) => {
                            if (key === 'KAFKA_TOPIC_ISSUED') return Topics.ISSUED;
                            if (key === 'KAFKA_TOPIC_DLQ') return Topics.DLQ;
                            if (key === 'MAX_RETRIES') return 3;
                            if (key === 'RETRY_DELAYS_MS') return '10,10,10';
                            return null;
                        }),
                    },
                },
            ],
        }).compile();

        service = module.get<ProcessorService>(ProcessorService) as unknown as TestableProcessorService;

        // Injecting mocked Kafka via private reflection just for unit specs
        service.kafka = mockKafka as unknown as Kafka;
        service.producer = mockProducer as unknown as Producer;
        service.consumer = mockConsumer as unknown as Consumer;

        // Mute internal logging spam during success tests
        jest.spyOn(Logger.prototype, 'log').mockImplementation(() => {});
        jest.spyOn(Logger.prototype, 'error').mockImplementation(() => {});
        jest.spyOn(Logger.prototype, 'warn').mockImplementation(() => {});

        jest.clearAllMocks();
    });

    it('should process correctly when logic succeeds', async () => {
        // Override random fail variable for strict success path
        jest.spyOn(Math, 'random').mockReturnValue(1); // will not hit < 0.20 fail rate

        const mockRequestEvent = {
            id: 1,
            source: 'uuid-flow',
            type: Topics.REQUESTED,
            time: new Date().toISOString(),
            datacontenttype: 'application/json',
            data: {
                documentType: 'DNI',
                documentNumber: '12345678',
                fullName: 'Jose Peréz',
                email: 'test@io.pe',
                age: 20,
                type: CardBrand.VISA,
                currency: Currency.PEN,
            },
        };

        await service.handleRequestedEvent(mockRequestEvent);

        expect(mockProducer.send).toHaveBeenCalledTimes(1);
        expect(mockProducer.send).toHaveBeenCalledWith(
            expect.objectContaining({
                topic: Topics.ISSUED,
            }),
        );
    });

    it('should retry exactly 3 times and route to DLQ immediately when forceError triggers', async () => {
        // Spying on the delay mechanism to accelerate unit tests
        // This allows it to skip the physical 1s+2s+4s wait
        const realSetTimeout = global.setTimeout;
        jest.spyOn(global, 'setTimeout').mockImplementation((cb: () => void) => {
            cb();
            return 0 as unknown as ReturnType<typeof setTimeout>;
        });

        const mockRequestEvent = {
            id: 2,
            source: 'uuid-fail-flow',
            type: Topics.REQUESTED,
            time: new Date().toISOString(),
            datacontenttype: 'application/json',
            data: {
                documentType: 'DNI',
                documentNumber: '99999999',
                fullName: 'Fail User',
                email: 'fail@io.pe',
                age: 25,
                type: CardBrand.VISA,
                currency: Currency.USD,
                forceError: true,
            },
        };

        await service.handleRequestedEvent(mockRequestEvent);

        // Expect 1 emit to DLQ specifically
        expect(mockProducer.send).toHaveBeenCalledTimes(1);
        expect(mockProducer.send).toHaveBeenCalledWith(
            expect.objectContaining({
                topic: Topics.DLQ,
            }),
        );

        // The warnings print "Attempt X failed" exactly 3 times before exhaustion
        expect(Logger.prototype.warn).toHaveBeenCalledTimes(3);

        // Specifically checks that we logged Exhaustion at the end
        expect(Logger.prototype.error).toHaveBeenCalledWith(expect.stringContaining('All 3 retries exhausted'));

        global.setTimeout = realSetTimeout; // restore
    });
});
