import type { Metadata } from "next";
import { SalaDeComando } from "@/components/equipeIa/SalaDeComando";

export const metadata: Metadata = { title: "Sala de comando | Skubo" };

export default function PaginaSalaDeComando() {
  return <SalaDeComando />;
}
