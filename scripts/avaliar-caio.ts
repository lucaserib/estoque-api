import fs from "node:fs";
import path from "node:path";
import { avaliarCaio, CHECAGENS_CAIO } from "@/modules/equipeIa/avaliacao/caio";

const resultado = avaliarCaio();
const hoje = new Date().toISOString().slice(0, 10);
const linhas = [
  `# Avaliação de texto: Caio (${hoje})`,
  "",
  "Sem modelo de IA: o texto sai por código. Cada caso passa por todas as checagens.",
  "",
  `Casos: ${resultado.casos}`,
  "",
  "| Checagem | Acertos |",
  "| --- | --- |",
  ...CHECAGENS_CAIO.map((checagem) => `| ${checagem} | ${resultado.acertos[checagem]} de ${resultado.casos} |`),
  "",
  resultado.falhas.length === 0 ? "Nenhuma falha." : ["Falhas:", ...resultado.falhas.map((f) => `- ${f.caso}: ${f.checagem}`)].join("\n"),
  "",
];
const pasta = path.join(process.cwd(), "docs", "avaliacoes");
fs.mkdirSync(pasta, { recursive: true });
const arquivo = path.join(pasta, `caio-${hoje}.md`);
fs.writeFileSync(arquivo, linhas.join("\n"));
console.log(linhas.join("\n"));
console.log(`Relatório em ${path.relative(process.cwd(), arquivo)}`);
process.exit(resultado.falhas.length === 0 ? 0 : 1);
