import { CardRequestedEventData } from './card-requested.event';

export interface CardFailedDLQEventData {
    reason: string;
    attempts: number;
    originalPayload: CardRequestedEventData;
    error?: Record<string, unknown>;
}
