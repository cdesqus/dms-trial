# Document Similarity Comparison Engine

Enterprise-grade document comparison tool that analyzes two PDF documents (Original vs Revised/Signed), extracts text, and generates a professional comparison report with AI.

## Tech Stack
- **Frontend**: Next.js 15 (App Router), React 19, TailwindCSS 4
- **Backend**: NestJS 11
- **AI Engine**: OpenAI GPT-4o-mini
- **OCR (Optional)**: AWS Textract (for scanned PDFs)
- **Infrastructure**: Docker & Docker Compose

## Features
- PDF upload with security validation (magic bytes, MIME type, file size)
- AI-powered document comparison with similarity scoring
- Executive summary suitable for C-level presentation
- Detailed diff with Original vs Revised side-by-side
- Change statistics (Total / New / Removed / Modified)
- Actionable recommendations
- PDF report download with ISI branding
- AWS Textract ready (auto-activates when credentials provided)

## Prerequisites
- Docker & Docker Compose
- OpenAI API Key

## Quick Start

```bash
# 1. Navigate to project
cd doc-similarity-poc

# 2. Setup environment
cp backend/.env.example backend/.env
# Edit backend/.env and add your OpenAI API key

# 3. Build and run
docker-compose up --build -d

# 4. Access
# Frontend: http://localhost:3000
# Backend:  http://localhost:3001
```

## Environment Variables

### Required (`backend/.env`)
```ini
OPENAI_API_KEY="sk-proj-your-key-here"
```

### Optional — AWS Textract (for scanned PDF OCR)
```ini
AWS_ACCESS_KEY_ID="your-aws-access-key"
AWS_SECRET_ACCESS_KEY="your-aws-secret-key"
AWS_REGION="us-east-1"
```

Without AWS credentials, basic text extraction is used (works for digital/text PDFs).
Scanned PDFs require AWS Textract for accurate text extraction.

## Production Deployment

Set the API URL environment variable for the frontend:
```yaml
# docker-compose.yml
environment:
  - NEXT_PUBLIC_API_URL=https://api-docsim.kaumtech.com
```

## Security
- PDF-only upload (extension + MIME + magic bytes validation)
- File size limit: 20MB
- Filename sanitization (path traversal prevention)
- No files stored on disk (memory-only processing)
- API keys server-side only

## API Endpoint

```
POST /api/compare
Content-Type: multipart/form-data

Fields:
  - original: PDF file (required)
  - target: PDF file (required)

Response: JSON with similarityScore, executiveSummary, statistics, differences, recommendations
```
# dms-trial
# dms-trial
