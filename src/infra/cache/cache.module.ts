import { Global, Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { CacheRedisService } from './cache-redis.service';

@Global()
@Module({
  imports: [ConfigModule],
  providers: [CacheRedisService],
  exports: [CacheRedisService],
})
export class CacheInfraModule {}
