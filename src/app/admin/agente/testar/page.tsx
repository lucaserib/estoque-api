"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { ArrowRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { PainelAdmin, chamarAdmin } from "@/components/admin/ui";
import type { testarResposta } from "@/modules/admin/agente";

type Resultado = Awaited<ReturnType<typeof testarResposta>>;
const PAPEIS = ["ADMIN", "COMPRAS", "ESTOQUE", "VENDAS", "LEITURA"];

export default function TestarAgentePage() {
  const [busca, setBusca] = useState("");
  const [contas, setContas] = useState<Array<{ id: string; email: string | null; name: string | null }>>([]);
  const [contaId, setContaId] = useState<string | null>(null);
  const [papel, setPapel] = useState("ADMIN");
  const [perguntaChave, setPerguntaChave] = useState<string | null>(null);
  const [texto, setTexto] = useState("");
  const [resultado, setResultado] = useState<Resultado | null>(null);
  const [carregando, setCarregando] = useState(false);
  const [erro, setErro] = useState<string | null>(null);

  useEffect(() => {
    if (busca.trim().length < 2) return;
    const espera = setTimeout(() => {
      fetch(`/api/admin/agente/contas?busca=${encodeURIComponent(busca)}`)
        .then((r) => (r.ok ? r.json() : { contas: [] }))
        .then((d) => setContas(d.contas));
    }, 300);
    return () => clearTimeout(espera);
  }, [busca]);

  const rodar = useCallback(async (comTexto: boolean) => {
    if (!contaId) return;
    setCarregando(true);
    setErro(null);
    try {
      setResultado(await chamarAdmin<Resultado>("/api/admin/agente/testar", "POST", { contaId, papel, perguntaChave, texto: comTexto ? texto : null }));
    } catch (error) {
      setErro(error instanceof Error ? error.message : "Falhou.");
    } finally {
      setCarregando(false);
    }
  }, [contaId, papel, perguntaChave, texto]);

  const rodarAtual = useRef(rodar);
  useEffect(() => {
    rodarAtual.current = rodar;
  }, [rodar]);

  useEffect(() => {
    if (contaId) rodarAtual.current(false);
  }, [contaId, papel]);

  return (
    <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.2fr)]">
      <PainelAdmin titulo="Conta e papel">
        <div className="space-y-3">
          <Input placeholder="Buscar conta por e-mail ou nome" value={busca} onChange={(e) => setBusca(e.target.value)} />
          {contas.length > 0 && (
            <select value={contaId ?? ""} onChange={(e) => setContaId(e.target.value || null)} className="h-9 w-full rounded-md border border-input bg-background px-2 text-sm" aria-label="Conta">
              <option value="">Escolha a conta</option>
              {contas.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.email} {c.name ? `(${c.name})` : ""}
                </option>
              ))}
            </select>
          )}
          <select value={papel} onChange={(e) => setPapel(e.target.value)} className="h-9 rounded-md border border-input bg-background px-2 text-sm" aria-label="Papel">
            {PAPEIS.map((p) => (
              <option key={p}>{p}</option>
            ))}
          </select>
          {resultado && (
            <div>
              <p className="mb-2 text-sm text-fg2">
                Loja {resultado.percentual}% configurada · {resultado.pendentes} perguntas para este papel
              </p>
              <ul className="max-h-[420px] space-y-1 overflow-y-auto">
                {resultado.fila.map((p) => (
                  <li key={p.chave}>
                    <button
                      type="button"
                      onClick={() => setPerguntaChave(p.chave)}
                      className={`w-full rounded-lg px-2 py-1.5 text-left text-sm hover:bg-muted ${perguntaChave === p.chave || (!perguntaChave && resultado.pergunta?.chave === p.chave) ? "bg-primary/10" : ""}`}
                    >
                      <span className="text-xs text-muted-foreground">{p.titulo}</span>
                      <br />
                      {p.texto}
                    </button>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
      </PainelAdmin>
      <PainelAdmin titulo="Testar uma resposta (nada é gravado)">
        <div className="space-y-3">
          {resultado?.pergunta && (
            <div className="rounded-lg bg-muted p-3 text-sm">
              <p className="text-xs text-muted-foreground">{resultado.pergunta.titulo}</p>
              <p>{resultado.pergunta.texto}</p>
              <p className="mt-1 text-xs text-muted-foreground">Botões: {resultado.pergunta.botoes.map((b) => b.rotulo).join(" · ")}</p>
            </div>
          )}
          <Textarea placeholder="Escreva como o vendedor responderia" value={texto} onChange={(e) => setTexto(e.target.value)} rows={3} aria-label="Resposta de teste" />
          <Button disabled={!contaId || !texto.trim() || carregando} onClick={() => rodar(true)}>
            Ver como seria lido
          </Button>
          {erro && <p className="text-sm text-destructive">{erro}</p>}
          {resultado?.interpretacao && (
            <div className="space-y-2 text-sm" data-testid="resultado-teste">
              <p>
                <strong>{resultado.interpretacao.intencao}</strong> por <strong>{resultado.interpretacao.interpretadoPor}</strong> · confiança{" "}
                {Math.round(resultado.interpretacao.confianca * 100)}%
                {resultado.interpretacao.custoCentavos !== null ? ` · custo estimado R$ ${(resultado.interpretacao.custoCentavos / 100).toFixed(4)}` : ""}
                {resultado.interpretacao.versaoPrompt ? ` · ${resultado.interpretacao.versaoPrompt}` : ""}
              </p>
              <pre className="overflow-x-auto rounded bg-muted p-2 text-xs">{JSON.stringify(resultado.interpretacao.campos, null, 2)}</pre>
              {resultado.interpretacao.formulario && <p className="text-warning-text">Viraria formulário: {resultado.interpretacao.formulario.motivo}</p>}
              {[...resultado.interpretacao.avisos, ...resultado.interpretacao.divergencias, ...resultado.interpretacao.erros].map((a) => (
                <p key={a} className="text-warning-text">
                  {a}
                </p>
              ))}
              {resultado.plano.length > 0 && (
                <div className="rounded-lg border border-primary/30 p-2">
                  <p className="mb-1 text-xs font-semibold uppercase text-primary">Cartão que o cliente veria</p>
                  {resultado.plano.flatMap((item) =>
                    item.linhas.map((linha, i) => (
                      <p key={`${item.titulo}-${i}`} className="flex flex-wrap items-center gap-1">
                        {linha.rotulo}: <span className="text-muted-foreground">{linha.antes}</span> <ArrowRight className="h-3 w-3" /> <strong>{linha.depois}</strong>
                      </p>
                    ))
                  )}
                </div>
              )}
            </div>
          )}
        </div>
      </PainelAdmin>
    </div>
  );
}
