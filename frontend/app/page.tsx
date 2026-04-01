"use client";

import { useState } from "react";

interface Difference {
  section: string;
  originalText: string | null;
  revisedText: string | null;
  explanation: string;
}

interface ComparisonResult {
  similarityScore: number;
  executiveSummary: string;
  documentInfo: {
    originalTitle: string;
    targetTitle: string;
    documentType: string;
  };
  statistics: {
    totalDifferences: number;
    newContent: number;
    removedContent: number;
    modifiedContent: number;
  };
  differences: Difference[];
  recommendations: string[];
}

interface ApiResult {
  message: string;
  timestamp: string;
  original: { filename: string; size: number; mimeType: string };
  target: { filename: string; size: number; mimeType: string };
  comparison: ComparisonResult;
}

const scoreColor = (s: number) => (s >= 90 ? "text-green-600" : s >= 70 ? "text-yellow-600" : s >= 50 ? "text-orange-600" : "text-red-600");
const scoreBar = (s: number) => (s >= 90 ? "bg-green-500" : s >= 70 ? "bg-yellow-500" : s >= 50 ? "bg-orange-500" : "bg-red-500");

export default function Home() {
  const [originalFile, setOriginalFile] = useState<File | null>(null);
  const [targetFile, setTargetFile] = useState<File | null>(null);
  const [originalAttachments, setOriginalAttachments] = useState<File[]>([]);
  const [targetAttachments, setTargetAttachments] = useState<File[]>([]);
  const [showOriginalAtt, setShowOriginalAtt] = useState(false);
  const [showTargetAtt, setShowTargetAtt] = useState(false);
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<ApiResult | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!originalFile || !targetFile) return;
    setLoading(true);
    setResult(null);
    const fd = new FormData();
    fd.append("original", originalFile);
    fd.append("target", targetFile);
    originalAttachments.forEach(file => fd.append("originalAttachment", file));
    targetAttachments.forEach(file => fd.append("targetAttachment", file));
    try {
      const apiBase = process.env.NEXT_PUBLIC_API_URL || "http://localhost:3001";
      const res = await fetch(`${apiBase}/api/compare`, { method: "POST", body: fd });
      const data = await res.json();
      if (!res.ok) {
        alert(data.message || data.error || `HTTP Error ${res.status}: Failed to compare documents.`);
      } else if (data.error) {
        alert(data.error || data.message);
      } else {
        setResult(data);
      }
    } catch (err) {
      console.error(err);
      alert("Error comparing documents. Please try again.");
    } finally {
      setLoading(false);
    }
  };

  const trunc = (n: string, m = 40) => (n.length <= m ? n : n.substring(0, m - 6) + "..." + (n.split(".").pop() || ""));

  const handleDownloadPDF = async () => {
    if (!result?.comparison) return;
    const c = result.comparison;
    const d = result;
    const { jsPDF } = await import("jspdf");
    const doc = new jsPDF("p", "mm", "a4");
    const pw = doc.internal.pageSize.getWidth();
    const m = 20;
    const cw = pw - m * 2;
    let y = 20;

    const check = (n: number) => { if (y + n > 275) { doc.addPage(); y = 20; } };

    // Header
    doc.setFillColor(30, 58, 138);
    doc.rect(0, 0, pw, 35, "F");
    doc.setTextColor(255, 255, 255);
    doc.setFontSize(18);
    doc.setFont("helvetica", "bold");
    doc.text("DOCUMENT COMPARISON REPORT", m, 16);
    doc.setFontSize(9);
    doc.setFont("helvetica", "normal");
    doc.text(`Generated: ${new Date(d.timestamp).toLocaleString()} | Powered by ISI Document AI`, m, 26);
    y = 45;

    // Doc Info
    doc.setFillColor(243, 244, 246);
    doc.roundedRect(m, y, cw, 34, 2, 2, "F");
    doc.setTextColor(55, 65, 81);
    doc.setFontSize(10);
    doc.setFont("helvetica", "bold");
    doc.text("Document Information", m + 4, y + 7);
    doc.setFont("helvetica", "normal");
    doc.setFontSize(8);
    doc.text(`Original: ${trunc(d.original.filename, 60)}`, m + 4, y + 14);
    doc.text(`Revised:  ${trunc(d.target.filename, 60)}`, m + 4, y + 20);
    doc.text(`Document Type: ${c.documentInfo?.documentType || "N/A"}`, m + 4, y + 26);
    y += 40;

    // Score
    doc.setFontSize(12);
    doc.setFont("helvetica", "bold");
    doc.setTextColor(30, 58, 138);
    doc.text(`Similarity Score: ${c.similarityScore}%`, m, y);
    y += 4;
    doc.setFillColor(229, 231, 235);
    doc.roundedRect(m, y, cw, 5, 2, 2, "F");
    const bc = c.similarityScore >= 90 ? [34, 197, 94] : c.similarityScore >= 70 ? [234, 179, 8] : c.similarityScore >= 50 ? [249, 115, 22] : [239, 68, 68];
    doc.setFillColor(bc[0], bc[1], bc[2]);
    doc.roundedRect(m, y, Math.max(1, cw * (c.similarityScore / 100)), 5, 2, 2, "F");
    y += 12;

    // Stats
    check(20);
    const st = c.statistics;
    doc.setFillColor(239, 246, 255);
    doc.roundedRect(m, y, cw, 16, 2, 2, "F");
    doc.setTextColor(55, 65, 81);
    doc.setFontSize(9);
    doc.setFont("helvetica", "normal");
    doc.text(`Total Differences: ${st.totalDifferences}  |  New Content: ${st.newContent}  |  Removed: ${st.removedContent}  |  Modified: ${st.modifiedContent}`, m + 4, y + 10);
    y += 23;

    // Executive Summary
    check(30);
    doc.setFontSize(12);
    doc.setFont("helvetica", "bold");
    doc.setTextColor(30, 58, 138);
    doc.text("Executive Summary", m, y);
    y += 6;
    doc.setFont("helvetica", "normal");
    doc.setFontSize(9);
    doc.setTextColor(55, 65, 81);
    for (const line of doc.splitTextToSize(c.executiveSummary || "", cw)) {
      check(5);
      doc.text(line, m, y);
      y += 4.5;
    }
    y += 6;

    // Differences
    check(15);
    doc.setFontSize(12);
    doc.setFont("helvetica", "bold");
    doc.setTextColor(30, 58, 138);
    doc.text("Differences Found", m, y);
    y += 8;

    for (let i = 0; i < (c.differences || []).length; i++) {
      const diff = c.differences[i];
      let bh = 14;
      if (diff.originalText) bh += doc.splitTextToSize(`Original: "${diff.originalText}"`, cw - 8).length * 4;
      if (diff.revisedText) bh += doc.splitTextToSize(`Revised: "${diff.revisedText}"`, cw - 8).length * 4;
      const el = doc.splitTextToSize(diff.explanation, cw - 8);
      bh += el.length * 4;

      check(bh + 6);
      const bg = diff.originalText && diff.revisedText ? [254, 249, 195] : diff.revisedText ? [220, 252, 231] : [254, 226, 226];
      doc.setFillColor(bg[0], bg[1], bg[2]);
      doc.roundedRect(m, y, cw, bh, 2, 2, "F");

      doc.setFontSize(9);
      doc.setFont("helvetica", "bold");
      doc.setTextColor(55, 65, 81);
      const lbl = diff.originalText && diff.revisedText ? "Modified" : diff.revisedText ? "New Content" : "Removed";
      doc.text(`#${i + 1} ${diff.section} — ${lbl}`, m + 4, y + 6);
      let cy = y + 12;

      doc.setFont("helvetica", "normal");
      doc.setFontSize(8);
      if (diff.originalText) {
        doc.setTextColor(185, 28, 28);
        for (const l of doc.splitTextToSize(`Original: "${diff.originalText}"`, cw - 8)) { doc.text(l, m + 4, cy); cy += 4; }
      }
      if (diff.revisedText) {
        doc.setTextColor(21, 128, 61);
        for (const l of doc.splitTextToSize(`Revised: "${diff.revisedText}"`, cw - 8)) { doc.text(l, m + 4, cy); cy += 4; }
      }
      doc.setTextColor(75, 85, 99);
      for (const l of el) { doc.text(l, m + 4, cy); cy += 4; }
      y += bh + 4;
    }

    // Recommendations
    if (c.recommendations?.length) {
      check(20);
      y += 4;
      doc.setFontSize(12);
      doc.setFont("helvetica", "bold");
      doc.setTextColor(30, 58, 138);
      doc.text("Recommendations", m, y);
      y += 7;
      doc.setFont("helvetica", "normal");
      doc.setFontSize(9);
      doc.setTextColor(55, 65, 81);
      for (const rec of c.recommendations) {
        check(8);
        for (const l of doc.splitTextToSize(`• ${rec}`, cw)) { doc.text(l, m, y); y += 4.5; }
      }
    }

    // Footer
    const tp = doc.getNumberOfPages();
    for (let i = 1; i <= tp; i++) {
      doc.setPage(i);
      doc.setFillColor(30, 58, 138);
      doc.rect(0, 287, pw, 10, "F");
      doc.setTextColor(255, 255, 255);
      doc.setFontSize(7);
      doc.text("PT Ide Solusi Integrasi — Document AI Comparison Engine — CONFIDENTIAL", m, 293);
      doc.text(`Page ${i} of ${tp}`, pw - m - 20, 293);
    }

    doc.save(`Document_Comparison_Report_${new Date().toISOString().slice(0, 10)}.pdf`);
  };

  return (
    <main className="min-h-screen bg-gradient-to-br from-slate-50 to-blue-50">
      <header className="bg-gradient-to-r from-blue-900 to-blue-800 text-white shadow-lg">
        <div className="max-w-6xl mx-auto px-6 py-5 flex items-center justify-between">
          <div>
            <h1 className="text-2xl font-bold tracking-tight">Document Comparison Engine</h1>
            <p className="text-blue-200 text-sm mt-1">Enterprise Document AI — Powered by ISI</p>
          </div>
          <div className="text-right text-sm text-blue-200">
            <div className="font-semibold text-white">PT Ide Solusi Integrasi</div>
            <div>Intelligent Document Analysis</div>
          </div>
        </div>
      </header>

      <div className="max-w-6xl mx-auto px-6 py-8">
        {/* Upload */}
        <div className="bg-white rounded-xl shadow-sm border border-gray-200 p-8 mb-8">
          <h2 className="text-lg font-semibold text-gray-800 mb-4">Upload Documents</h2>
          <form onSubmit={handleSubmit}>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6 mb-6">
              <div className="border-2 border-dashed border-blue-200 rounded-lg p-6 hover:border-blue-400 transition-colors bg-blue-50/30">
                <label className="block text-sm font-semibold text-blue-900 mb-2">📄 Original Document</label>
                <p className="text-xs text-gray-500 mb-3">Upload the original version (PDF, JPG, PNG)</p>
                <input type="file" accept=".pdf,application/pdf,image/jpeg,image/png,image/jpg" onChange={(e) => setOriginalFile(e.target.files?.[0] || null)} className="w-full text-sm text-gray-600 file:mr-4 file:py-2 file:px-4 file:rounded-md file:border-0 file:text-sm file:font-semibold file:bg-blue-100 file:text-blue-700 hover:file:bg-blue-200" required />
                {originalFile && <p className="mt-2 text-xs text-green-600 font-medium">✓ {originalFile.name}</p>}

                <div className="mt-4">
                  <button type="button" onClick={() => setShowOriginalAtt(!showOriginalAtt)} className="text-xs font-semibold text-blue-600 hover:text-blue-800 flex items-center gap-1 transition-colors">
                    {showOriginalAtt ? "− Hide Attachments" : "+ Add Attachments (Max 3)"}
                  </button>
                </div>
                {showOriginalAtt && (
                  <div className="mt-3 pt-3 border-t border-blue-100">
                    <label className="block text-sm font-semibold text-blue-800 mb-2">📎 Original Attachments</label>
                    <p className="text-xs text-gray-500 mb-3">Upload up to 3 supporting documents</p>
                    <input type="file" multiple accept=".pdf,application/pdf,image/jpeg,image/png,image/jpg" onChange={(e) => {
                      const files = Array.from(e.target.files || []).slice(0, 3);
                      setOriginalAttachments(files);
                    }} className="w-full text-sm text-gray-600 file:mr-4 file:py-1 file:px-3 file:rounded-md file:border-0 file:text-xs file:font-semibold file:bg-blue-50 file:text-blue-700 hover:file:bg-blue-100" />
                    {originalAttachments.length > 0 && (
                      <ul className="mt-2 text-xs text-green-600 font-medium space-y-1">
                        {originalAttachments.map((f, i) => <li key={i}>✓ {f.name}</li>)}
                      </ul>
                    )}
                  </div>
                )}
              </div>
              <div className="border-2 border-dashed border-orange-200 rounded-lg p-6 hover:border-orange-400 transition-colors bg-orange-50/30">
                <label className="block text-sm font-semibold text-orange-900 mb-2">📝 Revised / Signed Document</label>
                <p className="text-xs text-gray-500 mb-3">Upload the signed version or scan (PDF, JPG, PNG)</p>
                <input type="file" accept=".pdf,application/pdf,image/jpeg,image/png,image/jpg" onChange={(e) => setTargetFile(e.target.files?.[0] || null)} className="w-full text-sm text-gray-600 file:mr-4 file:py-2 file:px-4 file:rounded-md file:border-0 file:text-sm file:font-semibold file:bg-orange-100 file:text-orange-700 hover:file:bg-orange-200" required />
                {targetFile && <p className="mt-2 text-xs text-green-600 font-medium">✓ {targetFile.name}</p>}

                <div className="mt-4">
                  <button type="button" onClick={() => setShowTargetAtt(!showTargetAtt)} className="text-xs font-semibold text-orange-600 hover:text-orange-800 flex items-center gap-1 transition-colors">
                    {showTargetAtt ? "− Hide Attachments" : "+ Add Attachments (Max 3)"}
                  </button>
                </div>
                {showTargetAtt && (
                  <div className="mt-3 pt-3 border-t border-orange-100">
                    <label className="block text-sm font-semibold text-orange-800 mb-2">📎 Revised Attachments</label>
                    <p className="text-xs text-gray-500 mb-3">Upload up to 3 signed supporting documents</p>
                    <input type="file" multiple accept=".pdf,application/pdf,image/jpeg,image/png,image/jpg" onChange={(e) => {
                      const files = Array.from(e.target.files || []).slice(0, 3);
                      setTargetAttachments(files);
                    }} className="w-full text-sm text-gray-600 file:mr-4 file:py-1 file:px-3 file:rounded-md file:border-0 file:text-xs file:font-semibold file:bg-orange-50 file:text-orange-700 hover:file:bg-orange-100" />
                    {targetAttachments.length > 0 && (
                      <ul className="mt-2 text-xs text-green-600 font-medium space-y-1">
                        {targetAttachments.map((f, i) => <li key={i}>✓ {f.name}</li>)}
                      </ul>
                    )}
                  </div>
                )}
              </div>
            </div>
            <button type="submit" disabled={loading || !originalFile || !targetFile} className="w-full md:w-auto bg-blue-800 hover:bg-blue-900 text-white font-semibold py-3 px-8 rounded-lg disabled:bg-gray-300 disabled:cursor-not-allowed transition-colors shadow-sm">
              {loading ? (
                <span className="flex items-center gap-2">
                  <svg className="animate-spin h-5 w-5" viewBox="0 0 24 24"><circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" fill="none" /><path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" /></svg>
                  Analyzing Documents...
                </span>
              ) : "Compare Documents"}
            </button>
          </form>
        </div>

        {/* Results */}
        {result?.comparison && (
          <div>
            <div className="flex items-center justify-between mb-6">
              <h2 className="text-xl font-bold text-gray-800">Comparison Report</h2>
              <button onClick={handleDownloadPDF} className="flex items-center gap-2 bg-red-700 hover:bg-red-800 text-white font-semibold py-2 px-5 rounded-lg shadow-sm transition-colors">
                📥 Download PDF Report
              </button>
            </div>

            {/* Score + Stats */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mb-6">
              <div className="bg-white rounded-xl shadow-sm border p-6 text-center">
                <div className="text-sm text-gray-500 mb-1">Similarity Score</div>
                <div className={`text-5xl font-bold ${scoreColor(result.comparison.similarityScore)}`}>{result.comparison.similarityScore}%</div>
                <div className="mt-3 w-full h-3 bg-gray-200 rounded-full overflow-hidden">
                  <div className={`h-full rounded-full transition-all duration-700 ${scoreBar(result.comparison.similarityScore)}`} style={{ width: `${result.comparison.similarityScore}%` }} />
                </div>
              </div>
              <div className="bg-white rounded-xl shadow-sm border p-6">
                <div className="text-sm text-gray-500 mb-3">Change Summary</div>
                <div className="grid grid-cols-2 gap-3 text-sm">
                  <div className="bg-blue-50 rounded-lg p-3 text-center">
                    <div className="text-2xl font-bold text-blue-700">{result.comparison.statistics?.totalDifferences || 0}</div>
                    <div className="text-xs text-blue-600 mt-1">Total Differences</div>
                  </div>
                  <div className="bg-green-50 rounded-lg p-3 text-center">
                    <div className="text-2xl font-bold text-green-700">{result.comparison.statistics?.newContent || 0}</div>
                    <div className="text-xs text-green-600 mt-1">New Content</div>
                  </div>
                  <div className="bg-red-50 rounded-lg p-3 text-center">
                    <div className="text-2xl font-bold text-red-700">{result.comparison.statistics?.removedContent || 0}</div>
                    <div className="text-xs text-red-600 mt-1">Removed Content</div>
                  </div>
                  <div className="bg-yellow-50 rounded-lg p-3 text-center">
                    <div className="text-2xl font-bold text-yellow-700">{result.comparison.statistics?.modifiedContent || 0}</div>
                    <div className="text-xs text-yellow-600 mt-1">Modified Content</div>
                  </div>
                </div>
              </div>
            </div>

            {/* Document Info */}
            <div className="bg-white rounded-xl shadow-sm border p-6 mb-6">
              <h3 className="text-sm font-semibold text-gray-500 uppercase tracking-wider mb-3">Document Information</h3>
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-sm">
                <div><span className="text-gray-400 block">Original</span><span className="font-medium break-all">{result.original.filename}</span></div>
                <div><span className="text-gray-400 block">Revised</span><span className="font-medium break-all">{result.target.filename}</span></div>
                <div><span className="text-gray-400 block">Document Type</span><span className="font-medium">{result.comparison.documentInfo?.documentType || "N/A"}</span></div>
              </div>
            </div>

            {/* Executive Summary */}
            <div className="bg-white rounded-xl shadow-sm border p-6 mb-6">
              <h3 className="text-lg font-bold text-blue-900 mb-3">📋 Executive Summary</h3>
              <div className="text-gray-700 leading-relaxed whitespace-pre-line bg-blue-50/50 p-5 rounded-lg border border-blue-100">{result.comparison.executiveSummary}</div>
            </div>

            {/* Differences */}
            <div className="bg-white rounded-xl shadow-sm border p-6 mb-6">
              <h3 className="text-lg font-bold text-blue-900 mb-4">🔍 Differences Found</h3>
              <div className="space-y-3">
                {result.comparison.differences?.map((diff, idx) => {
                  const getVal = (v: any) => !v || String(v).toLowerCase() === "null" || String(v).toLowerCase() === "none" || String(v).toLowerCase() === "n/a" || String(v).trim() === "" ? null : String(v);
                  const origText = getVal(diff.originalText);
                  const revText = getVal(diff.revisedText);

                  const isNew = !origText && revText;
                  const isRemoved = origText && !revText;
                  const cardBg = isNew ? "bg-green-50 border-green-200" : isRemoved ? "bg-red-50 border-red-200" : "bg-yellow-50 border-yellow-200";
                  const label = isNew ? "New Content" : isRemoved ? "Removed" : "Modified";
                  const labelBg = isNew ? "bg-green-200 text-green-800" : isRemoved ? "bg-red-200 text-red-800" : "bg-yellow-200 text-yellow-800";

                  return (
                    <div key={idx} className={`rounded-lg border p-4 ${cardBg}`}>
                      <div className="flex items-center justify-between mb-2">
                        <span className="font-semibold text-gray-800">#{idx + 1} — {diff.section}</span>
                        <span className={`text-xs px-2 py-1 rounded-full font-medium ${labelBg}`}>{label}</span>
                      </div>
                      {origText && (
                        <div className="mt-2 text-sm">
                          <span className="text-red-600 font-semibold text-xs uppercase">Original:</span>
                          <div className="text-red-700 bg-red-100/50 px-3 py-2 rounded border border-red-200 mt-1">&quot;{origText}&quot;</div>
                        </div>
                      )}
                      {revText && (
                        <div className="mt-2 text-sm">
                          <span className="text-green-600 font-semibold text-xs uppercase">Revised:</span>
                          <div className="text-green-700 bg-green-100/50 px-3 py-2 rounded border border-green-200 mt-1">&quot;{revText}&quot;</div>
                        </div>
                      )}
                      <p className="mt-2 text-sm text-gray-600">{diff.explanation}</p>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Recommendations */}
            {result.comparison.recommendations?.length > 0 && (
              <div className="bg-white rounded-xl shadow-sm border p-6 mb-6">
                <h3 className="text-lg font-bold text-blue-900 mb-3">💡 Recommendations</h3>
                <ul className="space-y-2">
                  {result.comparison.recommendations.map((rec, idx) => (
                    <li key={idx} className="flex items-start gap-3 text-gray-700 bg-amber-50 border border-amber-100 rounded-lg p-3">
                      <span className="text-amber-500 mt-0.5 shrink-0">▸</span>
                      <span>{rec}</span>
                    </li>
                  ))}
                </ul>
              </div>
            )}

            <div className="text-center text-xs text-gray-400 py-4 border-t">
              Report generated by ISI Document AI Comparison Engine — PT Ide Solusi Integrasi — Confidential
            </div>
          </div>
        )}
      </div>
    </main>
  );
}
