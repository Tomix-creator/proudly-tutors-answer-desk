import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Proudly Tutors — Role-Aware Answer Desk",
  description:
    "Authorization inside retrieval: PostgreSQL + pgvector RBAC answer desk for Proudly Tutors.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body className="pt-body">{children}</body>
    </html>
  );
}
