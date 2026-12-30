export function formatarMoeda(valor: number): string {
  return new Intl.NumberFormat("pt-BR", {
    style: "currency",
    currency: "BRL",
  }).format(valor || 0);
}

export function formatarDataCurta(dataIso: string): string {
  if (!dataIso) return "";
  const [ano, mes, dia] = dataIso.split("T")[0].split("-");
  if (!ano || !mes || !dia) return dataIso;
  return `${dia}/${mes}`;
}

export function competenciaAtual(diaPagamento = 30): string {
  const hoje = new Date();
  let ano = hoje.getFullYear();
  let mes = hoje.getMonth() + 1;

  // Se já passou ou é o dia do pagamento (ex: dia 30), o ciclo financeiro já é o mês seguinte
  if (hoje.getDate() >= diaPagamento && diaPagamento >= 25) {
    mes += 1;
    if (mes > 12) {
      mes = 1;
      ano += 1;
    }
  }

  return `${ano}-${String(mes).padStart(2, "0")}`;
}

export function adicionarMesesCompetencia(competencia: string, delta: number): string {
  const [anoStr, mesStr] = competencia.split("-");
  const data = new Date(Number(anoStr), Number(mesStr) - 1 + delta, 1);
  return `${data.getFullYear()}-${String(data.getMonth() + 1).padStart(2, "0")}`;
}

export function formatarCompetencia(competencia: string): string {
  const [anoStr, mesStr] = competencia.split("-");
  const meses = [
    "Janeiro",
    "Fevereiro",
    "Março",
    "Abril",
    "Maio",
    "Junho",
    "Julho",
    "Agosto",
    "Setembro",
    "Outubro",
    "Novembro",
    "Dezembro",
  ];
  const idx = Number(mesStr) - 1;
  return `${meses[idx] ?? mesStr} ${anoStr}`;
}

export function calcularCompetenciaCartao(dataCompra: string, diaFechamento: number): string {
  const [anoStr, mesStr, diaStr] = dataCompra.split("-");
  let ano = Number(anoStr);
  let mes = Number(mesStr);
  const dia = Number(diaStr);

  // Compras a partir do dia de fechamento entram na fatura do mês seguinte
  if (dia >= diaFechamento) {
    mes += 1;
    if (mes > 12) {
      mes = 1;
      ano += 1;
    }
  }
  return `${ano}-${String(mes).padStart(2, "0")}`;
}

export function diasAteProximoPagamento(diaPagamento = 30): number {
  const hoje = new Date();
  const ano = hoje.getFullYear();
  const mes = hoje.getMonth();
  const diaHoje = hoje.getDate();

  let proximo: Date;
  if (diaHoje < diaPagamento) {
    const ultimoDiaMes = new Date(ano, mes + 1, 0).getDate();
    proximo = new Date(ano, mes, Math.min(diaPagamento, ultimoDiaMes));
  } else {
    const ultimoDiaProxMes = new Date(ano, mes + 2, 0).getDate();
    proximo = new Date(ano, mes + 1, Math.min(diaPagamento, ultimoDiaProxMes));
  }

  const diffMs = proximo.getTime() - new Date(ano, mes, diaHoje).getTime();
  return Math.max(1, Math.ceil(diffMs / (1000 * 60 * 60 * 24)));
}

export function hojeIso(): string {
  const d = new Date();
  const ano = d.getFullYear();
  const mes = String(d.getMonth() + 1).padStart(2, "0");
  const dia = String(d.getDate()).padStart(2, "0");
  return `${ano}-${mes}-${dia}`;
}
