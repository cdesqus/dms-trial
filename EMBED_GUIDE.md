# Embedding Document Compare into an Existing Application

Guide for integrating the Document Comparison feature into an existing Next.js + NestJS application.

## Architecture Options

**Option A: Separate Microservice (Recommended for PoC)**
- Backend runs independently at `api-docsim.kaumtech.com`
- Only embed the frontend page into your existing app

**Option B: Merge into Existing Backend**
- All code merged into one NestJS codebase

---

## Option A: Separate Microservice

### Step 1: Install frontend dependency
```bash
cd your-existing-app/frontend
npm install jspdf
```

### Step 2: Copy page component
```bash
cp doc-similarity-poc/frontend/app/page.tsx \
   your-app/app/document-compare/page.tsx
```

### Step 3: Set API URL
```env
# .env.local or .env.production
NEXT_PUBLIC_API_URL=https://api-docsim.kaumtech.com
```

### Step 4: Add navigation link
```tsx
<Link href="/document-compare">Document Compare</Link>
```

### Step 5: Done!
Access at `https://your-app.com/document-compare`

---

## Option B: Merge into Existing Backend

### Step 1: Install backend dependencies
```bash
cd your-existing-app/backend
npm install openai multer @types/multer @aws-sdk/client-textract
```

### Step 2: Create module structure
```
your-app/backend/src/modules/document-compare/
├── document-compare.module.ts
├── document-compare.controller.ts
├── document-compare.service.ts
└── document-extraction.service.ts
```

### Step 3: Copy and rename files
```bash
# From PoC → To existing app
app.controller.ts           → document-compare.controller.ts
app.service.ts              → document-compare.service.ts
document-extraction.service.ts → document-extraction.service.ts
```

### Step 4: Create module

```typescript
// document-compare.module.ts
import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { DocumentCompareController } from './document-compare.controller';
import { DocumentCompareService } from './document-compare.service';
import { DocumentExtractionService } from './document-extraction.service';

@Module({
  imports: [ConfigModule],
  controllers: [DocumentCompareController],
  providers: [DocumentCompareService, DocumentExtractionService],
})
export class DocumentCompareModule {}
```

### Step 5: Update controller route prefix
```typescript
@Controller('api/document-compare')
export class DocumentCompareController { ... }
```

### Step 6: Register in AppModule
```typescript
import { DocumentCompareModule } from './modules/document-compare/document-compare.module';

@Module({
  imports: [..., DocumentCompareModule],
})
export class AppModule {}
```

### Step 7: Add environment variables
```env
OPENAI_API_KEY=sk-proj-your-key
# Optional:
AWS_ACCESS_KEY_ID=your-key
AWS_SECRET_ACCESS_KEY=your-secret
AWS_REGION=us-east-1
```

### Step 8: Update frontend API URL
```typescript
const res = await fetch(`${apiBase}/api/document-compare/compare`, { ... });
```

---

## Security Checklist

| Item | Status |
|------|--------|
| PDF-only upload (extension check) | ✅ |
| MIME type validation | ✅ |
| Magic bytes verification | ✅ |
| File size limit (20MB) | ✅ |
| Filename sanitization | ✅ |
| CORS enabled | ✅ |
| No file stored on disk | ✅ |
| API keys server-side only | ✅ |

---

## Future Plans

### Multiple Document Comparison
- Upload 1 original + N revised documents
- Compare each against original
- Tab-based UI for results

### AWS Textract
- Already coded, auto-activates when AWS credentials are set
- Required for scanned PDF / image-based documents
