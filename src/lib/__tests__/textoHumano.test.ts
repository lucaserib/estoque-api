import fs from "node:fs";
import path from "node:path";
import ts from "typescript";
import { describe, expect, it } from "vitest";
import { FRASES_PROIBIDAS, REGRA_TEXTO_HUMANO, contemTextoDeIa, criarFiltroDeTextoHumano, humanizarTexto } from "../textoHumano";

const RAIZ = path.resolve(__dirname, "..", "..", "..");

const EXEMPLOS = [
  "Claro! A margem caiu — o frete subiu.",
  "Ótima pergunta! Vamos mergulhar nos números da sua jornada.",
  "Em resumo, a loja vendeu 10–20 unidades por dia — Isso é robusto.",
  "É importante notar que o custo mudou. Espero ter ajudado!",
  "Se precisar, não hesite em chamar a equipe. Sinta-se à vontade para perguntar.",
  "Aqui está o resumo:\n\n— item um\n— item dois\n\nFico feliz em ajudar 😊😊",
  "Vamos desbloquear e potencializar suas vendas e alavancar o Full -- sem pressa.",
  "Isso vai ajudar, com certeza! Veja a tabela:\n\n| a | b |\n|---|---|\n| 1 | 2 |",
  "**Resumo**\n\nvale ressaltar que o estoque acabou. Texto final",
  "Como uma IA, não tenho opinião. Aqui está: os dados.",
  "O custo é R$ 1.234,56 e o link é [Reposição](/reposicao). Confira em skubo.com.br.",
];

function emPedacos(texto: string, tamanho: number): string {
  let emitido = "";
  const filtro = criarFiltroDeTextoHumano((trecho) => {
    emitido += trecho;
  });
  for (let i = 0; i < texto.length; i += tamanho) filtro.adicionar(texto.slice(i, i + tamanho));
  filtro.terminar();
  return emitido.trim();
}

describe("humanizarTexto", () => {
  it("troca travessão por vírgula ou ponto conforme a frase seguinte", () => {
    expect(humanizarTexto("A margem caiu — o frete subiu.")).toBe("A margem caiu, o frete subiu.");
    expect(humanizarTexto("A margem caiu — O frete subiu.")).toBe("A margem caiu. O frete subiu.");
    expect(humanizarTexto("Pronto. — Agora confira.")).toBe("Pronto. Agora confira.");
    expect(humanizarTexto("custo–margem")).toBe("custo, margem");
  });

  it("intervalo de números vira 'a' e travessão no começo da linha vira item de lista", () => {
    expect(humanizarTexto("Entre 10–20 dias")).toBe("Entre 10 a 20 dias");
    expect(humanizarTexto("Itens:\n— copo\n— tampa")).toBe("Itens:\n- copo\n- tampa");
  });

  it("tira ' -- ' e emoji repetido", () => {
    expect(humanizarTexto("Feito -- pode seguir 🎉🎉🎉")).toBe("Feito, pode seguir 🎉");
  });

  it("corta aberturas e despedidas de IA", () => {
    expect(humanizarTexto("Claro! O estoque acabou.")).toBe("O estoque acabou.");
    expect(humanizarTexto("Ótima pergunta! O estoque acabou.")).toBe("O estoque acabou.");
    expect(humanizarTexto("Com certeza, o estoque acabou.")).toBe("O estoque acabou.");
    expect(humanizarTexto("O estoque acabou. Espero ter ajudado!")).toBe("O estoque acabou.");
    expect(humanizarTexto("O estoque acabou. Fico feliz em ajudar.")).toBe("O estoque acabou.");
    expect(humanizarTexto("Como uma IA, não tenho opinião.")).toBe("Não tenho opinião.");
  });

  it("troca expressões batidas mantendo a maiúscula", () => {
    expect(humanizarTexto("Em resumo, a loja vendeu bem.")).toBe("A loja vendeu bem.");
    expect(humanizarTexto("É importante notar que o frete subiu.")).toBe("O frete subiu.");
    expect(humanizarTexto("Não hesite em chamar a equipe.")).toBe("Pode chamar a equipe.");
    expect(humanizarTexto("Sinta-se à vontade para perguntar.")).toBe("Pode perguntar.");
    expect(humanizarTexto("Isso vai potencializar e alavancar as vendas.")).toBe("Isso vai aumentar e aumentar as vendas.");
    expect(humanizarTexto("Um processo robusto ajuda a desbloquear o caixa.")).toBe("Um processo sólido ajuda a liberar o caixa.");
    expect(humanizarTexto("Aqui está o resumo da semana.")).toBe("Segue o resumo da semana.");
    expect(humanizarTexto("Jornada de compra")).toBe("Trajetória de compra");
  });

  it("só põe maiúscula quando cortou o começo da frase e nunca em nome como iPhone", () => {
    expect(humanizarTexto("iPhone vendeu 30 unidades.")).toBe("iPhone vendeu 30 unidades.");
    expect(humanizarTexto("Claro, iPhone vendeu 30.")).toBe("iPhone vendeu 30.");
    expect(humanizarTexto("Claro, a loja vendeu 30.")).toBe("A loja vendeu 30.");
    expect(humanizarTexto("porque o frete subiu")).toBe("porque o frete subiu");
  });

  it("não mexe em texto que já está limpo", () => {
    const limpo = "O custo é R$ 1.234,56. Confira em [Reposição](/reposicao).\n\n| a | b |\n|---|---|\n| 1 | 2 |";
    expect(humanizarTexto(limpo)).toBe(limpo);
  });

  it("é idempotente e não deixa nada proibido nos exemplos", () => {
    for (const exemplo of EXEMPLOS) {
      const limpo = humanizarTexto(exemplo);
      expect(humanizarTexto(limpo)).toBe(limpo);
      expect(contemTextoDeIa(limpo)).toEqual([]);
    }
  });
});

describe("filtro em streaming", () => {
  it("mostra o mesmo texto que a limpeza do texto inteiro, em qualquer tamanho de pedaço", () => {
    for (const exemplo of EXEMPLOS) {
      const inteiro = humanizarTexto(exemplo);
      for (const tamanho of [1, 2, 3, 5, 8, 13]) expect(emPedacos(exemplo, tamanho)).toBe(inteiro);
    }
  });

  it("segura a frase incompleta e solta quando a IA pausa para consultar dados", () => {
    const emitidos: string[] = [];
    const filtro = criarFiltroDeTextoHumano((trecho) => emitidos.push(trecho));
    filtro.adicionar("Claro! Vou olhar as vendas");
    expect(emitidos.join("")).toBe("");
    filtro.adicionar(".\n\n");
    filtro.liberar();
    expect(emitidos).toEqual(["Vou olhar as vendas.\n\n"]);
    filtro.adicionar("A margem caiu — o frete subiu.");
    expect(filtro.terminar()).toBe("Vou olhar as vendas.\n\nA margem caiu, o frete subiu.");
  });
});

describe("contemTextoDeIa", () => {
  it("acha travessão, ' -- ' e expressões, inclusive flexionadas", () => {
    expect(contemTextoDeIa("Pronto — feito")).toContain("travessão");
    expect(contemTextoDeIa("10–20")).toContain("travessão");
    expect(contemTextoDeIa("feito -- pronto")).toContain("--");
    expect(contemTextoDeIa("Nas jornadas de compra")).toContain("jornada");
    expect(contemTextoDeIa("Desbloqueie a conta")).toContain("desbloquear");
    expect(contemTextoDeIa("Claro! Vamos lá")).toContain("Claro!");
    expect(contemTextoDeIa("Ficou claro para todos")).toEqual([]);
    expect(contemTextoDeIa("Sem jornal hoje")).toEqual([]);
  });

  it("a regra dos prompts cita cada expressão proibida", () => {
    for (const frase of FRASES_PROIBIDAS) expect(REGRA_TEXTO_HUMANO).toContain(`"${frase}"`);
  });
});

const EXCECOES: Record<string, string> = {
  "src/lib/textoHumano.ts": "define a lista de expressões proibidas",
};

const MARKDOWN_VISIVEL = ["docs/MANUAL-DO-USUARIO.md", "docs/ajuda/perguntas-frequentes.md"];
const OUTROS_ARQUIVOS = ["prisma/seed.ts"];

function arquivosDoCodigo(pasta: string): string[] {
  return fs.readdirSync(pasta, { withFileTypes: true }).flatMap((entrada) => {
    const caminho = path.join(pasta, entrada.name);
    if (entrada.isDirectory()) return entrada.name === "__tests__" || entrada.name === "test" ? [] : arquivosDoCodigo(caminho);
    if (!/\.(ts|tsx)$/.test(entrada.name) || /\.(test|d)\.tsx?$/.test(entrada.name)) return [];
    return [caminho];
  });
}

const PARECE_CHAVE = /^[a-z0-9_:./#?=&-]*$/;

function problemasDoTrecho(bruto: string, valor: string): string[] {
  const achados: string[] = [];
  if (/[—–]/.test(bruto)) achados.push("travessão");
  if (/\s--\s/.test(bruto)) achados.push("--");
  if (!PARECE_CHAVE.test(valor)) achados.push(...contemTextoDeIa(valor).filter((a) => a !== "travessão" && a !== "--"));
  return achados;
}

function varrerCodigo(relativo: string): string[] {
  const conteudo = fs.readFileSync(path.join(RAIZ, relativo), "utf8");
  const fonte = ts.createSourceFile(relativo, conteudo, ts.ScriptTarget.Latest, true, relativo.endsWith(".tsx") ? ts.ScriptKind.TSX : ts.ScriptKind.TS);
  const violacoes: string[] = [];
  const visitar = (no: ts.Node) => {
    if (ts.isImportDeclaration(no) || ts.isExportDeclaration(no)) return;
    let bruto: string | null = null;
    let valor = "";
    if (ts.isStringLiteral(no) || ts.isNoSubstitutionTemplateLiteral(no) || ts.isTemplateHead(no) || ts.isTemplateMiddle(no) || ts.isTemplateTail(no)) {
      bruto = no.getText(fonte);
      valor = no.text;
    } else if (ts.isJsxText(no)) {
      bruto = no.getText(fonte);
      valor = no.text;
    }
    if (bruto !== null) {
      const achados = problemasDoTrecho(bruto, valor);
      if (achados.length > 0) {
        const { line } = fonte.getLineAndCharacterOfPosition(no.getStart(fonte));
        violacoes.push(`${relativo}:${line + 1} [${achados.join(", ")}] ${bruto.trim().slice(0, 90)}`);
      }
    }
    ts.forEachChild(no, visitar);
  };
  visitar(fonte);
  return violacoes;
}

function varrerMarkdown(relativo: string): string[] {
  return fs
    .readFileSync(path.join(RAIZ, relativo), "utf8")
    .split("\n")
    .flatMap((linha, indice) => {
      const achados = contemTextoDeIa(linha);
      return achados.length > 0 ? [`${relativo}:${indice + 1} [${achados.join(", ")}] ${linha.trim().slice(0, 90)}`] : [];
    });
}

const TEMPO_MAXIMO_DA_VARREDURA_MS = 60_000;

describe("texto sem cara de IA nos arquivos de interface e de e-mail", () => {
  it("nenhum texto do código, do seed, do manual ou da ajuda tem travessão, ' -- ' ou expressão proibida", () => {
    const arquivos = [...arquivosDoCodigo(path.join(RAIZ, "src")).map((a) => path.relative(RAIZ, a)), ...OUTROS_ARQUIVOS].filter(
      (arquivo) => !EXCECOES[arquivo.split(path.sep).join("/")]
    );
    expect(arquivos.length).toBeGreaterThan(500);
    const violacoes = [...arquivos.flatMap(varrerCodigo), ...MARKDOWN_VISIVEL.flatMap(varrerMarkdown)];
    expect(violacoes).toEqual([]);
  }, TEMPO_MAXIMO_DA_VARREDURA_MS);

  it("as exceções apontam para arquivos que existem e dizem o motivo", () => {
    for (const [arquivo, motivo] of Object.entries(EXCECOES)) {
      expect(fs.existsSync(path.join(RAIZ, arquivo))).toBe(true);
      expect(motivo.length).toBeGreaterThan(10);
    }
  });
});
