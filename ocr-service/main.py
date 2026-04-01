from fastapi import FastAPI, File, UploadFile, HTTPException
import uvicorn
import tempfile
import os
import boto3
import fitz  # PyMuPDF
from dotenv import load_dotenv

load_dotenv()

app = FastAPI()

# Initialize AWS Textract client
print("Initializing AWS Textract Client...")
textract = boto3.client('textract', 
    region_name=os.getenv('AWS_DEFAULT_REGION', 'ap-southeast-1'),
    aws_access_key_id=os.getenv('AWS_ACCESS_KEY_ID'),
    aws_secret_access_key=os.getenv('AWS_SECRET_ACCESS_KEY')
)
print("AWS Textract Client Initialized.")

@app.get("/")
def read_root():
    return {
        "message": "AWS Textract Microservice is running successfully!",
        "endpoints": {
            "/health": "GET - Check server health",
            "/extract": "POST - Upload an image or PDF to extract text"
        }
    }

@app.post("/extract")
async def extract_text(file: UploadFile = File(...)):
    if not file.content_type.startswith("image/") and file.content_type != "application/pdf":
        raise HTTPException(status_code=400, detail="Only images and PDFs are supported.")

    try:
        content = await file.read()
        lines = []

        if file.content_type.startswith("image/"):
            # Direct Textract call for images
            response = textract.detect_document_text(Document={'Bytes': content})
            for item in response.get('Blocks', []):
                if item['BlockType'] == 'LINE':
                    lines.append(item['Text'])
        
        elif file.content_type == "application/pdf":
            # PyMuPDF to convert PDF pages to images
            pdf_document = fitz.open(stream=content, filetype="pdf")
            for page_num in range(len(pdf_document)):
                page = pdf_document.load_page(page_num)
                pix = page.get_pixmap(dpi=150) # 150 DPI is usually enough for OCR
                img_bytes = pix.tobytes("png")
                
                response = textract.detect_document_text(Document={'Bytes': img_bytes})
                for item in response.get('Blocks', []):
                    if item['BlockType'] == 'LINE':
                        lines.append(item['Text'])
            pdf_document.close()

        return {"lines": lines}

    except Exception as e:
        print(f"Error during extraction: {e}")
        raise HTTPException(status_code=500, detail=f"OCR failed: {str(e)}")

@app.get("/health")
def health_check():
    return {"status": "ok", "message": "OCR Service is running"}

if __name__ == "__main__":
    # Run the server on port 8000
    uvicorn.run(app, host="0.0.0.0", port=8000)
