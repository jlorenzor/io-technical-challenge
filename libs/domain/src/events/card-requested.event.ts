import { CardBrand, Currency } from '../enums';

export interface CardRequestedEventData {
    documentType: string;
    documentNumber: string;
    fullName: string;
    email: string;
    age: number;
    type: CardBrand;
    currency: Currency;
    forceError?: boolean;
    error?: unknown;
}
