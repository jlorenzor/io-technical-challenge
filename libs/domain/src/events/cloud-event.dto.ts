export interface CloudEvent<T = Record<string, unknown>> {
    id: number; // Auto-incremental format or sequence
    source: string; // UUID of execution flow (requestId)
    type: string;
    time?: string;
    datacontenttype?: string;
    data: T & { error?: unknown };
}
