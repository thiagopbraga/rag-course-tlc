import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { QueryController } from './query.controller';
import { QueryService } from './query.service';
import { QueryLog } from './entities/query-log.entity';

@Module({
  imports: [TypeOrmModule.forFeature([QueryLog])],
  controllers: [QueryController],
  providers: [QueryService],
})
export class QueryModule {}
