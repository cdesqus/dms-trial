import { Controller, Get, Post, UseInterceptors, UploadedFiles, BadRequestException } from '@nestjs/common';
import { FileFieldsInterceptor } from '@nestjs/platform-express';
import { AppService } from './app.service';
import { DocumentExtractionService } from './document-extraction.service';

const MAX_FILE_SIZE = 20 * 1024 * 1024;

function validateFile(file: Express.Multer.File): void {
  const allowedExtensions = ['.pdf', '.jpg', '.jpeg', '.png'];
  const allowedMimeTypes = ['application/pdf', 'image/jpeg', 'image/png'];

  const originalNameLower = file.originalname.toLowerCase();
  const hasValidExtension = allowedExtensions.some(ext => originalNameLower.endsWith(ext));

  if (!hasValidExtension) {
    throw new BadRequestException(`Invalid file: "${file.originalname}". Only PDF, JPG, and PNG files are accepted.`);
  }
  if (!allowedMimeTypes.includes(file.mimetype)) {
    throw new BadRequestException(`Invalid file type: "${file.mimetype}". Expected PDF or Image.`);
  }
  if (!file.buffer || file.buffer.length < 4) {
    throw new BadRequestException('File is empty or corrupted.');
  }

  // PDF Magic Check only for PDFs
  if (file.mimetype === 'application/pdf') {
    const PDF_MAGIC = Buffer.from([0x25, 0x50, 0x44, 0x46]);
    if (!file.buffer.subarray(0, 1024).includes(PDF_MAGIC)) {
      throw new BadRequestException(`File "${file.originalname}" is not a valid PDF (invalid file header).`);
    }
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
    { name: 'originalAttachment', maxCount: 3 },
    { name: 'targetAttachment', maxCount: 3 },
  ]))
  async compareDocuments(
    @UploadedFiles() files: { original?: Express.Multer.File[], target?: Express.Multer.File[], originalAttachment?: Express.Multer.File[], targetAttachment?: Express.Multer.File[] }
  ) {
    if (!files.original?.length || !files.target?.length) {
      throw new BadRequestException('Both original and target PDF files are required.');
    }

    const originalFile = files.original[0];
    const targetFile = files.target[0];

    validateFile(originalFile);
    validateFile(targetFile);

    let originalMarkdown = await this.documentExtractionService.extractText(originalFile);
    let targetMarkdown = await this.documentExtractionService.extractText(targetFile);

    if (files.originalAttachment?.length) {
      for (let i = 0; i < files.originalAttachment.length; i++) {
        const origAtt = files.originalAttachment[i];
        validateFile(origAtt);
        const origAttMark = await this.documentExtractionService.extractText(origAtt);
        originalMarkdown += `\n\n=== ORIGINAL ATTACHMENT ${i + 1}: ${origAtt.originalname} ===\n${origAttMark}`;
      }
    }

    if (files.targetAttachment?.length) {
      for (let i = 0; i < files.targetAttachment.length; i++) {
        const tarAtt = files.targetAttachment[i];
        validateFile(tarAtt);
        const tarAttMark = await this.documentExtractionService.extractText(tarAtt);
        targetMarkdown += `\n\n=== REVISED ATTACHMENT ${i + 1}: ${tarAtt.originalname} ===\n${tarAttMark}`;
      }
    }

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
