import type { EstadoAgente } from "@/modules/equipeIa/sala";

export const TEXTO_DO_ESTADO: Record<EstadoAgente, string> = {
  TRABALHANDO: "trabalhando",
  ESPERANDO: "esperando você",
  LIVRE: "livre",
  DESLIGADO: "desligado",
  ERRO: "com erro",
  PAUSADO: "em pausa",
  FORA_DO_PLANO: "fora do plano",
};

export function FormaDoEstado({ estado, className }: { estado: EstadoAgente; className?: string }) {
  const props = { width: 10, height: 10, viewBox: "0 0 10 10", "aria-hidden": true as const, className };
  if (estado === "TRABALHANDO") return <svg {...props}><circle cx="5" cy="5" r="4.5" fill="#14B88C" /></svg>;
  if (estado === "ESPERANDO") return <svg {...props}><polygon points="5,0 10,5 5,10 0,5" fill="#F5A524" /></svg>;
  if (estado === "ERRO") return <svg {...props}><polygon points="5,0.5 9.8,9.5 0.2,9.5" fill="#D93A5B" /></svg>;
  if (estado === "PAUSADO") return <svg {...props}><rect x="1" y="1" width="3" height="8" fill="#8B85A8" /><rect x="6" y="1" width="3" height="8" fill="#8B85A8" /></svg>;
  if (estado === "FORA_DO_PLANO") return <svg {...props}><rect x="2" y="4.5" width="6" height="5" rx="1" fill="#8B85A8" /><path d="M3.4 4.6V3.4a1.6 1.6 0 0 1 3.2 0v1.2" fill="none" stroke="#8B85A8" strokeWidth="1.2" /></svg>;
  if (estado === "DESLIGADO") return <svg {...props}><rect x="1" y="4" width="8" height="2" fill="#8B85A8" /></svg>;
  return <svg {...props}><circle cx="5" cy="5" r="3.8" fill="none" stroke="#8B85A8" strokeWidth="1.6" /></svg>;
}
