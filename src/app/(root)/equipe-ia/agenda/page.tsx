import type { Metadata } from "next";
import { Agenda } from "@/components/equipeIa/Agenda";

export const metadata: Metadata = { title: "Agenda da equipe | Skubo" };

export default function PaginaAgenda() {
  return <Agenda />;
}
