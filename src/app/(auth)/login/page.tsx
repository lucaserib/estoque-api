import { diasDeTesteDaOferta, fraseDoTeste, ofertaNaEntrada } from "@/components/entrada/diasDeTeste";
import { FormularioDeLogin } from "./FormularioDeLogin";

export default async function LoginPage() {
  const [dias, oferta] = await Promise.all([diasDeTesteDaOferta(), ofertaNaEntrada()]);
  return <FormularioDeLogin fraseDoTeste={fraseDoTeste(dias)} oferta={oferta} />;
}
