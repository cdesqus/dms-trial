import { Injectable, InternalServerErrorException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import OpenAI from 'openai';

@Injectable()
export class AppService {
  private openai: OpenAI;

  constructor(private configService: ConfigService) {
    const apiKey = this.configService.get<string>('OPENAI_API_KEY');
    if (apiKey) {
      this.openai = new OpenAI({ apiKey });
    }
  }

  getHello(): string {
    return 'Document Similarity API is running.';
  }

  async compareDocuments(originalMarkdown: string, targetMarkdown: string) {
    if (!this.openai) {
      throw new InternalServerErrorException('OpenAI API Key is missing or invalid.');
    }

    const systemPrompt = `You are an enterprise document comparison analyst. You compare two documents (Original vs Revised/Signed) and produce a professional executive-level report.

Analyze both documents thoroughly and output strict JSON with this structure:

{
  "similarityScore": <number 0-100>,
  "executiveSummary": "<2-3 paragraph executive summary suitable for C-level presentation. Describe what both documents are about, what are the key differences found, and your overall assessment. Write in clear professional English.>",
  "documentInfo": {
    "originalTitle": "<detected document title or 'Untitled'>",
    "targetTitle": "<detected document title or 'Untitled'>",
    "documentType": "<Contract|Agreement|Invoice|Letter|Report|Other>"
  },
  "statistics": {
    "totalDifferences": <number - total differences found>,
    "newContent": <number - content present in revised but not in original>,
    "removedContent": <number - content in original but removed in revised>,
    "modifiedContent": <number - content changed between original and revised>
  },
  "differences": [
    {
      "section": "<section name or location where the difference was found>",
      "originalText": "<exact text from original document, or null if this is new content only in revised>",
      "revisedText": "<exact text from revised document, or null if content was removed>",
      "explanation": "<clear explanation of what changed and why it matters, in plain English>"
    }
  ],
  "recommendations": ["<actionable recommendation 1>", "<actionable recommendation 2>", "..."]
}

Rules:
- Be thorough: identify ALL differences including subtle wording changes, added/removed clauses, signature blocks, dates, amounts
- Each difference should have a clear, human-readable explanation in English
- If content exists only in revised (new addition), set originalText to null (JSON null, NOT string "null") — count as newContent
- If content was removed in revised, set revisedText to null (JSON null, NOT string "null") — count as removedContent
- If content was changed, show both originalText and revisedText — count as modifiedContent
- totalDifferences = newContent + removedContent + modifiedContent
- Executive summary must be professional and suitable for board-level presentation
- All output must be in English
- Always provide actionable recommendations
- Keep explanations simple and clear for non-technical readers`;

    try {
      const response = await this.openai.chat.completions.create({
        model: 'gpt-4o-mini',
        messages: [
          { role: 'system', content: systemPrompt },
          { role: 'user', content: `=== ORIGINAL DOCUMENT ===\n${originalMarkdown}\n\n=== REVISED/TARGET DOCUMENT ===\n${targetMarkdown}` }
        ],
        response_format: { type: 'json_object' },
        temperature: 0.1,
      });

      const content = response.choices[0].message.content;
      const parsed = JSON.parse(content || '{}');
      console.log('AI Response Analysis:', JSON.stringify(parsed, null, 2));
      return parsed;
    } catch (e: any) {
      console.error('Error comparing documents via OpenAI API:', e);
      throw new InternalServerErrorException(
        `Failed to analyze documents. AI Engine Error: ${e.message || 'Unknown error'}`
      );
    }
  }
}
