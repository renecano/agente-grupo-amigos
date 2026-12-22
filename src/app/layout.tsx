import type { Metadata, Viewport } from "next";
import type { ReactNode } from "react";
import "@fontsource-variable/bricolage-grotesque";
import "./globals.css";

export const metadata: Metadata = {
  title: "Compa, el agente de tu grupo de amigos",
  description: "Un bot de Telegram con memoria compartida: lleva las cuentas, encuentra la fecha en que todos pueden y recuerda lo que acordaron.",
};
export const viewport: Viewport = { colorScheme: "light dark" };

export default function Layout({ children }: { children: ReactNode }) {
  return (
    <html lang="es-MX">
      <body>{children}</body>
    </html>
  );
}
