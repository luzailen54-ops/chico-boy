import type { Metadata } from "next";
import "./globals.css";
import "./admin.css";
export const metadata: Metadata = { title: { default: "Chico Boy Barber Supply", template: "%s | Chico Boy" }, description: "Equipos y herramientas profesionales de barbería en República Dominicana." };
export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return <html lang="es"><body>{children}</body></html>;
}
