import { Body, Controller, Post, Res, UseInterceptors } from '@nestjs/common';
import type { Response } from 'express';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { QueryService } from './query.service';
import { QueryDto } from './dto/query.dto';
import { LoggingInterceptor } from '../../common/interceptors/logging.interceptor';

@ApiTags('query')
@Controller('query')
@UseInterceptors(LoggingInterceptor)
export class QueryController {
  constructor(private readonly queryService: QueryService) {}

  @Post()
  @ApiOperation({ summary: 'Pergunta com RAG (resposta JSON)' })
  async query(@Body() body: QueryDto) {
    return this.queryService.query(body);
  }

  @Post('stream')
  @ApiOperation({ summary: 'Pergunta com streaming SSE' })
  async stream(
    @Body() body: QueryDto,
    @Res({ passthrough: false }) res: Response,
  ): Promise<void> {
    await this.queryService.streamQuery(body, res);
  }
}
