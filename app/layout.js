import "./globals.css";
import "./typographie.css";
import { ThemeProvider } from "../components/ThemeProvider";
import AuthGate from "../components/AuthGate";

export const metadata = {
  title: "BELIEFX — Trading Journal",
  description: "Journal de trading professionnel",
  manifest: "/manifest.json",
};

export default function RootLayout({ children }) {
  return (
    <html lang="fr">
      <head>
        <link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700&display=swap" />
      </head>
      <body>
        <ThemeProvider>
          <AuthGate>{children}</AuthGate>
        </ThemeProvider>
      </body>
    </html>
  );
}
