import { Module } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { CardsController } from './cards/cards.controller';
import { CardsService } from './cards/cards.service';
import { CardsRepository } from './cards/cards.repository';
import { LoggerModule } from 'nestjs-pino';
import { PrometheusModule } from '@willsoto/nestjs-prometheus';
import { TerminusModule } from '@nestjs/terminus';
import { HealthController } from './health/health.controller';
import { KafkaHealthIndicator } from './health/kafka.health';
import { ThrottlerModule, ThrottlerGuard } from '@nestjs/throttler';

@Module({
    imports: [
        ConfigModule.forRoot({ isGlobal: true }),
        LoggerModule.forRootAsync({
            imports: [ConfigModule],
            inject: [ConfigService],
            useFactory: (config: ConfigService) => ({
                pinoHttp: {
                    level: config.get('NODE_ENV') === 'production' ? 'info' : 'debug',
                    transport:
                        config.get('NODE_ENV') === 'production'
                            ? undefined
                            : { target: 'pino-pretty', options: { colorize: true, singleLine: true } },
                },
            }),
        }),
        PrometheusModule.register(),
        TerminusModule,
        ThrottlerModule.forRoot([
            {
                ttl: 60000,
                limit: 10,
            },
        ]),
    ],
    controllers: [CardsController, HealthController],
    providers: [
        CardsService,
        CardsRepository,
        KafkaHealthIndicator,
        {
            provide: APP_GUARD,
            useClass: ThrottlerGuard,
        },
    ],
})
export class AppModule {}
