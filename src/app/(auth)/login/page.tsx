import { diasDeTesteDaOferta, fraseDoTeste } from "@/components/entrada/diasDeTeste";
import { FormularioDeLogin } from "./FormularioDeLogin";

export default async function LoginPage() {
  return <FormularioDeLogin fraseDoTeste={fraseDoTeste(await diasDeTesteDaOferta())} />;
}
