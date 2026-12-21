import { Suspense } from "react";
import { Loader2 } from "lucide-react";
import { diasDeTesteDaOferta, fraseDoTeste } from "@/components/entrada/diasDeTeste";
import { FormularioDeCadastro } from "./FormularioDeCadastro";

export default async function Register() {
  const frase = fraseDoTeste(await diasDeTesteDaOferta());
  return (
    <Suspense
      fallback={
        <div className="flex justify-center py-10" data-alinhar="topo">
          <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
        </div>
      }
    >
      <FormularioDeCadastro fraseDoTeste={frase} />
    </Suspense>
  );
}
