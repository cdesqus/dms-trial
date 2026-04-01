import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import * as FormData from 'form-data';
import axios from 'axios';

@Injectable()
export class DocumentExtractionService {
  private readonly logger = new Logger(DocumentExtractionService.name);
  private ocrServiceUrl: string;

  constructor(private configService: ConfigService) {
    this.ocrServiceUrl = this.configService.get<string>('OCR_SERVICE_URL') || 'http://localhost:8000/extract';
  }

  async extractText(file: Express.Multer.File): Promise<string> {
    // We always try basic parsing first for pure digital PDFs (Fastest, 100% accurate)
    // because this is an OCR fallback scenario.
    return this.extractBasic(file);
  }

  private async extractWithAWSTextract(file: Express.Multer.File): Promise<string> {
    try {
      this.logger.log(`Sending ${file.originalname} to Textract OCR Service at ${this.ocrServiceUrl}`);

      const formData = new FormData();
      formData.append('file', file.buffer, {
        filename: file.originalname,
        contentType: file.mimetype,
      });

      const response = await axios.post(this.ocrServiceUrl, formData, {
        headers: {
          ...formData.getHeaders(),
        },
        maxContentLength: Infinity,
        maxBodyLength: Infinity,
      });

      if (response.data && response.data.lines) {
        const lines: string[] = response.data.lines;
        const extractedText = lines.join('\n');
        this.logger.log(`AWS Textract extracted ${lines.length} lines from ${file.originalname}`);
        return `# ${file.originalname}\n\n${extractedText}`;
      } else {
        throw new Error("Invalid response format from OCR service");
      }
    } catch (error) {
      this.logger.error(`AWS Textract Service failed for ${file.originalname}: ${error.message}`);
      return `# ${file.originalname}\n\n[OCR Engine Failed or Offline. Please check the Python Microservice.]\n\nFile size: ${file.size} bytes\nType: ${file.mimetype}`;
    }
  }

  private async extractBasic(file: Express.Multer.File): Promise<string> {
    const buffer = file.buffer;
    const filename = file.originalname;

    if (file.mimetype === 'application/pdf') {
      const text = await this.extractTextFromPdfBuffer(buffer);
      if (text && text.trim().length > 0) {
        this.logger.log(`Basic extraction: ${text.length} chars from ${filename} (No OCR needed)`);
        return `# ${filename}\n\n${text}`;
      }
    }

    // Phase 3: Scans & Handwriting (Fallback to AWS Textract)
    this.logger.warn(`Could not extract pure digital text from ${filename}. Falling back to AI OCR.`);
    return this.extractWithAWSTextract(file);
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
