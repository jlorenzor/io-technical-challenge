import { Module } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { ProcessorService } from './processor/processor.service';
import { LoggerModule } from 'nestjs-pino';
import { PrometheusModule } from '@willsoto/nestjs-prometheus';
import { TerminusModule } from '@nestjs/terminus';
import { HealthController } from './health/health.controller';
import { KafkaHealthIndicator } from './health/kafka.health';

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
    ],
    controllers: [HealthController],
    providers: [ProcessorService, KafkaHealthIndicator],
})
export class AppModule {}
