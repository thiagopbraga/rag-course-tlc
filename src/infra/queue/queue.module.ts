import { Global, Module } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { Queue } from 'bullmq';
import { INGESTION_QUEUE_NAME } from './queue.constants';

export const INGESTION_QUEUE = 'INGESTION_QUEUE';

@Global()
@Module({
  imports: [ConfigModule],
  providers: [
    {
      provide: INGESTION_QUEUE,
      inject: [ConfigService],
      useFactory: (config: ConfigService) => {
        return new Queue(INGESTION_QUEUE_NAME, {
          connection: {
            host: config.getOrThrow<string>('redis.host'),
            port: config.getOrThrow<number>('redis.port'),
            db: config.getOrThrow<number>('redis.queueDb'),
          },
          defaultJobOptions: {
            removeOnComplete: 100,
            removeOnFail: 50,
          },
        });
      },
    },
  ],
  exports: [INGESTION_QUEUE],
})
export class QueueModule {}
