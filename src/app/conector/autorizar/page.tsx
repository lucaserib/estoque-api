import type { Metadata } from "next";
import { Suspense } from "react";
import { Consentimento } from "@/components/conector/Consentimento";

export const metadata: Metadata = { title: "Conectar à Claude | Skubo", robots: { index: false } };

export default function PaginaDeConsentimento() {
  return (
    <Suspense fallback={null}>
      <Consentimento />
    </Suspense>
  );
}
