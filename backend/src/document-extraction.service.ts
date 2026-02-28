import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';

@Injectable()
export class DocumentExtractionService {
  private readonly logger = new Logger(DocumentExtractionService.name);
  private textractClient: any = null;

  constructor(private configService: ConfigService) {
    this.initTextract();
  }

  private async initTextract() {
    const accessKeyId = this.configService.get<string>('AWS_ACCESS_KEY_ID');
    const secretAccessKey = this.configService.get<string>('AWS_SECRET_ACCESS_KEY');
    const region = this.configService.get<string>('AWS_REGION') || 'us-east-1';

    if (accessKeyId && secretAccessKey) {
      try {
        const { TextractClient } = await import('@aws-sdk/client-textract');
        this.textractClient = new TextractClient({
          region,
          credentials: { accessKeyId, secretAccessKey },
        });
        this.logger.log('AWS Textract initialized successfully');
      } catch (e) {
        this.logger.warn('AWS SDK not available. Falling back to basic text extraction.');
      }
    } else {
      this.logger.log('AWS credentials not configured. Using basic text extraction (OCR disabled).');
    }
  }

  async extractText(file: Express.Multer.File): Promise<string> {
    if (this.textractClient) {
      return this.extractWithTextract(file);
    }
    return this.extractBasic(file);
  }

  private async extractWithTextract(file: Express.Multer.File): Promise<string> {
    try {
      const { DetectDocumentTextCommand } = await import('@aws-sdk/client-textract');

      const command = new DetectDocumentTextCommand({
        Document: { Bytes: file.buffer },
      });

      const response = await this.textractClient.send(command);

      const lines: string[] = [];
      for (const block of response.Blocks || []) {
        if (block.BlockType === 'LINE' && block.Text) {
          lines.push(block.Text);
        }
      }

      const extractedText = lines.join('\n');
      this.logger.log(`Textract extracted ${lines.length} lines from ${file.originalname}`);

      return `# ${file.originalname}\n\n${extractedText}`;
    } catch (error) {
      this.logger.error(`Textract failed for ${file.originalname}: ${error.message}`);
      return this.extractBasic(file);
    }
  }

  private async extractBasic(file: Express.Multer.File): Promise<string> {
    const buffer = file.buffer;
    const filename = file.originalname;

    if (file.mimetype === 'application/pdf') {
      const text = await this.extractTextFromPdfBuffer(buffer);
      if (text && text.trim().length > 0) {
        this.logger.log(`Basic extraction: ${text.length} chars from ${filename}`);
        return `# ${filename}\n\n${text}`;
      }
    }

    this.logger.warn(`Could not extract text from ${filename}. Scanned document requires AWS Textract.`);
    return `# ${filename}\n\n[This document appears to be a scanned PDF or image. Text extraction requires AWS Textract. Please configure AWS_ACCESS_KEY_ID and AWS_SECRET_ACCESS_KEY in your .env file.]\n\nFile size: ${file.size} bytes\nType: ${file.mimetype}`;
  }

  private async extractTextFromPdfBuffer(buffer: Buffer): Promise<string> {
    // Phase 1: Try Formal Extraction (pdf-parse) for standard PDFs (e.g. MS Word/Excel exports)
    try {
      const pdfParse = require('pdf-parse');
      const data = await pdfParse(buffer);
      if (data && data.text && data.text.trim().length > 0) {
        return data.text;
      }
    } catch (e) {
      this.logger.debug(`pdf-parse failed (${e.message}), falling back to regex extraction...`);
    }

    // Phase 2: Fallback to Raw Regex Extraction for malformed PDFs (e.g. jsPDF exports)
    try {
      const content = buffer.toString('latin1');
      const texts: string[] = [];

      const btEtRegex = /BT\s([\s\S]*?)ET/g;
      let match;

      while ((match = btEtRegex.exec(content)) !== null) {
        const block = match[1];
        const tjRegex = /\(([^)]*)\)\s*Tj/g;
        let tjMatch;
        while ((tjMatch = tjRegex.exec(block)) !== null) {
          const decoded = tjMatch[1].replace(/\\n/g, '\n').replace(/\\r/g, '').replace(/\\\(/g, '(').replace(/\\\)/g, ')').replace(/\\\\/g, '\\');
          if (decoded.trim()) texts.push(decoded.trim());
        }

        const tjArrayRegex = /\[(.*?)\]\s*TJ/g;
        let tjArrMatch;
        while ((tjArrMatch = tjArrayRegex.exec(block)) !== null) {
          const inner = tjArrMatch[1];
          const strRegex = /\(([^)]*)\)/g;
          let strMatch;
          let line = '';
          while ((strMatch = strRegex.exec(inner)) !== null) {
            line += strMatch[1].replace(/\\n/g, '\n').replace(/\\r/g, '').replace(/\\\(/g, '(').replace(/\\\)/g, ')').replace(/\\\\/g, '\\');
          }
          if (line.trim()) texts.push(line.trim());
        }
      }

      return texts.join('\n');
    } catch (e) {
      this.logger.error(`Regex fallback extraction failed: ${e.message}`);
      return '';
    }
  }
}
