"use client";

import { useState } from "react";
import { Loader2, Play } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { StatusPill } from "@/components/ui/status-pill";
import { PainelAdmin, TabelaAdmin } from "@/components/admin/ui";
import type { opcoesDeTeste, testarRespostaDaNina } from "@/modules/admin/equipeIa/testar";
import { reais, useAdminJson } from "./comum";

type Opcoes = Awaited<ReturnType<typeof opcoesDeTeste>>;
type Resultado = Awaited<ReturnType<typeof testarRespostaDaNina>>;

const classeSelect = "h-10 w-full rounded-lg border border-border bg-card px-2 text-sm text-foreground";

export function TestarEquipe() {
  const [busca, setBusca] = useState("");
  const [termo, setTermo] = useState("");
  const [contaId, setContaId] = useState("");
  const [mlItemId, setMlItemId] = useState("");
  const [pergunta, setPergunta] = useState("");
  const [rodando, setRodando] = useState(false);
  const [resultado, setResultado] = useState<Resultado | null>(null);
  const [falha, setFalha] = useState<string | null>(null);
  const url = `/api/admin/equipe-ia/testar?${new URLSearchParams({ ...(termo ? { q: termo } : {}), ...(contaId ? { conta: contaId } : {}) }).toString()}`;
  const { dados } = useAdminJson<Opcoes>(url);

  const testar = async () => {
    setRodando(true);
    setFalha(null);
    setResultado(null);
    try {
      const resposta = await fetch("/api/admin/equipe-ia/testar", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ contaId, mlItemId, pergunta }) });
      const corpo = await resposta.json().catch(() => null);
      if (!resposta.ok) throw new Error(corpo?.error ?? "O teste não rodou.");
      setResultado(corpo as Resultado);
    } catch (error) {
      setFalha(error instanceof Error ? error.message : "O teste não rodou.");
    } finally {
      setRodando(false);
    }
  };

  return (
    <div className="grid gap-5 xl:grid-cols-[minmax(0,420px)_1fr]">
      <PainelAdmin titulo="Pergunta de teste">
        <div className="space-y-4">
          <form
            className="space-y-1.5"
            onSubmit={(e) => {
              e.preventDefault();
              setTermo(busca.trim());
            }}
          >
            <Label htmlFor="busca-conta">Buscar loja com Mercado Livre</Label>
            <Input id="busca-conta" placeholder="Loja ou e-mail, Enter para buscar" value={busca} onChange={(e) => setBusca(e.target.value)} />
          </form>
          <div className="space-y-1.5">
            <Label htmlFor="conta-teste">Conta</Label>
            <select
              id="conta-teste"
              className={classeSelect}
              value={contaId}
              onChange={(e) => {
                setContaId(e.target.value);
                setMlItemId("");
              }}
            >
              <option value="">Escolha a conta</option>
              {dados?.contas.map((c) => (
                <option key={c.contaId} value={c.contaId}>
                  {c.loja} ({c.email})
                </option>
              ))}
            </select>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="anuncio-teste">Anúncio</Label>
            <select id="anuncio-teste" className={classeSelect} value={mlItemId} onChange={(e) => setMlItemId(e.target.value)} disabled={!contaId}>
              <option value="">{contaId ? "Escolha o anúncio" : "Escolha a conta antes"}</option>
              {dados?.anuncios.map((a) => (
                <option key={a.mlItemId} value={a.mlItemId}>
                  {a.mlTitle} ({a.mlItemId}, {a.mlStatus}, estoque {a.mlAvailableQuantity})
                </option>
              ))}
            </select>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="pergunta-teste">Pergunta do comprador</Label>
            <Textarea id="pergunta-teste" rows={3} maxLength={1000} placeholder="Ex.: Serve no modelo 2019? Tem pronta entrega?" value={pergunta} onChange={(e) => setPergunta(e.target.value)} />
          </div>
          <Button className="w-full" onClick={testar} disabled={rodando || !contaId || !mlItemId || pergunta.trim().length < 2}>
            {rodando ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Play className="mr-2 h-4 w-4" />} Rodar a Nina
          </Button>
          <p className="text-xs text-muted-foreground">Roda o mesmo caminho da Nina: regra da loja, modelo e conferências. Nada vai ao Mercado Livre e nenhum crédito sai da loja. O custo de IA fica no admin, como teste.</p>
        </div>
      </PainelAdmin>

      <div className="space-y-5">
        {falha && <p className="rounded-xl bg-destructive/[0.08] p-3 text-sm text-destructive-text">{falha}</p>}
        {!resultado && !falha && (
          <PainelAdmin titulo="Resultado">
            <p className="py-10 text-center text-sm text-muted-foreground">Escolha a conta, o anúncio e escreva a pergunta.</p>
          </PainelAdmin>
        )}
        {resultado && (
          <>
            <PainelAdmin
              titulo="Resposta"
              acao={
                resultado.precisaPessoa ? <StatusPill tone="warning">Iria para a pessoa</StatusPill> : <StatusPill tone="success">Pronta para aprovar</StatusPill>
              }
            >
              <p className="whitespace-pre-wrap rounded-xl bg-muted p-3 text-sm text-foreground">{resultado.resposta || "Sem resposta: ficaria para a pessoa responder."}</p>
              {resultado.motivoPessoa && <p className="mt-2 text-sm text-warning-text">{resultado.motivoPessoa}</p>}
              <dl className="mt-4 grid gap-3 text-sm sm:grid-cols-4">
                <div>
                  <dt className="text-xs text-muted-foreground">Classe</dt>
                  <dd>{resultado.classe.toLowerCase().replace(/_/g, " ")}</dd>
                </div>
                <div>
                  <dt className="text-xs text-muted-foreground">Origem</dt>
                  <dd>{resultado.regra ? `regra (${resultado.regra})` : resultado.usouIa ? (resultado.escalou ? "rápido e reescrita no principal" : `modelo ${resultado.modeloInicial === "PRINCIPAL" ? "principal" : "rápido"}`) : "sem IA"}</dd>
                </div>
                <div>
                  <dt className="text-xs text-muted-foreground">Tamanho</dt>
                  <dd>{resultado.resposta.length} de 2.000</dd>
                </div>
                <div>
                  <dt className="text-xs text-muted-foreground">Custo do teste</dt>
                  <dd>{reais(resultado.custoTotalCentavos)}</dd>
                </div>
              </dl>
            </PainelAdmin>

            <PainelAdmin titulo="Chamadas ao modelo">
              <TabelaAdmin
                colunas={[{ titulo: "Tarefa" }, { titulo: "Nível" }, { titulo: "Modelo" }, { titulo: "Tokens", alinhar: "direita" }, { titulo: "Custo", alinhar: "direita" }, { titulo: "Resultado" }]}
                linhas={resultado.chamadas.map((c) => [
                  c.recurso === "EQUIPE_RESPOSTA" ? "Rascunho" : c.recurso === "EQUIPE_CONFERENCIA" ? "Conferência" : c.recurso,
                  c.nivel === "PRINCIPAL" ? "Principal" : "Rápido",
                  c.modelo ?? "-",
                  `${c.tokensEntrada.toLocaleString("pt-BR")} + ${c.tokensSaida.toLocaleString("pt-BR")}`,
                  reais(c.custoCentavos),
                  c.ok ? <StatusPill key="s" tone="success">ok</StatusPill> : <StatusPill key="s" tone="critical">{c.motivo?.toLowerCase()}</StatusPill>,
                ])}
                vazio="Nenhuma chamada: a regra da loja ou o código resolveu sem IA."
              />
            </PainelAdmin>

            <div className="grid gap-5 lg:grid-cols-2">
              <PainelAdmin titulo="Conferências">
                <ul className="space-y-1 text-sm">
                  <li>
                    <strong>Por código:</strong> {resultado.conferenciaPorCodigo.length === 0 ? "passou" : resultado.conferenciaPorCodigo.join("; ")}
                  </li>
                  <li>
                    <strong>Do agente:</strong> {resultado.conferencia.length === 0 ? "sem problemas" : resultado.conferencia.join("; ")}
                  </li>
                  {resultado.fatosUsados.length > 0 && (
                    <li>
                      <strong>Fatos usados:</strong> {resultado.fatosUsados.join("; ")}
                    </li>
                  )}
                </ul>
              </PainelAdmin>
              <PainelAdmin titulo="Contexto que a Nina leu">
                <ul className="space-y-1 text-sm">
                  <li>
                    <strong>Anúncio:</strong> {resultado.contexto.anuncio.titulo}
                  </li>
                  <li>
                    {resultado.contexto.anuncio.atributos} atributo(s), {resultado.contexto.anuncio.variacoes} variação(ões), descrição {resultado.contexto.anuncio.temDescricao ? "sim" : "não"}, estoque vendável{" "}
                    {resultado.contexto.anuncio.estoqueVendavel}, frete grátis {resultado.contexto.anuncio.frete.gratis ? "sim" : "não"}
                    {resultado.contexto.anuncio.garantia ? `, garantia: ${resultado.contexto.anuncio.garantia}` : ""}
                  </li>
                  <li>{resultado.contexto.respondidasParecidas} pergunta(s) parecida(s) já respondida(s), {resultado.contexto.modelosDeTexto} modelo(s) de texto da loja</li>
                  <li>
                    <strong>Tom:</strong> {resultado.contexto.tom.toLowerCase()}
                  </li>
                  {resultado.contexto.regrasLoja && (
                    <li>
                      <strong>Regras da loja:</strong> {resultado.contexto.regrasLoja}
                    </li>
                  )}
                  {resultado.contexto.aprendizados.length > 0 && (
                    <li>
                      <strong>Aprendizados:</strong> {resultado.contexto.aprendizados.join("; ")}
                    </li>
                  )}
                </ul>
              </PainelAdmin>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
