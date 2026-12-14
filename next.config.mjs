import { withSentryConfig } from "@sentry/nextjs";

const nextConfig = {
  outputFileTracingIncludes: {
    "/termos": ["./docs/juridico/**/*"],
    "/privacidade": ["./docs/juridico/**/*"],
    "/indique/regulamento": ["./docs/juridico/**/*"],
    "/api/admin/email/gerar": ["./docs/marketing/**/*"],
    "/api/agente/ajuda": ["./docs/ajuda/**/*", "./docs/MANUAL-DO-USUARIO.md"],
    "/api/cron/ia-limpeza": ["./docs/ajuda/**/*", "./docs/MANUAL-DO-USUARIO.md", "./docs/equipe-ia/**/*"],
    "/api/admin/agente/testar": ["./docs/ajuda/**/*", "./docs/MANUAL-DO-USUARIO.md"],
    "/api/admin/agente/suporte": ["./docs/ajuda/**/*", "./docs/MANUAL-DO-USUARIO.md"],
  },
  async rewrites() {
    return [
      { source: "/.well-known/oauth-protected-resource", destination: "/api/mcp/oauth/recurso" },
      { source: "/.well-known/oauth-protected-resource/:caminho*", destination: "/api/mcp/oauth/recurso" },
      { source: "/.well-known/oauth-authorization-server", destination: "/api/mcp/oauth/metadados" },
      { source: "/.well-known/oauth-authorization-server/:caminho*", destination: "/api/mcp/oauth/metadados" },
    ];
  },
  async redirects() {
    return [
      { source: "/produtos/vincular", destination: "/mercado-livre/produtos", permanent: false },
      { source: "/mercado-livre/vendas", destination: "/financeiro/vendas", permanent: false },
      { source: "/configuracoes-gerais", destination: "/ajustes", permanent: false },
      { source: "/financeiro/produtos", destination: "/financeiro/vendas?aba=produto", permanent: false },
      { source: "/produtos/importar", destination: "/comecar", permanent: false },
      { source: "/onboarding", destination: "/comecar", permanent: false },
      { source: "/saude-dados", destination: "/controle", permanent: false },
      {
        source: "/produtos/pendentes",
        has: [{ type: "query", key: "codigo", value: "(?<codigo>[A-Z_]+)" }],
        destination: "/produtos?pendencia=:codigo",
        permanent: false,
      },
      { source: "/produtos/pendentes", destination: "/produtos", permanent: false },
    ];
  },
  images: {
    dangerouslyAllowSVG: true,
    contentDispositionType: "attachment",
    contentSecurityPolicy: "default-src 'self'; script-src 'none'; sandbox;",
    unoptimized: false,
    remotePatterns: [
      {
        protocol: "https",
        hostname: "**.mlstatic.com",
        port: "",
        pathname: "/**",
      },
      {
        protocol: "https",
        hostname: "http2.mlstatic.com",
        port: "",
        pathname: "/**",
      },
      {
        protocol: "https",
        hostname: "mlstatic.com",
        port: "",
        pathname: "/**",
      },
      {
        protocol: "https",
        hostname: "www.mlstatic.com",
        port: "",
        pathname: "/**",
      },
      {
        protocol: "https",
        hostname: "mlb-s1-p.mlstatic.com",
        port: "",
        pathname: "/**",
      },
      {
        protocol: "https",
        hostname: "mlb-s2-p.mlstatic.com",
        port: "",
        pathname: "/**",
      },
      {
        protocol: "https",
        hostname: "mlb-d3-p.mlstatic.com",
        port: "",
        pathname: "/**",
      },
      {
        protocol: "https",
        hostname: "mla-s1-p.mlstatic.com",
        port: "",
        pathname: "/**",
      },
      {
        protocol: "https",
        hostname: "mla-s2-p.mlstatic.com",
        port: "",
        pathname: "/**",
      },
      {
        protocol: "https",
        hostname: "mco-s1-p.mlstatic.com",
        port: "",
        pathname: "/**",
      },
      {
        protocol: "https",
        hostname: "mco-s2-p.mlstatic.com",
        port: "",
        pathname: "/**",
      },
      {
        protocol: "https",
        hostname: "mlc-s1-p.mlstatic.com",
        port: "",
        pathname: "/**",
      },
      {
        protocol: "https",
        hostname: "mlc-s2-p.mlstatic.com",
        port: "",
        pathname: "/**",
      },
      {
        protocol: "https",
        hostname: "mlu-s1-p.mlstatic.com",
        port: "",
        pathname: "/**",
      },
      {
        protocol: "https",
        hostname: "mlu-s2-p.mlstatic.com",
        port: "",
        pathname: "/**",
      },
      {
        protocol: "https",
        hostname: "mlm-s1-p.mlstatic.com",
        port: "",
        pathname: "/**",
      },
      {
        protocol: "https",
        hostname: "mlm-s2-p.mlstatic.com",
        port: "",
        pathname: "/**",
      },
      {
        protocol: "https",
        hostname: "resources.mlstatic.com",
        port: "",
        pathname: "/**",
      },
      {
        protocol: "https",
        hostname: "bling.com.br",
        port: "",
        pathname: "/**",
      },
      {
        protocol: "https",
        hostname: "*.bling.com.br",
        port: "",
        pathname: "/**",
      },
      {
        protocol: "https",
        hostname: "*.public.blob.vercel-storage.com",
        port: "",
        pathname: "/**",
      },
    ],
  },
  webpack(config) {
    config.module.rules.push({
      test: /\.svg$/,
      use: ["@svgr/webpack"],
    });
    return config;
  },
};

export default withSentryConfig(nextConfig, {
  silent: true,
  org: process.env.SENTRY_ORG,
  project: process.env.SENTRY_PROJECT,
  authToken: process.env.SENTRY_AUTH_TOKEN,
  widenClientFileUpload: false,
  telemetry: false,
});
