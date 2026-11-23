import fs from "node:fs";
import path from "node:path";
import dotenv from "dotenv";

const indice = process.argv.indexOf("--env-arquivo");
const escolhido = indice >= 0 ? process.argv[indice + 1] : ".env.producao";
const caminho = path.resolve(process.cwd(), escolhido ?? ".env.producao");

if (fs.existsSync(caminho)) {
  dotenv.config({ path: caminho, override: false });
}

if (!process.env.DATABASE_URL) {
  console.error(
    "DATABASE_URL não encontrada. Rode antes: npx vercel env pull .env.producao --environment production (o arquivo fica fora do git)."
  );
  process.exit(1);
}
