import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Param,
  ParseUUIDPipe,
  Post,
  UploadedFile,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import {
  ApiBody,
  ApiConsumes,
  ApiOperation,
  ApiTags,
} from '@nestjs/swagger';
import { memoryStorage } from 'multer';
import { DocumentsService } from './documents.service';
import { CreateDocumentDto } from './dto/create-document.dto';
import { CreateVersionDto } from './dto/create-version.dto';
import { LoggingInterceptor } from '../../common/interceptors/logging.interceptor';

@ApiTags('documents')
@Controller('documents')
@UseInterceptors(LoggingInterceptor)
export class DocumentsController {
  constructor(private readonly documentsService: DocumentsService) {}

  @Post()
  @HttpCode(202)
  @ApiConsumes('multipart/form-data')
  @ApiOperation({ summary: 'Upload de documento (processamento assíncrono)' })
  @ApiBody({
    schema: {
      type: 'object',
      required: ['name', 'productType', 'file'],
      properties: {
        name: { type: 'string' },
        productType: { type: 'string' },
        category: { type: 'string' },
        origin: { type: 'string' },
        effectiveDate: { type: 'string', format: 'date' },
        versionLabel: { type: 'string' },
        file: { type: 'string', format: 'binary' },
      },
    },
  })
  @UseInterceptors(
    FileInterceptor('file', {
      storage: memoryStorage(),
      limits: {
        fileSize: 20 * 1024 * 1024,
      },
    }),
  )
  async create(
    @UploadedFile() file: Express.Multer.File,
    @Body() body: CreateDocumentDto,
  ) {
    return this.documentsService.createDocument(file, body);
  }

  @Get()
  @ApiOperation({ summary: 'Listar documentos' })
  async list() {
    return this.documentsService.listDocuments();
  }

  @Get(':id')
  @ApiOperation({ summary: 'Detalhe do documento e versões' })
  async getOne(@Param('id', ParseUUIDPipe) id: string) {
    return this.documentsService.getDocument(id);
  }

  @Post(':id/versions')
  @HttpCode(202)
  @ApiConsumes('multipart/form-data')
  @ApiOperation({ summary: 'Nova versão do documento' })
  @ApiBody({
    schema: {
      type: 'object',
      required: ['file'],
      properties: {
        effectiveDate: { type: 'string', format: 'date' },
        versionLabel: { type: 'string' },
        file: { type: 'string', format: 'binary' },
      },
    },
  })
  @UseInterceptors(
    FileInterceptor('file', {
      storage: memoryStorage(),
      limits: { fileSize: 20 * 1024 * 1024 },
    }),
  )
  async addVersion(
    @Param('id', ParseUUIDPipe) id: string,
    @UploadedFile() file: Express.Multer.File,
    @Body() body: CreateVersionDto,
  ) {
    return this.documentsService.addVersion(id, file, body);
  }

  @Delete(':id')
  @HttpCode(204)
  @ApiOperation({ summary: 'Remover documento (soft delete + purge vetores)' })
  async remove(@Param('id', ParseUUIDPipe) id: string) {
    await this.documentsService.softDeleteDocument(id);
  }
}
