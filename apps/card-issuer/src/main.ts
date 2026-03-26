import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module';
import { ValidationPipe } from '@nestjs/common';
import helmet from 'helmet';
import { Logger } from 'nestjs-pino';

async function bootstrap() {
    const app = await NestFactory.create(AppModule, { bufferLogs: true });

    app.useLogger(app.get(Logger));
    app.use(helmet());

    app.useGlobalPipes(new ValidationPipe({ transform: true, whitelist: true }));

    await app.listen(3000);
    console.log('Card Issuer Service running on port 3000');
}
bootstrap();
