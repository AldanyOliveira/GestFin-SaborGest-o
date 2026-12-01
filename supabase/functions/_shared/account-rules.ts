export type AccountRole = "diretor" | "admin" | "operador";
export function accountAccessError(
  isMaster: boolean,
  input: { role: string; grupoId: string; empresaId?: string },
  group: { id: string; ativo: boolean } | null,
  company: { id: string; grupo_id: string | null; ativo: boolean } | null,
) {
  if (!isMaster) return "Apenas MASTER pode criar contas";
  if (!["diretor", "admin", "operador"].includes(input.role)) return "Perfil inválido";
  if (!input.grupoId || !group?.ativo || group.id !== input.grupoId) return "Selecione um grupo ativo";
  if (input.role !== "diretor" && (!company?.ativo || company.id !== input.empresaId || company.grupo_id !== input.grupoId)) {
    return "Selecione uma empresa ativa pertencente ao grupo";
  }
  return null;
}