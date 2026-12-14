import type { Metadata, Viewport } from "next";
import AviatorStudioGame from "./Components/AviatorStudioGame";

export const viewport: Viewport = { width: "device-width", initialScale: 1, maximumScale: 1, userScalable: false, viewportFit: "cover" };
export const metadata: Metadata = {
  title: "Aviator Studio",
  description: "Aviator Studio server-authoritative crash game.",
};
export default function AviatorStudioPage() { return <AviatorStudioGame />; }
