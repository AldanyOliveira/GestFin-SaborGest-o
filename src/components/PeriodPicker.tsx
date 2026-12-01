import { ChevronLeft, ChevronRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { MESES_LONGOS, stepPeriod, todayBR, type Period } from "@/lib/br";

export function PeriodPicker({ value, onChange }: { value: Period; onChange: (p: Period) => void }) {
  const y0 = +todayBR().slice(0, 4);
  const years = Array.from(new Set([...Array.from({ length: 7 }, (_, i) => y0 - 4 + i), value.year])).sort();
  return (
    <div className="flex flex-wrap items-center gap-2">
      <Button variant="outline" size="icon" aria-label="Período anterior" onClick={() => onChange(stepPeriod(value, -1))}><ChevronLeft className="h-4 w-4" /></Button>
      <Select value={String(value.month)} onValueChange={(v) => onChange({ ...value, month: +v })}>
        <SelectTrigger className="w-[150px]" aria-label="Mês"><SelectValue /></SelectTrigger>
        <SelectContent>
          <SelectItem value="0">Ano inteiro</SelectItem>
          {MESES_LONGOS.map((m, i) => <SelectItem key={m} value={String(i + 1)}>{m}</SelectItem>)}
        </SelectContent>
      </Select>
      <Select value={String(value.year)} onValueChange={(v) => onChange({ ...value, year: +v })}>
        <SelectTrigger className="w-[100px]" aria-label="Ano"><SelectValue /></SelectTrigger>
        <SelectContent>{years.map((y) => <SelectItem key={y} value={String(y)}>{y}</SelectItem>)}</SelectContent>
      </Select>
      <Button variant="outline" size="icon" aria-label="Próximo período" onClick={() => onChange(stepPeriod(value, 1))}><ChevronRight className="h-4 w-4" /></Button>
    </div>
  );
}
