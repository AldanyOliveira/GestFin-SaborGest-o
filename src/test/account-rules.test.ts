import { describe, expect, it } from "vitest";
import { accountAccessError } from "../../supabase/functions/_shared/account-rules";
const group = { id: "grupo-1", ativo: true };
const company = { id: "loja-1", grupo_id: "grupo-1", ativo: true };
describe("Criação de contas pelo MASTER", () => {
  it.each(["diretor", "admin", "operador"])("nega criação por não MASTER: %s", role => {
    expect(accountAccessError(false, { role, grupoId: group.id, empresaId: company.id }, group, company)).toBe("Apenas MASTER pode criar contas");
  });
  it("exige grupo para cada nova conta", () => {
    expect(accountAccessError(true, { role: "diretor", grupoId: "" }, null, null)).toBe("Selecione um grupo ativo");
  });
  it("vincula diretor ao grupo sem exigir loja", () => {
    expect(accountAccessError(true, { role: "diretor", grupoId: group.id }, group, null)).toBeNull();
  });
  it.each(["admin", "operador"])("exige loja do mesmo grupo para %s", role => {
    expect(accountAccessError(true, { role, grupoId: group.id, empresaId: company.id }, group, { ...company, grupo_id: "grupo-2" })).toBe("Selecione uma empresa ativa pertencente ao grupo");
    expect(accountAccessError(true, { role, grupoId: group.id, empresaId: company.id }, group, company)).toBeNull();
  });
});