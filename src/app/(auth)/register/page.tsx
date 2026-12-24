import { Suspense } from "react";
import { Loader2 } from "lucide-react";
import { avisoDoCartaoDaOferta, diasDeTesteDaOferta, fraseDoTeste, ofertaNaEntrada } from "@/components/entrada/diasDeTeste";
import { FormularioDeCadastro } from "./FormularioDeCadastro";

export default async function Register() {
  const [dias, oferta, avisoDoCartao] = await Promise.all([diasDeTesteDaOferta(), ofertaNaEntrada(), avisoDoCartaoDaOferta()]);
  const frase = fraseDoTeste(dias);
  return (
    <Suspense
      fallback={
        <div className="flex justify-center py-10" data-alinhar="topo">
          <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
        </div>
      }
    >
      <FormularioDeCadastro fraseDoTeste={frase} oferta={oferta} avisoDoCartao={avisoDoCartao} />
    </Suspense>
  );
}
