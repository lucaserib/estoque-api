import type { Metadata, Viewport } from "next";
import "../../styles/global.css";
import { FRASE_DO_PRODUTO, descricaoDoProduto, tituloDoSite } from "@/modules/comercial/comunicacao";
import { equipeNaOfertaPublica } from "@/modules/equipeIa/config";
import { classesDasFontes } from "./fontes";
import { Providers } from "./providers";

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#F7F6FB" },
    { media: "(prefers-color-scheme: dark)", color: "#0E0C1A" },
  ],
};

export function generateMetadata(): Metadata {
  const comEquipe = equipeNaOfertaPublica();
  const titulo = comEquipe ? tituloDoSite() : "Skubo: estoque, reposição e lucro para quem vende no Mercado Livre";
  return {
    title: titulo,
    applicationName: "Skubo",
    appleWebApp: { capable: true, title: "Skubo", statusBarStyle: "black-translucent" },
    description: comEquipe
      ? descricaoDoProduto()
      : "Estoque e reposição para quem vende no Mercado Livre. Controle multi-armazém, kits, pedidos de compra e sincronização com o Mercado Livre.",
    openGraph: {
      title: titulo,
      description: comEquipe ? FRASE_DO_PRODUTO : "O estoque e o lucro da sua loja, num cubo só.",
      locale: "pt_BR",
      type: "website",
    },
  };
}

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="pt-BR" suppressHydrationWarning>
      <body
        className={`${classesDasFontes} font-sans antialiased`}
        suppressHydrationWarning
      >
        <Providers>{children}</Providers>
      </body>
    </html>
  );
}
