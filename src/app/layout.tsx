import type { Metadata } from "next";
import { ThemeProvider } from "@/components/ThemeProvider";
import { savedFlag } from "@/lib/savedAlbum";
import "@fontsource-variable/archivo/wdth.css";
import "./globals.css";

export const metadata: Metadata = {
  title: "LensVeil · Photo gallery",
  robots: { index: false, follow: false },
  description: "Find your photos with a selfie, browse group shots and edit images locally in your browser.",
};

// Hide the empty start screen before the first paint when saved uploads are about to appear.
const restoring = `try{if(localStorage.getItem("${savedFlag}"))document.documentElement.dataset.restoring=""}catch{}`;

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" suppressHydrationWarning>
      <body>
        <script dangerouslySetInnerHTML={{ __html: restoring }}/>
        <ThemeProvider>{children}</ThemeProvider>
      </body>
    </html>
  );
}
