import type { Metadata } from "next";
import { Reuniao } from "@/components/equipeIa/Reuniao";

export const metadata: Metadata = { title: "Reunião da semana | Skubo" };

export default function PaginaReuniao() {
  return <Reuniao />;
}
