import { createHash, randomBytes, timingSafeEqual } from "node:crypto";
import type { ConexaoConector } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { urlDoApp } from "@/modules/email/config";

export const ESCOPOS_DO_CONECTOR = ["loja:ler", "equipe:propor"] as const;
export type EscopoDoConector = (typeof ESCOPOS_DO_CONECTOR)[number];

const CODIGO_MS = 5 * 60_000;
const ACESSO_MS = 60 * 60_000;
const RENOVACAO_MS = 30 * 86_400_000;

export class OAuthError extends Error {
  constructor(
    readonly erro: "invalid_request" | "invalid_client" | "invalid_grant" | "unsupported_grant_type" | "invalid_scope" | "invalid_redirect_uri" | "access_denied" | "invalid_target",
    descricao: string,
    readonly status = 400
  ) {
    super(descricao);
    this.name = "OAuthError";
  }
}

export interface TokensDoConector {
  access_token: string;
  token_type: "Bearer";
  expires_in: number;
  refresh_token: string;
  scope: string;
}

export function baseDoConector(): string {
  return urlDoApp().replace(/\/+$/, "");
}

export function recursoDoConector(): string {
  return `${baseDoConector()}/api/mcp`;
}

function hash(valor: string): string {
  return createHash("sha256").update(valor).digest("hex");
}

function segredo(): string {
  return randomBytes(32).toString("base64url");
}

function redirecionamentoSeguro(uri: string): boolean {
  try {
    const url = new URL(uri);
    if (url.hash) return false;
    if (url.protocol === "https:") return true;
    return url.protocol === "http:" && (url.hostname === "localhost" || url.hostname === "127.0.0.1");
  } catch {
    return false;
  }
}

export async function registrarCliente(entrada: { nome: string | null | undefined; redirectUris: unknown }): Promise<{ clientId: string; nome: string; redirectUris: string[] }> {
  const uris = Array.isArray(entrada.redirectUris) ? entrada.redirectUris.filter((u): u is string => typeof u === "string") : [];
  if (uris.length === 0 || uris.length > 10 || !uris.every(redirecionamentoSeguro)) throw new OAuthError("invalid_redirect_uri", "Os endereços de volta precisam ser https (ou localhost).");
  const nome = (entrada.nome ?? "Cliente MCP").toString().trim().slice(0, 80) || "Cliente MCP";
  const cliente = await prisma.clienteConector.create({ data: { nome, redirectUris: uris } });
  return { clientId: cliente.id, nome, redirectUris: uris };
}

export function lerEscopos(escopo: string | null | undefined): EscopoDoConector[] {
  const pedidos = (escopo ?? "").split(/\s+/).filter(Boolean);
  if (pedidos.length === 0) return ["loja:ler"];
  if (!pedidos.every((p) => (ESCOPOS_DO_CONECTOR as readonly string[]).includes(p))) throw new OAuthError("invalid_scope", "Escopo desconhecido.");
  return [...new Set(pedidos)] as EscopoDoConector[];
}

export async function validarPedidoDeAutorizacao(entrada: { clientId: string; redirectUri: string; responseType: string; desafio: string; metodo: string; escopo: string | null; recurso: string | null }) {
  const cliente = await prisma.clienteConector.findUnique({ where: { id: entrada.clientId } });
  if (!cliente) throw new OAuthError("invalid_client", "Cliente desconhecido.");
  if (!cliente.redirectUris.includes(entrada.redirectUri)) throw new OAuthError("invalid_redirect_uri", "Endereço de volta não registrado.");
  if (entrada.responseType !== "code") throw new OAuthError("invalid_request", "Só aceitamos response_type=code.");
  if (entrada.metodo !== "S256" || !/^[A-Za-z0-9_-]{43,128}$/.test(entrada.desafio)) throw new OAuthError("invalid_request", "PKCE com S256 é obrigatório.");
  if (entrada.recurso && entrada.recurso.replace(/\/+$/, "") !== recursoDoConector()) throw new OAuthError("invalid_target", "Recurso desconhecido.");
  return { cliente, escopos: lerEscopos(entrada.escopo) };
}

export async function criarCodigo(entrada: { clienteId: string; userId: string; contaId: string; escopos: string[]; desafio: string; redirectUri: string; recurso: string }, agora: Date = new Date()): Promise<string> {
  const codigo = segredo();
  await prisma.codigoConector.create({ data: { ...entrada, codigoHash: hash(codigo), expiraEm: new Date(agora.getTime() + CODIGO_MS) } });
  return codigo;
}

function confere(verificador: string, desafio: string): boolean {
  const calculado = Buffer.from(createHash("sha256").update(verificador).digest("base64url"));
  const esperado = Buffer.from(desafio);
  return calculado.length === esperado.length && timingSafeEqual(calculado, esperado);
}

async function emitir(dados: { contaId: string; userId: string; clienteId: string; escopos: string[]; recurso: string }, agora: Date, existente?: ConexaoConector): Promise<TokensDoConector> {
  const acesso = segredo();
  const renovacao = segredo();
  const comum = { acessoHash: hash(acesso), acessoExpiraEm: new Date(agora.getTime() + ACESSO_MS), renovacaoHash: hash(renovacao), renovacaoExpiraEm: new Date(agora.getTime() + RENOVACAO_MS) };
  if (existente) {
    const { count } = await prisma.conexaoConector.updateMany({ where: { id: existente.id, renovacaoHash: existente.renovacaoHash, revogadaEm: null }, data: comum });
    if (count !== 1) throw new OAuthError("invalid_grant", "Token de renovação já usado.");
  } else {
    const cliente = await prisma.clienteConector.findUnique({ where: { id: dados.clienteId }, select: { nome: true } });
    await prisma.conexaoConector.create({ data: { ...dados, clienteNome: cliente?.nome ?? "Cliente MCP", ...comum } });
  }
  return { access_token: acesso, token_type: "Bearer", expires_in: ACESSO_MS / 1000, refresh_token: renovacao, scope: dados.escopos.join(" ") };
}

export async function trocarCodigo(entrada: { codigo: string; clienteId: string; redirectUri: string; verificador: string }, agora: Date = new Date()): Promise<TokensDoConector> {
  const linha = await prisma.codigoConector.findUnique({ where: { codigoHash: hash(entrada.codigo ?? "") } });
  if (!linha || linha.usadoEm || linha.expiraEm.getTime() < agora.getTime()) throw new OAuthError("invalid_grant", "Código inválido ou vencido.");
  if (linha.clienteId !== entrada.clienteId || linha.redirectUri !== entrada.redirectUri) throw new OAuthError("invalid_grant", "O código não é deste cliente.");
  const { count } = await prisma.codigoConector.updateMany({ where: { id: linha.id, usadoEm: null }, data: { usadoEm: agora } });
  if (count !== 1) throw new OAuthError("invalid_grant", "Código já usado.");
  if (!confere(entrada.verificador ?? "", linha.desafio)) throw new OAuthError("invalid_grant", "O verificador PKCE não confere.");
  return emitir({ contaId: linha.contaId, userId: linha.userId, clienteId: linha.clienteId, escopos: linha.escopos, recurso: linha.recurso }, agora);
}

export async function renovar(entrada: { refreshToken: string; clienteId: string }, agora: Date = new Date()): Promise<TokensDoConector> {
  const conexao = await prisma.conexaoConector.findUnique({ where: { renovacaoHash: hash(entrada.refreshToken ?? "") } });
  if (!conexao || conexao.revogadaEm || conexao.renovacaoExpiraEm.getTime() < agora.getTime() || conexao.clienteId !== entrada.clienteId) throw new OAuthError("invalid_grant", "Token de renovação inválido.");
  return emitir(conexao, agora, conexao);
}

export interface SessaoDoConector {
  conexao: ConexaoConector;
  usuario: { id: string; contaId: string; role: import("@prisma/client").UserRole };
}

export async function autenticarAcesso(token: string, recursoEsperado: string, agora: Date = new Date()): Promise<SessaoDoConector | null> {
  if (!token) return null;
  const conexao = await prisma.conexaoConector.findUnique({ where: { acessoHash: hash(token) } });
  if (!conexao || conexao.revogadaEm || conexao.acessoExpiraEm.getTime() < agora.getTime()) return null;
  if (conexao.recurso.replace(/\/+$/, "") !== recursoEsperado.replace(/\/+$/, "")) return null;
  const usuario = await prisma.user.findUnique({ where: { id: conexao.userId }, select: { id: true, contaId: true, role: true, bloqueadoEm: true } });
  if (!usuario || usuario.bloqueadoEm || (usuario.contaId ?? usuario.id) !== conexao.contaId) return null;
  await prisma.conexaoConector.update({ where: { id: conexao.id }, data: { ultimoUsoEm: agora } });
  return { conexao, usuario: { id: usuario.id, contaId: conexao.contaId, role: usuario.role } };
}

export async function listarConexoes(contaId: string) {
  const linhas = await prisma.conexaoConector.findMany({ where: { contaId, revogadaEm: null }, orderBy: { createdAt: "desc" }, select: { id: true, clienteNome: true, escopos: true, userId: true, createdAt: true, ultimoUsoEm: true } });
  return linhas.map((l) => ({ ...l, createdAt: l.createdAt.toISOString(), ultimoUsoEm: l.ultimoUsoEm?.toISOString() ?? null }));
}

export async function revogarConexao(contaId: string, id: string): Promise<boolean> {
  const { count } = await prisma.conexaoConector.updateMany({ where: { id, contaId, revogadaEm: null }, data: { revogadaEm: new Date() } });
  return count === 1;
}

export function metadadosDoServidorDeAutorizacao() {
  const base = baseDoConector();
  return {
    issuer: base,
    authorization_endpoint: `${base}/conector/autorizar`,
    token_endpoint: `${base}/api/mcp/oauth/token`,
    registration_endpoint: `${base}/api/mcp/oauth/registrar`,
    revocation_endpoint: `${base}/api/mcp/oauth/revogar`,
    response_types_supported: ["code"],
    grant_types_supported: ["authorization_code", "refresh_token"],
    code_challenge_methods_supported: ["S256"],
    authorization_response_iss_parameter_supported: true,
    token_endpoint_auth_methods_supported: ["none"],
    scopes_supported: [...ESCOPOS_DO_CONECTOR],
  };
}

export function metadadosDoRecursoProtegido() {
  return { resource: recursoDoConector(), authorization_servers: [baseDoConector()], scopes_supported: [...ESCOPOS_DO_CONECTOR], bearer_methods_supported: ["header"], resource_name: "Skubo" };
}

export function conectorLigado(): boolean {
  return process.env.CONECTOR_MCP?.trim() === "1";
}

export async function revogarPorToken(token: string, clienteId: string | null, agora: Date = new Date()): Promise<void> {
  if (!token) return;
  const alvo = hash(token);
  await prisma.conexaoConector.updateMany({
    where: { OR: [{ acessoHash: alvo }, { renovacaoHash: alvo }], revogadaEm: null, ...(clienteId ? { clienteId } : {}) },
    data: { revogadaEm: agora },
  });
}

export async function revogarConexaoDoUsuario(usuario: { id: string; contaId: string; administra: boolean }, id: string): Promise<boolean> {
  const { count } = await prisma.conexaoConector.updateMany({
    where: { id, contaId: usuario.contaId, revogadaEm: null, ...(usuario.administra ? {} : { userId: usuario.id }) },
    data: { revogadaEm: new Date() },
  });
  return count === 1;
}

export async function limparDadosDoConector(agora: Date = new Date()): Promise<{ codigos: number; chamadas: number; conexoes: number }> {
  const umDia = new Date(agora.getTime() - 86_400_000);
  const noventaDias = new Date(agora.getTime() - 90 * 86_400_000);
  const trintaDias = new Date(agora.getTime() - 30 * 86_400_000);
  const codigos = await prisma.codigoConector.deleteMany({ where: { expiraEm: { lt: umDia } } });
  const encerradas = await prisma.conexaoConector.findMany({
    where: { OR: [{ revogadaEm: { lt: trintaDias } }, { revogadaEm: null, renovacaoExpiraEm: { lt: trintaDias } }] },
    select: { id: true },
    take: 5_000,
  });
  const ids = encerradas.map((c) => c.id);
  const chamadas = await prisma.chamadaConector.deleteMany({ where: { OR: [{ createdAt: { lt: noventaDias } }, { conexaoId: { in: ids } }] } });
  const conexoes = await prisma.conexaoConector.deleteMany({ where: { id: { in: ids } } });
  return { codigos: codigos.count, chamadas: chamadas.count, conexoes: conexoes.count };
}
