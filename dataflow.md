# Data Flow: DMS Document Extraction & Comparison

Skenario lengkap dari saat User menekan tombol "Compare" hingga muncul Summary Report di layar, dengan fokus pada 3 lapis skema ekstraksi PDF.

```mermaid
flowchart TD
    %% Define Styles
    classDef userAction fill:#3b82f6,stroke:#1d4ed8,color:#fff,stroke-width:2px;
    classDef frontend fill:#f8fafc,stroke:#94a3b8,stroke-width:2px,stroke-dasharray: 5 5;
    classDef backend fill:#fef3c7,stroke:#d97706,stroke-width:2px;
    classDef aiService fill:#10b981,stroke:#047857,color:#fff,stroke-width:2px;
    classDef error fill:#fee2e2,stroke:#ef4444,color:#b91c1c;

    %% Nodes
    UserUpload([User Uploads 2 PDFs]) ::: userAction
    Validate(Frontend: Validasi & Kirim Multipart API) ::: frontend
    ReceiveBack(Backend API `/api/compare` Menerima File) ::: backend
    
    ExtractBase{Ekstrak Teks File} ::: backend
    
    %% Skenario 1: Library Formal
    TryLibrary([Scen 1: Coba Library `pdf-parse`]) ::: backend
    CheckLibSuccess{Apakah Teks Ditemukan & Tidak Error?}
    
    %% Skenario 2: Regex Fallback
    TryRegex([Scen 2: Coba Regex `/BT..ET/`]) ::: backend
    CheckRegexSuccess{Apakah Teks Ditemukan?}
    
    %% Skenario 3: OCR AWS Textract
    TryOCR([Scen 3: Proses OCR via AWS Textract]) ::: backend
    CheckOCRSuccess{Apakah Teks Ditemukan?}
    VerifyCreds{Apakah AWS Kredensial Valid?}
    
    FailOCR[Return Error 400: Dokumen Scanned / AWS Belum Disetting] ::: error
    
    %% Hasil Ekstraksi
    MergeText[Gabungkan Teks Ori & Teks Output] ::: backend
    
    %% OpenAI
    HitOpenAI[(OpenAI API GPT-4o-mini)] ::: aiService
    ApplyPrompt[Inject System Prompt & Rules] ::: backend
    GenerateJSON[AI Menghasilkan JSON Report] ::: aiService
    
    %% Hasil Akhir
    ReturnFront[Backend Return Response 201] ::: backend
    RenderUI([Frontend Render Summary & Kartu Perbedaan]) ::: userAction

    %% Flow/Alur
    UserUpload --> Validate
    Validate --> ReceiveBack
    ReceiveBack --> ExtractBase
    
    %% Alur Ekstraksi
    ExtractBase --> TryLibrary
    TryLibrary --> CheckLibSuccess
    CheckLibSuccess -- "Berhasil (ex: Word/Excel PDF)" --> MergeText
    CheckLibSuccess -- "Gagal / Error (ex: jsPDF)" --> TryRegex
    
    TryRegex --> CheckRegexSuccess
    CheckRegexSuccess -- "Berhasil Bypass Index" --> MergeText
    CheckRegexSuccess -- "Gagal / Kosong" --> VerifyCreds
    
    VerifyCreds -- "Kredensial OK" --> TryOCR
    VerifyCreds -- "Belum Disetting" --> FailOCR
    TryOCR --> CheckOCRSuccess
    CheckOCRSuccess -- "Berhasil Terbaca" --> MergeText
    CheckOCRSuccess -- "Masih Kosong / Gagal OCR" --> FailOCR
    
    %% Alur AI & Finis
    MergeText --> ApplyPrompt
    ApplyPrompt --> HitOpenAI
    HitOpenAI --> GenerateJSON
    GenerateJSON --> ReturnFront
    ReturnFront --> RenderUI
```

## Penjelasan Detail Per-Step

### 1. Inisiasi (`User` -> `Frontend` -> `Backend`)
*   User memilih *Original Document* dan *Revised Document* di UI Next.js, menekan tombol **"Compare"**.
*   Frontend validasi eksistensi file dan mengirimkannya via `FormData` ke *endpoint* backend `POST /api/compare`.
*   NestJS Backend menerima file menggunakan `multer` di `AppController`.
*   Sistem memvalidasi Magic Number file untuk memastikan itu minimal berbentuk PDF yang dikompres (`%PDF` dalam batas standar header).

### 2. Ekstraktor Teks 3 Mode (`DocumentExtractionService`)
Langkah ini diulangi **dua kali** secara mandiri (sekali untuk *Original*, sekali untuk *Revised*).
*   **Lapisan 1 (Library Resmi):** Backend mencoba melempar buffer mentah (*binary*) file ke library `pdf-parse`. Library ini merekonstruksi *XRef table* dan *stream dictionary* PDF-nya. Jika sukses (umumnya file formal), teks diekstrak rapi.
*   **Lapisan 2 (Regex Hacker):** Jika PDF memiliki *bad XRef* (umum dari *library* generator seperti `jsPDF`) library lapisan 1 akan nge-*throw error*. Backend kita menangkap *error* itersebut dan nge-baca murni urutan teks (string) dalam *stream* `/BT...ET/`.
*   **Lapisan 3 (AWS OCR):** Jika kedua metode di atas tidak berhasil mengekstrak sebiji karakter pun (atau terdeteksi file tersebut berupa *gambar rata/scanned*), dokumen dilempar ke AWS Textract via SDK *Cloud*. Di sana, file dipindai secara vertikal sebagai gambar dan teksnya di-_scraping_ balik ke kita. Jika kredensial kosong, proses di sini gagal (400 Bad Request memberi notifikasi ke user).

### 3. Engine Analisis AI (`OpenAI API`)
*   File Original dan Revised yang kini murni berwujud teks yang panjang *(string)* digabungkan dan dikurung dengan tag identifikasi (`=== ORIGINAL DOCUMENT ===`).
*   Backend memasukkan teks yang baru diekstrak ini beserta **System Prompt** rahasia ke otak GPT-4o-mini (yang mendefinisikan sifat dan tipe JSON yang akan dikeluarkan, layaknya instruksi *"If content exists only in revised... count as newContent"*).
*   OpenAI membandingkan sintaks, struktur, koma, pasal, maupun kata antar dua entitas teks tersebut.
*   Keluaran dari OpenAI diformat ketat dalam bentuk objek `JSON` baku (bukan Markdown murni).

### 4. Rendering Hasil Akhir (`Backend` -> `Frontend` -> `User`)
*   Backend melempar *(return)* objek `JSON` hasil OpenAI sebagai respons berstatus `201 OK`.
*   React UI menerima `JSON` tersebut. Variabel-variabel seperti `Total Differences`, `New Content`, dan *Array* `differences` di-iterasi via perulangan `<div key={idx}>`.
*   UI memberikan status warna hijau berserta *badge* `"New Content"`, warna merah `"Removed"`, atau kuning `"Modified"` bergantung isian asli properti `originalText`/`revisedText` dari respons API.
*   *Report* siap dibaca atau di-*download* sebagai PDF utuh oleh User.
