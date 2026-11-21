import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { decidirAcessoAdmin } from "@/lib/adminPlataforma";
import { AdminShell } from "@/components/admin/AdminShell";

export const metadata: Metadata = {
  title: "Skubo Admin",
  robots: { index: false, follow: false },
};

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  const session = await getServerSession(authOptions);
  const decisao = decidirAcessoAdmin(session?.user?.email, Boolean(session?.user));
  if (decisao === "LOGIN") redirect("/login?callbackUrl=/admin");
  if (decisao === "NAO_ENCONTRADO") notFound();

  return <AdminShell email={session?.user?.email ?? ""}>{children}</AdminShell>;
}
