import { Suspense } from "react";
import type { Metadata } from "next";
import { CascaSolta } from "@/components/publico/CascaSolta";
import { RespostaCancelamento } from "./RespostaCancelamento";

export const metadata: Metadata = { title: "Por que cancelou? · Skubo", robots: { index: false } };

export default function PesquisaCancelamentoPage() {
  return (
    <CascaSolta>
      <Suspense fallback={null}>
        <RespostaCancelamento />
      </Suspense>
    </CascaSolta>
  );
}
