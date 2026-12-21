import { CascaDaEntrada } from "@/components/entrada/CascaDaEntrada";

export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return <CascaDaEntrada>{children}</CascaDaEntrada>;
}
