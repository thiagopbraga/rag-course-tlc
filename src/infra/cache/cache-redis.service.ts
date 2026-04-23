import {
  Injectable,
  Logger,
  OnModuleDestroy,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import Redis from 'ioredis';

@Injectable()
export class CacheRedisService implements OnModuleDestroy {
  private readonly logger = new Logger(CacheRedisService.name);
  private readonly client: Redis;
  private readonly keyPrefix = 'rag:cache:';

  constructor(private readonly config: ConfigService) {
    this.client = new Redis({
      host: this.config.getOrThrow<string>('redis.host'),
      port: this.config.getOrThrow<number>('redis.port'),
      db: this.config.getOrThrow<number>('redis.cacheDb'),
    });
    this.client.on('error', (err) => this.logger.error(err));
  }

  async onModuleDestroy(): Promise<void> {
    await this.client.quit();
  }

  private k(key: string): string {
    return `${this.keyPrefix}${key}`;
  }

  async getJson<T>(key: string): Promise<T | null> {
    const raw = await this.client.get(this.k(key));
    if (!raw) return null;
    try {
      return JSON.parse(raw) as T;
    } catch {
      return null;
    }
  }

  async setJson(key: string, value: unknown, ttlSeconds: number): Promise<void> {
    await this.client.set(
      this.k(key),
      JSON.stringify(value),
      'EX',
      ttlSeconds,
    );
  }
}
