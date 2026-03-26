import { Test, TestingModule } from '@nestjs/testing';
import { CardsController } from './cards.controller';
import { CardsService } from './cards.service';
import { IssueCardDto } from './dto/issue-card.dto';

describe('CardsController', () => {
    let controller: CardsController;

    const mockService = {
        issueCard: jest.fn(),
    };

    beforeEach(async () => {
        const module: TestingModule = await Test.createTestingModule({
            controllers: [CardsController],
            providers: [{ provide: CardsService, useValue: mockService }],
        }).compile();
        controller = module.get<CardsController>(CardsController);
    });

    it('should be defined', () => {
        expect(controller).toBeDefined();
    });

    it('should call service.issueCard and return result', async () => {
        const dto = {
            customer: { documentNumber: '12345678' },
        } as unknown as IssueCardDto;

        mockService.issueCard.mockResolvedValue({ requestId: 'mock-id', status: 'PENDING' });

        const result = await controller.issue(dto);

        expect(mockService.issueCard).toHaveBeenCalledWith(dto);
        expect(result).toEqual({ requestId: 'mock-id', status: 'PENDING' });
    });
});
