import "./globals.css";

export const metadata = {
  title: "AKFD Tally ERP Suite",
  description: "Easy Tally Prime integration for PO, PI, Stock, BOM, Costing, and OCR Invoices",
};

export default function RootLayout({ children }) {
  return (
    <html lang="en">
      <body className="antialiased">{children}</body>
    </html>
  );
}
