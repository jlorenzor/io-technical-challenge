import { Test, TestingModule } from '@nestjs/testing';
import { ConfigService } from '@nestjs/config';
import { CardsService } from './cards.service';
import { CardsRepository } from './cards.repository';
import { Topics, CardBrand, Currency } from '@io/domain';
import { ConflictException } from '@nestjs/common';
import { Logger } from '@nestjs/common';
import { Kafka, Producer } from 'kafkajs';
import { IssueCardDto } from './dto/issue-card.dto';

interface TestableCardsService {
    kafka: Kafka;
    producer: Producer;
    issueCard: CardsService['issueCard'];
}

describe('CardsService', () => {
    let service: TestableCardsService;

    const mockProducer = {
        connect: jest.fn(),
        disconnect: jest.fn(),
        send: jest.fn().mockResolvedValue(true),
    };

    const mockKafka = {
        producer: jest.fn(() => mockProducer),
    };

    beforeEach(async () => {
        const module: TestingModule = await Test.createTestingModule({
            providers: [
                CardsService,
                CardsRepository,
                {
                    provide: ConfigService,
                    useValue: {
                        get: jest.fn((key: string) => {
                            if (key === 'KAFKA_TOPIC_REQUESTED') return Topics.REQUESTED;
                            return null;
                        }),
                    },
                },
            ],
        }).compile();

        service = module.get<CardsService>(CardsService) as unknown as TestableCardsService;

        // Inject mocked Kafka
        service.kafka = mockKafka as unknown as Kafka;
        service.producer = mockProducer as unknown as Producer;

        jest.spyOn(Logger.prototype, 'log').mockImplementation(() => {});
        jest.spyOn(Logger.prototype, 'warn').mockImplementation(() => {});
        jest.clearAllMocks();
    });

    it('should issue card successfully for first-time customer', async () => {
        const dto = {
            customer: {
                documentType: 'DNI',
                documentNumber: '11654321',
                fullName: 'Jose Peréz',
                age: 25,
                email: 'joseperez@example.com',
            },
            product: {
                type: CardBrand.VISA,
                currency: Currency.PEN,
            },
            forceError: false,
        } as IssueCardDto;

        const result = await service.issueCard(dto);

        expect(result).toHaveProperty('requestId');
        expect(result.status).toBe('PENDING');
        expect(mockProducer.send).toHaveBeenCalledTimes(1);
        expect(mockProducer.send).toHaveBeenCalledWith(expect.objectContaining({ topic: Topics.REQUESTED }));
    });

    it('should reject duplicate card request for same documentNumber', async () => {
        const dto = {
            customer: {
                documentType: 'DNI',
                documentNumber: '11654321',
                fullName: 'Jose',
                age: 25,
                email: 'jose@example.com',
            },
            product: {
                type: CardBrand.VISA,
                currency: Currency.PEN,
            },
        } as IssueCardDto;

        // Primera solicitud exitosa
        await service.issueCard(dto);

        // Segunda solicitud debe fallar
        await expect(service.issueCard(dto)).rejects.toThrow(ConflictException);
        await expect(service.issueCard(dto)).rejects.toThrow(
            'Card application already pending or processed for this DocumentNumber (Only 1 allowed)',
        );
    });

    it('should publish event with correct CloudEvent structure', async () => {
        const dto = {
            customer: {
                documentType: 'DNI',
                documentNumber: '11654322',
                fullName: 'Maria',
                age: 30,
                email: 'maria@example.com',
            },
            product: {
                type: CardBrand.VISA,
                currency: Currency.USD,
            },
        } as IssueCardDto;

        await service.issueCard(dto);

        expect(mockProducer.send).toHaveBeenCalledWith(
            expect.objectContaining({
                topic: Topics.REQUESTED,
            }),
        );
    });
});
