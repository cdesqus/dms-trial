import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Document Comparison Engine — ISI",
  description: "Enterprise Document AI Comparison Engine by PT Ide Solusi Integrasi",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body className="antialiased">{children}</body>
    </html>
  );
}
