import { Controller, Post, Body } from '@nestjs/common';
import { CardsService } from './cards.service';
import { IssueCardDto } from './dto/issue-card.dto';

@Controller('cards')
export class CardsController {
    constructor(private readonly cardsService: CardsService) {}

    @Post('issue')
    async issue(@Body() dto: IssueCardDto) {
        return this.cardsService.issueCard(dto);
    }
}
