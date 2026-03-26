import { CardsRepository } from './cards.repository';

describe('CardsRepository', () => {
    let repository: CardsRepository;

    beforeEach(() => {
        repository = new CardsRepository();
    });

    it('should return false for non-existent documentNumber', () => {
        expect(repository.exists('12345678')).toBe(false);
    });

    it('should save and retrieve documentNumber', () => {
        const documentNumber = '87654321';
        repository.save(documentNumber, 'uuid-1234');
        expect(repository.exists(documentNumber)).toBe(true);
    });

    it('should maintain multiple entries', () => {
        repository.save('11111111', 'uuid-1');
        repository.save('22222222', 'uuid-2');
        expect(repository.exists('11111111')).toBe(true);
        expect(repository.exists('22222222')).toBe(true);
        expect(repository.exists('99999999')).toBe(false);
    });
});
