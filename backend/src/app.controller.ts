import { Controller, Get, Post, UseInterceptors, UploadedFiles, BadRequestException } from '@nestjs/common';
import { FileFieldsInterceptor } from '@nestjs/platform-express';
import { AppService } from './app.service';
import { DocumentExtractionService } from './document-extraction.service';

const PDF_MAGIC = Buffer.from([0x25, 0x50, 0x44, 0x46]);
const MAX_FILE_SIZE = 20 * 1024 * 1024;

function validatePdf(file: Express.Multer.File): void {
  if (!file.originalname.toLowerCase().endsWith('.pdf')) {
    throw new BadRequestException(`Invalid file: "${file.originalname}". Only PDF files are accepted.`);
  }
  if (file.mimetype !== 'application/pdf') {
    throw new BadRequestException(`Invalid file type: "${file.mimetype}". Only application/pdf is accepted.`);
  }
  if (!file.buffer || file.buffer.length < 4) {
    throw new BadRequestException('File is empty or corrupted.');
  }
  if (!file.buffer.subarray(0, 1024).includes(PDF_MAGIC)) {
    throw new BadRequestException(`File "${file.originalname}" is not a valid PDF (invalid file header).`);
  }
  if (file.size > MAX_FILE_SIZE) {
    throw new BadRequestException(`File "${file.originalname}" exceeds maximum size of 20MB.`);
  }
  file.originalname = file.originalname.replace(/[^a-zA-Z0-9._\-\s]/g, '_');
}

@Controller()
export class AppController {
  constructor(
    private readonly appService: AppService,
    private readonly documentExtractionService: DocumentExtractionService,
  ) { }

  @Get('health')
  getHealth() {
    return { status: 'ok' };
  }

  @Get()
  getHello() {
    return this.appService.getHello();
  }

  @Post('api/compare')
  @UseInterceptors(FileFieldsInterceptor([
    { name: 'original', maxCount: 1 },
    { name: 'target', maxCount: 1 },
  ]))
  async compareDocuments(
    @UploadedFiles() files: { original?: Express.Multer.File[], target?: Express.Multer.File[] }
  ) {
    if (!files.original?.length || !files.target?.length) {
      throw new BadRequestException('Both original and target PDF files are required.');
    }

    const originalFile = files.original[0];
    const targetFile = files.target[0];

    validatePdf(originalFile);
    validatePdf(targetFile);

    const originalMarkdown = await this.documentExtractionService.extractText(originalFile);
    const targetMarkdown = await this.documentExtractionService.extractText(targetFile);
    const comparisonResult = await this.appService.compareDocuments(originalMarkdown, targetMarkdown);

    return {
      message: 'Documents processed successfully',
      timestamp: new Date().toISOString(),
      original: { filename: originalFile.originalname, size: originalFile.size, mimeType: originalFile.mimetype },
      target: { filename: targetFile.originalname, size: targetFile.size, mimeType: targetFile.mimetype },
      comparison: comparisonResult,
    };
  }
}
