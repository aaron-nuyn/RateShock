import type { Metadata, Viewport } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "RateShock — See what Canadians are really paying.",
  description: "See what Canadians are really paying for insurance. Explore a live map of renewal experiences across Canada.",
  openGraph: {
    title: "RateShock",
    description: "See what Canadians are really paying for insurance. Explore a live map of renewal experiences across Canada.",
    siteName: "RateShock",
    locale: "en_CA",
    type: "website",
  },
  twitter: {
    card: "summary_large_image",
    title: "RateShock",
    description: "See what Canadians are really paying for insurance.",
  },
  icons: {
    icon: "/favicon.svg",
  },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  maximumScale: 1,
  userScalable: false,
  viewportFit: "cover",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" className="h-full">
      <body className="h-full">
        <a href="#main-content" className="skip-to-content">
          Skip to content
        </a>
        {children}
      </body>
    </html>
  );
}
