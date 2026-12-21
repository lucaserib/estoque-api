"use client";

import { useEffect, useId, useMemo, useState } from "react";
import { SelectNativo } from "@/components/ui/native-select";
import { Search } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";
import type { CampoFormulario } from "@/modules/agente/tipos";
import type { FormularioPergunta as Formulario } from "./useConversaKubo";

interface Props {
  formulario: Formulario;
  tipoPergunta: string;
  carregando: boolean;
  aoEnviar: (campos: Record<string, unknown>) => void;
  aoPular: () => void;
}

function paraTexto(campo: CampoFormulario, valor: unknown): string {
  if (valor === null || valor === undefined) return "";
  if (campo.tipo === "dinheiro" && typeof valor === "number") return (valor / 100).toFixed(2).replace(".", ",");
  if (campo.tipo === "percentual" && typeof valor === "number") return String(Math.round(valor * 10000) / 100).replace(".", ",");
  return String(valor);
}

function deTexto(campo: CampoFormulario, texto: string): unknown {
  const limpo = texto.trim();
  if (limpo === "") return undefined;
  if (campo.tipo === "dinheiro") {
    const numero = Number(limpo.replace(/[^\d,.-]/g, "").replace(/\.(?=\d{3}(\D|$))/g, "").replace(",", "."));
    return Number.isFinite(numero) ? Math.round(numero * 100) : limpo;
  }
  if (campo.tipo === "percentual") {
    const numero = Number(limpo.replace("%", "").replace(",", "."));
    return Number.isFinite(numero) ? Math.round(numero * 100) / 10000 : limpo;
  }
  if (campo.tipo === "dias" || campo.tipo === "inteiro") {
    const numero = Number(limpo);
    return Number.isInteger(numero) ? numero : limpo;
  }
  if (campo.tipo === "ean") return limpo.replace(/\D/g, "");
  return limpo;
}

function useFornecedores(ativo: boolean) {
  const [nomes, setNomes] = useState<string[]>([]);
  useEffect(() => {
    if (!ativo) return;
    fetch("/api/fornecedores")
      .then((r) => (r.ok ? r.json() : []))
      .then((lista: Array<{ nome: string }>) => setNomes(lista.map((f) => f.nome).slice(0, 200)))
      .catch(() => setNomes([]));
  }, [ativo]);
  return nomes;
}

function CampoProduto({ id, valor, aoMudar }: { id: string; valor: string; aoMudar: (id: string, rotulo: string) => void }) {
  const [busca, setBusca] = useState("");
  const [itens, setItens] = useState<Array<{ id: string; nome: string; sku: string }>>([]);
  const [escolhido, setEscolhido] = useState<string | null>(null);
  useEffect(() => {
    if (busca.trim().length < 2) {
      setItens([]);
      return;
    }
    const controle = new AbortController();
    const espera = setTimeout(() => {
      fetch(`/api/produtos/lista?q=${encodeURIComponent(busca.trim())}&porPagina=6&tipo=todos`, { signal: controle.signal })
        .then((r) => (r.ok ? r.json() : { itens: [] }))
        .then((dados: { itens?: Array<{ id: string; nome: string; sku: string }> }) => setItens(dados.itens ?? []))
        .catch(() => undefined);
    }, 250);
    return () => {
      clearTimeout(espera);
      controle.abort();
    };
  }, [busca]);
  return (
    <div className="space-y-1.5">
      <div className="flex items-center gap-2 rounded-md border border-input bg-background px-2">
        <Search className="h-4 w-4 text-muted-foreground" />
        <input
          id={id}
          className="h-10 w-full bg-transparent text-base outline-none sm:text-sm"
          placeholder="Busque pelo nome ou SKU"
          value={busca}
          onChange={(e) => setBusca(e.target.value)}
        />
      </div>
      {escolhido && valor && <p className="text-xs text-muted-foreground">Escolhido: {escolhido}</p>}
      {itens.length > 0 && (
        <ul className="max-h-40 overflow-y-auto rounded-md border border-border">
          {itens.map((item) => (
            <li key={item.id}>
              <button
                type="button"
                className={cn("w-full px-3 py-2 text-left text-sm hover:bg-muted", valor === item.id && "bg-primary/10 font-medium")}
                onClick={() => {
                  setEscolhido(`${item.nome} (${item.sku})`);
                  aoMudar(item.id, item.nome);
                }}
              >
                {item.nome} <span className="text-muted-foreground">({item.sku})</span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

export function FormularioPergunta({ formulario, tipoPergunta, carregando, aoEnviar, aoPular }: Props) {
  const prefixo = useId();
  const despesas = tipoPergunta === "despesas-fixas";
  const valoresIniciais = useMemo(() => {
    const base: Record<string, string> = {};
    const fonte = despesas && Array.isArray(formulario.valores.despesas) ? (formulario.valores.despesas as Array<Record<string, unknown>>)[0] ?? {} : formulario.valores;
    for (const campo of formulario.campos) {
      if (campo.tipo === "lista-produtos") continue;
      const valor = campo.tipo === "fornecedor" ? fonte.fornecedorNome ?? fonte[campo.nome] : fonte[campo.nome];
      base[campo.nome] = paraTexto(campo, valor);
    }
    return base;
  }, [formulario, despesas]);
  const [textos, setTextos] = useState<Record<string, string>>(valoresIniciais);
  const listaInicial = formulario.campos.find((c) => c.tipo === "lista-produtos");
  const [selecionados, setSelecionados] = useState<Set<string>>(
    new Set(
      Array.isArray(formulario.valores.produtoIds)
        ? (formulario.valores.produtoIds as string[])
        : (listaInicial?.opcoes ?? []).map((o) => o.valor)
    )
  );
  const fornecedores = useFornecedores(formulario.campos.some((c) => c.tipo === "fornecedor"));

  useEffect(() => setTextos(valoresIniciais), [valoresIniciais]);

  const enviar = () => {
    const campos: Record<string, unknown> = {};
    for (const campo of formulario.campos) {
      if (campo.tipo === "lista-produtos") {
        campos[campo.nome] = [...selecionados];
        continue;
      }
      const valor = deTexto(campo, textos[campo.nome] ?? "");
      if (valor === undefined) continue;
      campos[campo.tipo === "fornecedor" ? "fornecedorNome" : campo.nome] = valor;
    }
    aoEnviar(despesas ? { despesas: [{ descricao: campos.descricao, valorCentavos: campos.valorCentavos }] } : campos);
  };

  return (
    <form
      className="space-y-3 rounded-card border border-border bg-card p-3 sm:p-4"
      onSubmit={(e) => {
        e.preventDefault();
        enviar();
      }}
      aria-label="Formulário da pergunta"
    >
      <p className="text-sm text-fg2">{formulario.motivo}</p>
      {formulario.erros.length > 0 && (
        <p className="text-sm text-destructive" role="alert">
          {formulario.erros[0]}
        </p>
      )}
      {formulario.campos.map((campo) => {
        const id = `${prefixo}-${campo.nome}`;
        const faltando = formulario.faltando.includes(campo.nome);
        return (
          <div key={campo.nome} className="space-y-1">
            <label htmlFor={id} className={cn("text-sm font-medium", faltando && "text-destructive")}>
              {campo.rotulo}
              {campo.obrigatorio ? "" : " (opcional)"}
            </label>
            {campo.tipo === "lista-produtos" ? (
              <div className="max-h-44 space-y-1 overflow-y-auto rounded-md border border-border p-2">
                {(campo.opcoes ?? []).map((opcao) => (
                  <label key={opcao.valor} className="flex cursor-pointer items-center gap-2 text-sm">
                    <input
                      type="checkbox"
                      checked={selecionados.has(opcao.valor)}
                      onChange={(e) =>
                        setSelecionados((atual) => {
                          const novo = new Set(atual);
                          if (e.target.checked) novo.add(opcao.valor);
                          else novo.delete(opcao.valor);
                          return novo;
                        })
                      }
                    />
                    {opcao.rotulo}
                  </label>
                ))}
              </div>
            ) : campo.tipo === "produto" ? (
              <CampoProduto id={id} valor={textos[campo.nome] ?? ""} aoMudar={(valor) => setTextos((t) => ({ ...t, [campo.nome]: valor }))} />
            ) : campo.opcoes && campo.opcoes.length > 0 ? (
              <SelectNativo altura="lg"
                id={id}
                className="w-full sm:text-sm"
                value={textos[campo.nome] ?? ""}
                onChange={(e) => setTextos((t) => ({ ...t, [campo.nome]: e.target.value }))}
              >
                <option value="">Escolha</option>
                {campo.opcoes.map((opcao) => (
                  <option key={opcao.valor} value={opcao.valor}>
                    {opcao.rotulo}
                  </option>
                ))}
              </SelectNativo>
            ) : (
              <div className="flex items-center gap-2">
                {campo.tipo === "dinheiro" && <span className="text-sm text-muted-foreground">R$</span>}
                <Input
                  id={id}
                  inputMode={["dinheiro", "percentual"].includes(campo.tipo) ? "decimal" : ["dias", "inteiro", "ean"].includes(campo.tipo) ? "numeric" : "text"}
                  list={campo.tipo === "fornecedor" ? `${id}-lista` : undefined}
                  value={textos[campo.nome] ?? ""}
                  onChange={(e) => setTextos((t) => ({ ...t, [campo.nome]: e.target.value }))}
                  className="h-10 text-base sm:text-sm"
                  aria-invalid={faltando}
                />
                {campo.tipo === "percentual" && <span className="text-sm text-muted-foreground">%</span>}
                {campo.tipo === "dias" && <span className="text-sm text-muted-foreground">dias</span>}
                {campo.tipo === "fornecedor" && (
                  <datalist id={`${id}-lista`}>
                    {fornecedores.map((nome) => (
                      <option key={nome} value={nome} />
                    ))}
                  </datalist>
                )}
              </div>
            )}
            {campo.ajuda && <p className="text-xs text-muted-foreground">{campo.ajuda}</p>}
          </div>
        );
      })}
      <div className="flex flex-wrap gap-2">
        <Button type="submit" disabled={carregando} className="min-h-10">
          Continuar
        </Button>
        <Button type="button" variant="ghost" onClick={aoPular} disabled={carregando} className="min-h-10">
          Pular por agora
        </Button>
      </div>
    </form>
  );
}
