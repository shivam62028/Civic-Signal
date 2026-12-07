import type { Metadata } from "next";
import "./globals.css";
import "leaflet/dist/leaflet.css";

export const metadata: Metadata = {
  title: "Civic Signal | City service reports",
  description: "Residents report neighbourhood issues; workers review and resolve city service requests.",
  icons: {
    icon: "/civic-favicon.png",
    shortcut: "/civic-favicon.png",
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body className="antialiased">{children}</body>
    </html>
  );
}
