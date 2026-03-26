import { Injectable } from '@nestjs/common';

@Injectable()
export class CardsRepository {
    private memoryStore = new Map<string, string>();

    exists(documentNumber: string): boolean {
        return this.memoryStore.has(documentNumber);
    }

    save(documentNumber: string, requestId: string): void {
        this.memoryStore.set(documentNumber, requestId);
    }
}
