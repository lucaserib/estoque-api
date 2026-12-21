import { useState, useEffect } from "react";
import { Fornecedor } from "@/app/(root)/fornecedores/types";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Loader2, X } from "lucide-react";
import { toast } from "sonner";

interface FornecedorEditDialogProps {
  isOpen: boolean;
  onClose: () => void;
  fornecedor: Fornecedor;
  onSave: (fornecedor: Fornecedor) => void;
}

export function FornecedorEditDialog({
  isOpen,
  onClose,
  fornecedor,
  onSave,
}: FornecedorEditDialogProps) {
  const [nome, setNome] = useState("");
  const [cnpj, setCnpj] = useState("");
  const [inscricaoEstadual, setInscricaoEstadual] = useState("");
  const [contato, setContato] = useState("");
  const [endereco, setEndereco] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);

  useEffect(() => {
    if (fornecedor) {
      setNome(fornecedor.nome);
      setCnpj(fornecedor.cnpj || "");
      setInscricaoEstadual(fornecedor.inscricaoEstadual || "");
      setContato(fornecedor.contato || "");
      setEndereco(fornecedor.endereco || "");
    }
  }, [fornecedor]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSubmitting(true);

    try {
      const response = await fetch(`/api/fornecedores?id=${fornecedor.id}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          nome,
          cnpj,
          inscricaoEstadual,
          contato,
          endereco,
        }),
      });

      if (!response.ok) {
        throw new Error("Erro ao atualizar fornecedor");
      }

      const updatedFornecedor = await response.json();
      onSave(updatedFornecedor);
      toast.success("Fornecedor atualizado com sucesso!");
      onClose();
    } catch (error) {
      console.error("Erro ao atualizar fornecedor:", error);
      toast.error("Erro ao atualizar fornecedor");
    } finally {
      setIsSubmitting(false);
    }
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 overflow-y-auto">
      <div className="flex items-center justify-center min-h-screen pt-4 px-4 pb-20 text-center sm:block sm:p-0">
        <div
          className="fixed inset-0 bg-muted-foreground bg-opacity-75 dark:bg-opacity-75 backdrop-blur-sm transition-opacity"
          onClick={onClose}
        ></div>

        <div className="inline-block align-bottom bg-card rounded-card text-left overflow-hidden shadow-lift transform transition-all sm:my-8 sm:align-middle sm:max-w-lg sm:w-full">
          <div className="absolute top-0 right-0 pt-4 pr-4">
            <button
              onClick={onClose}
              className="bg-card rounded-md text-muted-foreground hover:text-muted-foreground focus:outline-none"
            >
              <X size={24} />
            </button>
          </div>

          <div className="px-6 pt-6 pb-8">
            <h3 className="text-lg font-semibold leading-6 text-foreground mb-6">
              Editar fornecedor
            </h3>

            <form onSubmit={handleSubmit} className="space-y-4">
              <div>
                <label className="block text-sm font-medium text-foreground">
                  Nome
                </label>
                <Input
                  type="text"
                  value={nome}
                  onChange={(e) => setNome(e.target.value)}
                  required
                  className="w-full mt-1"
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-foreground">
                  Inscrição estadual
                </label>
                <Input
                  type="text"
                  value={inscricaoEstadual}
                  onChange={(e) => setInscricaoEstadual(e.target.value)}
                  className="w-full mt-1"
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-foreground">
                  CNPJ
                </label>
                <Input
                  type="text"
                  value={cnpj}
                  onChange={(e) => setCnpj(e.target.value)}
                  className="w-full mt-1"
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-foreground">
                  Contato
                </label>
                <Input
                  type="text"
                  value={contato}
                  onChange={(e) => setContato(e.target.value)}
                  className="w-full mt-1"
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-foreground">
                  Endereço
                </label>
                <Input
                  type="text"
                  value={endereco}
                  onChange={(e) => setEndereco(e.target.value)}
                  className="w-full mt-1"
                />
              </div>

              <div className="flex justify-end gap-3 pt-2">
                <Button variant="outline"
                  type="button"
                  onClick={onClose}>
                  Cancelar
                </Button>
                <Button
                  type="submit"
                  disabled={isSubmitting}>
                  {isSubmitting ? (
                    <span className="flex items-center gap-2">
                      <Loader2 className="h-4 w-4 animate-spin" />
                      Salvando...
                    </span>
                  ) : (
                    "Salvar"
                  )}
                </Button>
              </div>
            </form>
          </div>
        </div>
      </div>
    </div>
  );
}
