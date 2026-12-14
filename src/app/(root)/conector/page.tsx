import type { Metadata } from "next";
import { GuiaDoConector } from "@/components/conector/GuiaDoConector";

export const metadata: Metadata = { title: "Skubo na Claude | Skubo" };

export default function PaginaDoConector() {
  return <GuiaDoConector />;
}
