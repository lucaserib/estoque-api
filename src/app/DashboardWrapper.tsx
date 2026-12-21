"use client";

import React, { useCallback, useEffect, useState } from "react";
import Navbar from "./components/Navbar";
import Sidebar from "./components/layout/Sidebar";
import BottomNav from "./components/layout/BottomNav";
import { useLayout } from "./context/LayoutContext";
import { useTheme } from "next-themes";
import { useSession } from "next-auth/react";
import { TourSlides } from "@/components/onboarding/TourSlides";
import type { EquipeNoTour } from "@/modules/onboarding/tourSlides";
import { InstalarCelularBanner } from "@/components/InstalarCelularBanner";
import { Kubo } from "@/components/agente/Kubo";
import { NovaTarefaGlobal } from "@/components/operacao/NovaTarefa";
import { EVENTO_ABRIR_TOUR } from "@/lib/eventosCliente";
import { BannerConfirmarEmail } from "@/components/conta/BannerConfirmarEmail";

const DashboardLayout = ({ children }: { children: React.ReactNode }) => {
  const { isSidebarCollapsed, isDarkMode } = useLayout();
  const { setTheme } = useTheme();
  const { status } = useSession();
  const [tourAberto, setTourAberto] = useState(false);
  const [equipeNoTour, setEquipeNoTour] = useState<EquipeNoTour | null>(null);

  const abrirTour = useCallback(async () => {
    const equipe = await fetch("/api/equipe-ia/incluida")
      .then((res) => (res.ok ? res.json() : null))
      .then((dados) => dados?.equipe ?? null)
      .catch(() => null);
    setEquipeNoTour(equipe);
    setTourAberto(true);
  }, []);

  useEffect(() => {
    setTheme(isDarkMode ? "dark" : "light");

    const html = document.documentElement;
    html.classList.toggle("dark", isDarkMode);
    html.classList.toggle("light", !isDarkMode);
  }, [isDarkMode, setTheme]);

  useEffect(() => {
    if (status !== "authenticated") return;
    fetch("/api/onboarding/tour-visto")
      .then((res) => (res.ok ? res.json() : null))
      .then((dados) => {
        if (dados && !dados.tourVisto) abrirTour();
      })
      .catch(() => {});
  }, [status, abrirTour]);

  useEffect(() => {
    const abrir = () => {
      abrirTour();
    };
    window.addEventListener(EVENTO_ABRIR_TOUR, abrir);
    return () => window.removeEventListener(EVENTO_ABRIR_TOUR, abrir);
  }, [abrirTour]);

  const marcarTourVisto = useCallback(() => {
    fetch("/api/onboarding/tour-visto", { method: "POST" }).catch(() => {});
  }, []);

  return (
    <div
      className={`${
        isDarkMode ? "dark" : "light"
      } flex bg-background bg-app text-foreground w-full min-h-screen`}
    >
      <Sidebar />

      <main
        className={`flex min-w-0 flex-col w-full h-full pt-3 px-4 pb-[calc(6rem+env(safe-area-inset-bottom))] md:px-6 md:pb-8 transition-[padding] duration-300 ${
          isSidebarCollapsed ? "md:pl-24" : "md:pl-72"
        }`}
      >
        <Navbar />
        <div className="mx-auto w-full min-w-0 max-w-[1440px]">
          <BannerConfirmarEmail />
          {children}
        </div>
      </main>

      <BottomNav />
      <InstalarCelularBanner />
      {status === "authenticated" && <Kubo />}
      {status === "authenticated" && <NovaTarefaGlobal />}

      <TourSlides open={tourAberto} onOpenChange={setTourAberto} onConcluido={marcarTourVisto} equipe={equipeNoTour} />
    </div>
  );
};

const DashboardWrapper = ({ children }: { children: React.ReactNode }) => {
  return <DashboardLayout>{children}</DashboardLayout>;
};

export default DashboardWrapper;
