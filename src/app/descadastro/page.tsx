import { Suspense } from "react";
import type { Metadata } from "next";
import { CascaSolta } from "@/components/publico/CascaSolta";
import { PainelDescadastro } from "./PainelDescadastro";

export const metadata: Metadata = { title: "Preferências de e-mail · Skubo", robots: { index: false } };

export default function DescadastroPage() {
  return (
    <CascaSolta>
      <Suspense fallback={null}>
        <PainelDescadastro />
      </Suspense>
    </CascaSolta>
  );
}
