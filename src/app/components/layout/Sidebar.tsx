"use client";

import React, { useEffect, useState } from "react";
import Image from "next/image";
import {
  Layout,
  Package,
  Clipboard,
  Truck,
  Warehouse,
  X,
  ChevronDown,
  ClipboardPaste,
  Settings,
  ArrowLeftRight,
  TrendingDown,
  BarChart3,
  Zap,
  Users,
  Wallet,
  FileBarChart,
  CreditCard,
  ClipboardCheck,
  PanelLeftClose,
  PanelLeftOpen,
  Gauge,
  ShieldCheck,
  Megaphone,
  Compass,
  Sparkles,
  Gift,
  KanbanSquare, Receipt, BadgeDollarSign, Box, CheckCheck, Layers } from "lucide-react";
import { MercadoLivreIcon } from "@/components/ui/mercado-livre-icon";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useSession } from "next-auth/react";
import { useLayout } from "../../context/LayoutContext";
import { Button } from "@/components/ui/button";
import { Logo } from "@/components/brand/Logo";
import { podeVer } from "@/lib/permissoes";
import { ItemDeNavegacao, TituloDeGrupo, classeDoItemDeNavegacao } from "@/components/navegacao/ItemDeNavegacao";

type Icone = React.ComponentType<{ className?: string }>;

interface ItemMenu {
  href: string;
  icon: Icone;
  label: string;
  visivel?: boolean;
  dataTour?: string;
  selo?: string;
  exata?: boolean;
}

interface ClusterMenu {
  cluster: string;
  itens: ItemMenu[];
  visivel?: boolean;
}

type EntradaMenu = ItemMenu | ClusterMenu;

function isCluster(entrada: EntradaMenu): entrada is ClusterMenu {
  return "cluster" in entrada;
}

function achatarItens(entradas: EntradaMenu[]): ItemMenu[] {
  return entradas.flatMap((entrada) => (isCluster(entrada) ? entrada.itens : [entrada]));
}

function rotaAtiva(pathname: string, href: string, exata = false): boolean {
  if (href === "/") return pathname === "/" || pathname === "/dashboard";
  if (pathname === href) return true;
  return !exata && pathname.startsWith(`${href}/`);
}

const SidebarLink = ({
  item,
  recolhida,
  onNavegar,
}: {
  item: ItemMenu;
  recolhida: boolean;
  onNavegar: () => void;
}) => {
  const pathname = usePathname();
  return (
    <ItemDeNavegacao
      href={item.href}
      icone={item.icon}
      rotulo={item.label}
      ativo={rotaAtiva(pathname, item.href, item.exata)}
      recolhido={recolhida}
      selo={item.selo}
      dataTour={item.dataTour}
      aoNavegar={onNavegar}
    />
  );
};

const SubItemLink = ({ item, pathname, onNavegar }: { item: ItemMenu; pathname: string; onNavegar: () => void }) => (
  <ItemDeNavegacao
    href={item.href}
    icone={item.icon}
    rotulo={item.label}
    ativo={rotaAtiva(pathname, item.href, true)}
    recuado
    aoNavegar={onNavegar}
  />
);

const SidebarGrupo = ({
  icon: Icon,
  label,
  itens,
  recolhida,
  onNavegar,
}: {
  icon: Icone;
  label: string;
  itens: EntradaMenu[];
  recolhida: boolean;
  onNavegar: () => void;
}) => {
  const pathname = usePathname();
  const visiveis = itens.filter((i) => i.visivel !== false);
  const folhas = achatarItens(visiveis);
  const algumFilhoAtivo = folhas.some((i) => rotaAtiva(pathname, i.href));
  const [aberto, setAberto] = useState(algumFilhoAtivo);

  useEffect(() => {
    if (algumFilhoAtivo) setAberto(true);
  }, [algumFilhoAtivo]);

  if (visiveis.length === 0 || folhas.length === 0) return null;

  if (recolhida) {
    return (
      <ItemDeNavegacao href={folhas[0].href} icone={Icon} rotulo={label} ativo={algumFilhoAtivo} recolhido aoNavegar={onNavegar} />
    );
  }

  return (
    <div>
      <button
        type="button"
        aria-expanded={aberto}
        className={`${classeDoItemDeNavegacao({ ativo: algumFilhoAtivo && !aberto })} text-left`}
        onClick={() => setAberto((v) => !v)}
      >
        <Icon className="h-4 w-4 shrink-0" />
        <span className="truncate">{label}</span>
        <ChevronDown
          className={`ml-auto h-4 w-4 shrink-0 opacity-60 transition-transform ${aberto ? "rotate-180" : ""}`}
        />
      </button>
      {aberto && (
        <div className="mt-0.5 space-y-2">
          {visiveis.map((entrada) =>
            isCluster(entrada) ? (
              <div key={entrada.cluster}>
                <TituloDeGrupo recuado>{entrada.cluster}</TituloDeGrupo>
                <div className="space-y-0.5">
                  {entrada.itens
                    .filter((i) => i.visivel !== false)
                    .map((item) => (
                      <SubItemLink key={item.href} item={item} pathname={pathname} onNavegar={onNavegar} />
                    ))}
                </div>
              </div>
            ) : (
              <SubItemLink key={entrada.href} item={entrada} pathname={pathname} onNavegar={onNavegar} />
            )
          )}
        </div>
      )}
    </div>
  );
};

const SectionLabel = ({ children, recolhida }: { children: React.ReactNode; recolhida: boolean }) => (
  <TituloDeGrupo recolhido={recolhida}>{children}</TituloDeGrupo>
);

const Sidebar = () => {
  const { isSidebarCollapsed: recolhida, toggleSidebar, closeSidebarOnMobile, nomeLoja, logoUrl } =
    useLayout();
  const { data: session } = useSession();
  const papel = session?.user?.role;
  const isAdmin = papel === "ADMIN";
  const podeVerFinanceiro = papel ? podeVer(papel, "FINANCEIRO_VER") : false;
  const [equipe, setEquipe] = useState<{ disponivel: boolean; esperando: number }>({ disponivel: false, esperando: 0 });

  useEffect(() => {
    if (!session?.user) return;
    const carregar = () =>
      fetch("/api/equipe-ia/acesso")
        .then((r) => (r.ok ? r.json() : null))
        .then((dados) => dados && setEquipe({ disponivel: Boolean(dados.disponivel), esperando: Number(dados.esperando ?? 0) }))
        .catch(() => {});
    carregar();
    window.addEventListener("equipe-ia:mudou", carregar);
    const relogio = setInterval(carregar, 120_000);
    return () => {
      window.removeEventListener("equipe-ia:mudou", carregar);
      clearInterval(relogio);
    };
  }, [session?.user]);

  return (
    <>
      {!recolhida && (
        <div
          className="fixed inset-0 z-30 bg-black/40 md:hidden"
          aria-hidden="true"
          onClick={toggleSidebar}
        />
      )}

      <aside
        className={`fixed inset-y-0 left-0 z-40 flex h-dvh flex-col border-r border-border/70 bg-card/95 backdrop-blur-xl transition-[width,transform] duration-300 ${
          recolhida
            ? "w-72 -translate-x-full md:w-16 md:translate-x-0"
            : "w-72 translate-x-0 md:w-64"
        }`}
      >
        <div
          className={`flex shrink-0 items-center justify-between gap-3 pb-2 pt-6 ${
            recolhida ? "px-4 md:justify-center" : "px-5"
          }`}
        >
          <Link href="/dashboard" aria-label="Skubo, ir para o início" onClick={closeSidebarOnMobile} data-tour="logo">
            <div className="flex items-center gap-2">
              <Logo size="md" variant={recolhida ? "mark" : "full"} />
              {!recolhida && logoUrl && (
                <>
                  <div className="h-5 w-px bg-border" />
                  <Image
                    src={logoUrl}
                    alt={nomeLoja ?? "Logo da loja"}
                    width={28}
                    height={28}
                    unoptimized
                    className="h-6 w-6 rounded object-contain"
                  />
                </>
              )}
              {!recolhida && nomeLoja && (
                <span className="max-w-[90px] truncate text-sm font-medium text-muted-foreground">
                  {nomeLoja}
                </span>
              )}
            </div>
          </Link>
          <Button variant="ghost" size="icon-sm" className="md:hidden" onClick={toggleSidebar} aria-label="Fechar menu">
            <X className="h-4 w-4" />
          </Button>
        </div>

        <nav className="mt-2 min-h-0 flex-1 space-y-0.5 overflow-y-auto overscroll-contain px-2 pb-4">
          <SectionLabel recolhida={recolhida}>Início</SectionLabel>
          <SidebarLink item={{ href: "/", icon: Layout, label: "Visão geral" }} recolhida={recolhida} onNavegar={closeSidebarOnMobile} />
          <SidebarLink item={{ href: "/controle", icon: ShieldCheck, label: "Central de controle" }} recolhida={recolhida} onNavegar={closeSidebarOnMobile} />
          <SidebarLink item={{ href: "/operacao", icon: KanbanSquare, label: "Tarefas e ideias" }} recolhida={recolhida} onNavegar={closeSidebarOnMobile} />
          <SidebarLink item={{ href: "/ia", icon: Sparkles, label: "Kubo" }} recolhida={recolhida} onNavegar={closeSidebarOnMobile} />
          <SidebarLink item={{ href: "/comecar", icon: Compass, label: "Configurar minha loja", dataTour: "comecar" }} recolhida={recolhida} onNavegar={closeSidebarOnMobile} />

          {equipe.disponivel && (
            <>
              <SectionLabel recolhida={recolhida}>Equipe IA</SectionLabel>
              <SidebarLink item={{ href: "/equipe-ia", icon: Box, label: "Sala de comando", exata: true }} recolhida={recolhida} onNavegar={closeSidebarOnMobile} />
              <SidebarLink
                item={{ href: "/equipe-ia/aprovacoes", icon: CheckCheck, label: "Aprovações", selo: equipe.esperando > 0 ? String(equipe.esperando) : undefined }}
                recolhida={recolhida}
                onNavegar={closeSidebarOnMobile}
              />
              <SidebarLink item={{ href: "/equipe-ia/planos", icon: Layers, label: "Planos e conexão" }} recolhida={recolhida} onNavegar={closeSidebarOnMobile} />
            </>
          )}

          <SectionLabel recolhida={recolhida}>Vendas e lucro</SectionLabel>
          {podeVerFinanceiro && (
            <SidebarGrupo
              icon={Wallet}
              label="Financeiro"
              recolhida={recolhida}
              onNavegar={closeSidebarOnMobile}
              itens={[
                {
                  cluster: "Resultado/DRE",
                  itens: [
                    { href: "/financeiro", icon: Layout, label: "Visão geral" },
                    { href: "/financeiro/dre", icon: FileBarChart, label: "DRE" },
                  ],
                },
                { href: "/financeiro/vendas", icon: BarChart3, label: "Vendas" },
                {
                  cluster: "Caixa",
                  itens: [
                    { href: "/financeiro/fluxo-de-caixa", icon: ArrowLeftRight, label: "Fluxo de caixa" },
                    { href: "/financeiro/lancamentos", icon: ClipboardPaste, label: "Lançamentos" },
                    { href: "/financeiro/cartoes", icon: CreditCard, label: "Cartões" },
                  ],
                },
                { href: "/financeiro/conferencia", icon: ClipboardCheck, label: "Conferência", visivel: isAdmin },
                { href: "/financeiro/impostos", icon: Receipt, label: "Impostos" },
                { href: "/financeiro/configuracoes", icon: Settings, label: "Ajustes do financeiro" },
              ]}
            />
          )}

          <SectionLabel recolhida={recolhida}>Estoque e compras</SectionLabel>
          <SidebarLink item={{ href: "/produtos", icon: Package, label: "Produtos" }} recolhida={recolhida} onNavegar={closeSidebarOnMobile} />
          <SidebarLink item={{ href: "/reposicao", icon: TrendingDown, label: "Reposição" }} recolhida={recolhida} onNavegar={closeSidebarOnMobile} />
          <SidebarLink item={{ href: "/saidas", icon: ClipboardPaste, label: "Saídas" }} recolhida={recolhida} onNavegar={closeSidebarOnMobile} />
          <SidebarLink item={{ href: "/gestao-pedidos", icon: Clipboard, label: "Pedidos de compra" }} recolhida={recolhida} onNavegar={closeSidebarOnMobile} />
          <SidebarLink item={{ href: "/fornecedores", icon: Truck, label: "Fornecedores" }} recolhida={recolhida} onNavegar={closeSidebarOnMobile} />
          <SidebarGrupo
            icon={Warehouse}
            label="Estoque"
            recolhida={recolhida}
            onNavegar={closeSidebarOnMobile}
            itens={[
              { href: "/estoque/armazens", icon: Warehouse, label: "Armazéns" },
              { href: "/estoque/transferencias", icon: ArrowLeftRight, label: "Transferências" },
            ]}
          />

          <SectionLabel recolhida={recolhida}>Anúncios</SectionLabel>
          <SidebarLink item={{ href: "/mercado-livre/produtos", icon: Megaphone, label: "Anúncios e vínculos" }} recolhida={recolhida} onNavegar={closeSidebarOnMobile} />
          <SidebarLink item={{ href: "/mercado-livre", icon: Gauge, label: "Saúde dos anúncios" }} recolhida={recolhida} onNavegar={closeSidebarOnMobile} />
          <SidebarLink item={{ href: "/anuncios", icon: BadgeDollarSign, label: "Mercado Ads" }} recolhida={recolhida} onNavegar={closeSidebarOnMobile} />
          <SidebarLink item={{ href: "/mercado-livre/configuracoes", icon: Settings, label: "Configurações do ML" }} recolhida={recolhida} onNavegar={closeSidebarOnMobile} />

          <SectionLabel recolhida={recolhida}>Ajustes</SectionLabel>
          <SidebarLink item={{ href: "/integracoes", icon: Zap, label: "Integrações" }} recolhida={recolhida} onNavegar={closeSidebarOnMobile} />
          <SidebarLink item={{ href: "/ajustes", icon: Settings, label: "Ajustes" }} recolhida={recolhida} onNavegar={closeSidebarOnMobile} />
          {isAdmin && (
            <SidebarLink item={{ href: "/usuarios", icon: Users, label: "Usuários" }} recolhida={recolhida} onNavegar={closeSidebarOnMobile} />
          )}
          <SidebarLink
            item={{ href: "/indique", icon: Gift, label: "Indique e ganhe", selo: "Ganhe semanas grátis" }}
            recolhida={recolhida}
            onNavegar={closeSidebarOnMobile}
          />
        </nav>

        <div className="hidden shrink-0 border-t border-border p-2 md:block">
          <button
            type="button"
            onClick={toggleSidebar}
            className={`flex w-full items-center gap-2.5 rounded-lg py-2 text-sm text-fg2 transition-colors duration-150 hover:bg-muted hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring ${
              recolhida ? "justify-center" : "px-2.5"
            }`}
            aria-label={recolhida ? "Expandir menu" : "Recolher menu"}
            title={recolhida ? "Expandir menu" : "Recolher menu"}
          >
            {recolhida ? <PanelLeftOpen className="h-4 w-4" /> : <PanelLeftClose className="h-4 w-4" />}
            {!recolhida && <span>Recolher menu</span>}
          </button>
        </div>
      </aside>
    </>
  );
};

export default Sidebar;
