"use client";
import { useEffect, useState } from "react";
import { Label } from "@/components/ui/label";
import { Button } from "@/components/ui/button";
import { PageHeader } from "@/components/ui/page-header";
import { Input } from "@/components/ui/input";

interface Armazem {
  id: number;
  nome: string;
}

const CriarArmazem = () => {
  const [nome, setNome] = useState("");
  const [message, setMessage] = useState("");
  const [messageType, setMessageType] = useState<"success" | "error" | "">("");
  const [armazens, setArmazens] = useState<Armazem[]>([]);

  const fetchArmazens = async () => {
    try {
      const response = await fetch("/api/estoque/criarArmazem");
      const data = await response.json();
      setArmazens(data);
    } catch (error) {
      setMessage("Erro ao buscar armazéns");
      setMessageType("error");
    }
  };

  useEffect(() => {
    fetchArmazens();
  }, []);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    try {
      const response = await fetch("/api/estoque/criarArmazem", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ nome }),
      });

      if (response.ok) {
        setMessage("Armazém criado com sucesso!");
        setMessageType("success");
        setNome("");
        fetchArmazens();
      } else {
        const errorData = await response.json();
        setMessage(errorData.error || "Erro ao criar armazém");
        setMessageType("error");
      }
    } catch (error) {
      setMessage("Erro ao criar armazém");
      setMessageType("error");
    }
  };

  const handleDelete = async (id: number) => {
    try {
      const response = await fetch("/api/estoque/armazens", {
        method: "DELETE",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ armazemId: id }),
      });

      if (response.ok) {
        setMessage("Armazém deletado com sucesso!");
        setMessageType("success");
        fetchArmazens();
      } else {
        const errorData = await response.json();
        setMessage(errorData.error || "Erro ao deletar armazém");
        setMessageType("error");
      }
    } catch (error) {
      setMessage("Erro ao deletar armazém");
      setMessageType("error");
    }
  };

  return (
    <div className="mx-auto max-w-md space-y-5">
      <PageHeader title="Criar armazém" />
      <div className="rounded-card border border-border bg-card p-6 shadow-card">
        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="space-y-1.5">
            <Label htmlFor="nome">Nome do armazém</Label>
            <Input type="text" id="nome" name="nome" value={nome} onChange={(e) => setNome(e.target.value)} />
          </div>
          {message && (
            <p role="status" className={`text-center text-sm ${messageType === "success" ? "text-success-text" : "text-destructive-text"}`}>
              {message}
            </p>
          )}
          <Button type="submit" className="w-full">
            Criar armazém
          </Button>
        </form>
      </div>

      <section className="space-y-3">
        <h2 className="font-display text-base font-semibold text-foreground">Armazéns criados</h2>
        <ul className="space-y-2">
          {armazens.map((armazem) => (
            <li key={armazem.id} className="flex items-center justify-between gap-3 rounded-lg border border-border bg-card p-3">
              <span className="text-sm text-foreground">{armazem.nome}</span>
              <Button variant="outline" size="sm" className="text-destructive-text hover:bg-destructive/10" onClick={() => handleDelete(armazem.id)}>
                Deletar
              </Button>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
};

export default CriarArmazem;
