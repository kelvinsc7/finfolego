import {
  Caderneta,
  Cartao,
  ContaFixa,
  ContextoFinanceiro,
  Divisao,
  Familia,
  Lancamento,
  PagamentoCaderneta,
  PagamentoFatura,
  ReajusteFixo,
  ReajusteSalario,
} from "@/types/financeiro";
import { adicionarMesesCompetencia, diasAteProximoPagamento } from "./format";

export function salarioPrevistoEfetivo(
  familia: Familia,
  competencia: string,
  reajustes: ReajusteSalario[]
): number {
  const aplicaveis = reajustes
    .filter((r) => r.rsa_competencia_inicio <= competencia)
    .sort((a, b) =>
      b.rsa_competencia_inicio.localeCompare(a.rsa_competencia_inicio)
    );

  if (aplicaveis.length > 0) {
    return Number(aplicaveis[0].rsa_valor_novo);
  }
  return Number(familia.fam_salario_previsto || 0);
}

export function valorEfetivoContaFixa(
  fix: ContaFixa,
  competencia: string,
  reajustes: ReajusteFixo[]
): number {
  const aplicaveis = reajustes
    .filter(
      (r) =>
        r.rea_fix_id === fix.fix_id && r.rea_competencia_inicio <= competencia
    )
    .sort((a, b) =>
      b.rea_competencia_inicio.localeCompare(a.rea_competencia_inicio)
    );

  if (aplicaveis.length > 0) {
    return Number(aplicaveis[0].rea_valor_novo);
  }
  return Number(fix.fix_valor_previsto);
}

export interface ResumoCartao {
  cartao: Cartao;
  totalBruto: number;
  parteTerceiros: number;
  parteCasal: number;
  totalAvistaCasal: number;
  totalParceladoCasal: number;
  percentualTeto: number;
  faturaPaga: boolean;
  valorPagoFatura: number;
  pagamentosFatura: PagamentoFatura[];
  lancamentos: Lancamento[];
}

export interface ResumoCaderneta {
  caderneta: Caderneta;
  comprasMes: number;
  pagoNoMes: number;
  saldoDevedorAtual: number;
  lancamentosMes: Lancamento[];
  pagamentosMes: PagamentoCaderneta[];
}

function diffMesesCompetencia(compInicio: string, compAlvo: string): number {
  const [a1, m1] = compInicio.split("-").map(Number);
  const [a2, m2] = compAlvo.split("-").map(Number);
  return (a2 - a1) * 12 + (m2 - m1);
}

export interface ItemContaFixaMes {
  contaFixa: ContaFixa;
  valorEsperado: number;
  valorDefinidoPendente: boolean;
  pago: boolean;
  valorPago: number;
  parcelaAtual?: number;
  totalParcelas?: number;
  saldoRestanteEmprestimo?: number;
  lancamento?: Lancamento;
  historicoReajustes: ReajusteFixo[];
}

export interface ItemAcertoTerceiro {
  divisao: Divisao;
  lancamento: Lancamento;
  cartao?: Cartao;
}

export interface ResumoFinanceiroMes {
  competencia: string;
  entradasRecebidas: number;
  baseRenda: number;
  usandoSalarioPrevisto: boolean;
  totalDespesasMes: number;
  totalContasFixas: number;
  totalContasFixasPagas: number;
  totalFaturasBruto: number;
  totalFaturasCasal: number;
  totalFaturasTerceiros: number;
  totalCreditoAvistaCasal: number;
  totalCreditoParceladoCasal: number;
  totalCadernetasAberto: number;
  totalCadernetasPagoMes: number;
  totalCadernetasMes: number;
  gastosAvistaConta: number;
  enviadoCaixinhas: number;
  saldoLivreReal: number;
  diasRestantes: number;
  limiteDiarioSugerido: number;
  faturasPorCartao: ResumoCartao[];
  resumoCadernetas: ResumoCaderneta[];
  contasFixasMes: ItemContaFixaMes[];
  acertosTerceiros: ItemAcertoTerceiro[];
  totalAReceberTerceiros: number;
  totalRecebidoTerceiros: number;
  projecaoParcelas: { competencia: string; totalCasal: number; totalBruto: number }[];
  saldoPorConta: Record<string, number>;
}

export function calcularResumoMes(
  ctx: ContextoFinanceiro,
  competencia: string
): ResumoFinanceiroMes {
  const divisoesPorLan = new Map<string, Divisao[]>();
  for (const d of ctx.divisoes) {
    const arr = divisoesPorLan.get(d.div_lan_id) ?? [];
    arr.push(d);
    divisoesPorLan.set(d.div_lan_id, arr);
  }

  const lancamentosMes = ctx.lancamentos.filter(
    (l) => l.lan_competencia === competencia
  );

  const compInicioFamilia = ctx.familia.fam_competencia_inicio || "2027-01";
  const antesDoInicio = competencia < compInicioFamilia;

  // 1. Entradas do mês (sempre dinheiro REAL lançado — sem inflar com previsão)
  const entradasRecebidas = lancamentosMes
    .filter((l) => l.lan_tipo === "entrada")
    .reduce((acc, l) => acc + Number(l.lan_valor), 0);

  const usandoSalarioPrevisto = false;
  const baseRenda = entradasRecebidas;

  // 2. Contas Fixas e Empréstimos do mês (com reajustes, valor pendente, mês de início e término de parcelas)
  const contasFixasMes: ItemContaFixaMes[] = ctx.contasFixas
    .filter((f) => {
      if (!f.fix_ativa) return false;
      const inicioConta = f.fix_competencia_inicio || compInicioFamilia;
      if (competencia < inicioConta) return false;
      if (f.fix_total_parcelas && f.fix_total_parcelas > 0) {
        const diff = diffMesesCompetencia(inicioConta, competencia);
        const parcela = (f.fix_parcela_inicial || 1) + diff;
        if (parcela > f.fix_total_parcelas) return false;
      }
      return true;
    })
    .sort((a, b) => a.fix_dia_vencimento - b.fix_dia_vencimento)
    .map((fix) => {
      const inicioConta = fix.fix_competencia_inicio || compInicioFamilia;
      const valorBase = valorEfetivoContaFixa(
        fix,
        competencia,
        ctx.reajustesFixos
      );
      const lanc = lancamentosMes.find((l) => l.lan_fix_id === fix.fix_id);
      const pago = Boolean(lanc && lanc.lan_status === "pago");
      const valorDefinidoPendente = Boolean(lanc && lanc.lan_status === "pendente");
      const valorEsperado = lanc ? Number(lanc.lan_valor) : valorBase;
      const historicoReajustes = ctx.reajustesFixos
        .filter((r) => r.rea_fix_id === fix.fix_id)
        .sort((a, b) =>
          b.rea_competencia_inicio.localeCompare(a.rea_competencia_inicio)
        );

      let parcelaAtual: number | undefined;
      let totalParcelas: number | undefined;
      let saldoRestanteEmprestimo: number | undefined;

      if (fix.fix_total_parcelas && fix.fix_total_parcelas > 0) {
        const diff = diffMesesCompetencia(inicioConta, competencia);
        parcelaAtual = (fix.fix_parcela_inicial || 1) + diff;
        totalParcelas = fix.fix_total_parcelas;
        const parcelasFaltando = Math.max(
          0,
          totalParcelas - parcelaAtual + (pago ? 0 : 1)
        );
        saldoRestanteEmprestimo = parcelasFaltando * valorEsperado;
      }

      return {
        contaFixa: fix,
        valorEsperado,
        valorDefinidoPendente,
        pago,
        valorPago: pago && lanc ? Number(lanc.lan_valor) : 0,
        parcelaAtual,
        totalParcelas,
        saldoRestanteEmprestimo,
        lancamento: lanc,
        historicoReajustes,
      };
    });

  const totalContasFixas = contasFixasMes.reduce(
    (acc, item) => acc + (item.pago ? item.valorPago : item.valorEsperado),
    0
  );
  const totalContasFixasPagas = contasFixasMes
    .filter((i) => i.pago)
    .reduce((acc, i) => acc + i.valorPago, 0);

  // 3. Cartões de crédito
  const faturasPorCartao: ResumoCartao[] = ctx.cartoes
    .filter((c) => c.car_ativo)
    .sort((a, b) => Number(b.car_principal) - Number(a.car_principal))
    .map((cartao) => {
      const lans = lancamentosMes.filter(
        (l) =>
          l.lan_car_id === cartao.car_id &&
          l.lan_forma_pagamento === "credito" &&
          l.lan_tipo === "saida"
      );

      let totalBruto = 0;
      let parteTerceiros = 0;
      let totalAvistaCasal = 0;
      let totalParceladoCasal = 0;

      for (const l of lans) {
        const val = Number(l.lan_valor);
        const divs = divisoesPorLan.get(l.lan_id) ?? [];
        const valTerceiros = divs.reduce((s, d) => s + Number(d.div_valor), 0);
        const valCasal = Math.max(0, val - valTerceiros);

        totalBruto += val;
        parteTerceiros += valTerceiros;
        if (l.lan_parcela_total > 1) {
          totalParceladoCasal += valCasal;
        } else {
          totalAvistaCasal += valCasal;
        }
      }

      const parteCasal = Math.max(0, totalBruto - parteTerceiros);
      const teto = Number(cartao.car_teto_mensal || 0);
      const percentualTeto = teto > 0 ? (parteCasal / teto) * 100 : 0;

      const pagsFatura = (ctx.pagamentosFatura ?? []).filter(
        (p) => p.pfa_car_id === cartao.car_id && p.pfa_competencia === competencia
      );
      const valorPagoFatura = pagsFatura.reduce(
        (s, p) => s + Number(p.pfa_valor),
        0
      );
      const faturaPaga = pagsFatura.length > 0 && valorPagoFatura > 0;

      return {
        cartao,
        totalBruto,
        parteTerceiros,
        parteCasal,
        totalAvistaCasal,
        totalParceladoCasal,
        percentualTeto,
        faturaPaga,
        valorPagoFatura,
        pagamentosFatura: pagsFatura,
        lancamentos: lans,
      };
    });

  const totalFaturasBruto = faturasPorCartao.reduce((a, f) => a + f.totalBruto, 0);
  const totalFaturasCasal = faturasPorCartao.reduce((a, f) => a + f.parteCasal, 0);
  const totalFaturasTerceiros = faturasPorCartao.reduce(
    (a, f) => a + f.parteTerceiros,
    0
  );
  const totalCreditoAvistaCasal = faturasPorCartao.reduce(
    (a, f) => a + f.totalAvistaCasal,
    0
  );
  const totalCreditoParceladoCasal = faturasPorCartao.reduce(
    (a, f) => a + f.totalParceladoCasal,
    0
  );

  // 4. Cadernetas / Fiado (ex: Mercadinho)
  const resumoCadernetas: ResumoCaderneta[] = ctx.cadernetas
    .filter((c) => c.cad_ativa)
    .map((cad) => {
      const todasCompras = ctx.lancamentos.filter(
        (l) =>
          l.lan_cad_id === cad.cad_id &&
          l.lan_forma_pagamento === "fiado" &&
          l.lan_tipo === "saida"
      );
      const lancamentosCadMes = todasCompras.filter(
        (l) => l.lan_competencia === competencia
      );
      const todosPagamentos = ctx.pagamentosCaderneta.filter(
        (p) => p.pca_cad_id === cad.cad_id
      );
      const pagamentosMes = todosPagamentos.filter(
        (p) => p.pca_competencia === competencia
      );

      const comprasAcumuladas = todasCompras.reduce(
        (s, l) => s + Number(l.lan_valor),
        0
      );
      const pagamentosAcumulados = todosPagamentos.reduce(
        (s, p) => s + Number(p.pca_valor),
        0
      );
      const comprasMes = lancamentosCadMes.reduce(
        (s, l) => s + Number(l.lan_valor),
        0
      );
      const pagoNoMes = pagamentosMes.reduce(
        (s, p) => s + Number(p.pca_valor),
        0
      );
      const saldoDevedorAtual = Math.max(0, comprasAcumuladas - pagamentosAcumulados);

      return {
        caderneta: cad,
        comprasMes,
        pagoNoMes,
        saldoDevedorAtual,
        lancamentosMes: lancamentosCadMes,
        pagamentosMes,
      };
    });

  const totalCadernetasAberto = resumoCadernetas.reduce(
    (s, c) => s + c.saldoDevedorAtual,
    0
  );
  const totalCadernetasPagoMes = resumoCadernetas.reduce(
    (s, c) => s + c.pagoNoMes,
    0
  );
  const totalCadernetasMes = totalCadernetasAberto + totalCadernetasPagoMes;

  // 5. Gastos à vista na conta/carteira (Pix, Débito, Dinheiro, Boleto que não são conta fixa nem fiado)
  const gastosAvistaConta = lancamentosMes
    .filter(
      (l) =>
        l.lan_tipo === "saida" &&
        l.lan_forma_pagamento !== "credito" &&
        l.lan_forma_pagamento !== "fiado" &&
        !l.lan_fix_id
    )
    .reduce((acc, l) => {
      const divs = divisoesPorLan.get(l.lan_id) ?? [];
      const valTerceiros = divs.reduce((s, d) => s + Number(d.div_valor), 0);
      return acc + Math.max(0, Number(l.lan_valor) - valTerceiros);
    }, 0);

  // 6. Transferências para Caixinhas no mês
  const caixinhaIds = new Set(
    ctx.contas.filter((c) => c.con_tipo === "caixinha").map((c) => c.con_id)
  );
  const enviadoCaixinhas = lancamentosMes
    .filter(
      (l) =>
        l.lan_tipo === "transferencia" &&
        l.lan_con_destino_id &&
        caixinhaIds.has(l.lan_con_destino_id)
    )
    .reduce((acc, l) => acc + Number(l.lan_valor), 0);

  // 7. Total Despesas & Saldo Livre Real
  const totalDespesasMes =
    totalContasFixas +
    totalFaturasCasal +
    totalCadernetasMes +
    gastosAvistaConta;

  const saldoLivreReal = baseRenda - totalDespesasMes - enviadoCaixinhas;

  const diasRestantes = diasAteProximoPagamento(ctx.familia.fam_dia_pagamento);
  const limiteDiarioSugerido = Math.max(0, saldoLivreReal / diasRestantes);

  // 8. Reembolsos de terceiros no mês
  const cartaoMap = new Map(ctx.cartoes.map((c) => [c.car_id, c]));
  const acertosTerceiros: ItemAcertoTerceiro[] = [];
  for (const l of lancamentosMes) {
    const divs = divisoesPorLan.get(l.lan_id) ?? [];
    for (const d of divs) {
      acertosTerceiros.push({
        divisao: d,
        lancamento: l,
        cartao: l.lan_car_id ? cartaoMap.get(l.lan_car_id) : undefined,
      });
    }
  }
  const totalAReceberTerceiros = acertosTerceiros
    .filter((a) => !a.divisao.div_pago)
    .reduce((s, a) => s + Number(a.divisao.div_valor), 0);
  const totalRecebidoTerceiros = acertosTerceiros
    .filter((a) => a.divisao.div_pago)
    .reduce((s, a) => s + Number(a.divisao.div_valor), 0);

  // 9. Projeção dos próximos 6 meses (desmame do cartão)
  const projecaoParcelas = Array.from({ length: 6 }, (_, i) => {
    const comp = adicionarMesesCompetencia(competencia, i);
    const lansComp = ctx.lancamentos.filter(
      (l) =>
        l.lan_competencia === comp &&
        l.lan_forma_pagamento === "credito" &&
        l.lan_tipo === "saida"
    );
    let totalBruto = 0;
    let totalCasal = 0;
    for (const l of lansComp) {
      const val = Number(l.lan_valor);
      const divs = divisoesPorLan.get(l.lan_id) ?? [];
      const ter = divs.reduce((s, d) => s + Number(d.div_valor), 0);
      totalBruto += val;
      totalCasal += Math.max(0, val - ter);
    }
    return { competencia: comp, totalCasal, totalBruto };
  });

  // 10. Saldo acumulado por conta (inclui pagamentos de caderneta!)
  const saldoPorConta: Record<string, number> = {};
  for (const c of ctx.contas) {
    saldoPorConta[c.con_id] = Number(c.con_saldo_inicial || 0);
  }
  for (const l of ctx.lancamentos) {
    if (l.lan_status !== "pago") continue;
    const val = Number(l.lan_valor);
    if (
      l.lan_tipo === "entrada" &&
      l.lan_con_id &&
      saldoPorConta[l.lan_con_id] !== undefined
    ) {
      saldoPorConta[l.lan_con_id] += val;
    } else if (
      l.lan_tipo === "saida" &&
      l.lan_forma_pagamento !== "credito" &&
      l.lan_forma_pagamento !== "fiado" &&
      l.lan_con_id &&
      saldoPorConta[l.lan_con_id] !== undefined
    ) {
      saldoPorConta[l.lan_con_id] -= val;
    } else if (l.lan_tipo === "transferencia") {
      if (l.lan_con_id && saldoPorConta[l.lan_con_id] !== undefined) {
        saldoPorConta[l.lan_con_id] -= val;
      }
      if (l.lan_con_destino_id && saldoPorConta[l.lan_con_destino_id] !== undefined) {
        saldoPorConta[l.lan_con_destino_id] += val;
      }
    }
  }
  for (const p of ctx.pagamentosCaderneta) {
    if (p.pca_con_id && saldoPorConta[p.pca_con_id] !== undefined) {
      saldoPorConta[p.pca_con_id] -= Number(p.pca_valor);
    }
  }
  for (const p of ctx.pagamentosFatura ?? []) {
    if (p.pfa_con_id && saldoPorConta[p.pfa_con_id] !== undefined) {
      saldoPorConta[p.pfa_con_id] -= Number(p.pfa_valor);
    }
  }

  return {
    competencia,
    entradasRecebidas,
    baseRenda,
    usandoSalarioPrevisto,
    totalDespesasMes,
    totalContasFixas,
    totalContasFixasPagas,
    totalFaturasBruto,
    totalFaturasCasal,
    totalFaturasTerceiros,
    totalCreditoAvistaCasal,
    totalCreditoParceladoCasal,
    totalCadernetasAberto,
    totalCadernetasPagoMes,
    totalCadernetasMes,
    gastosAvistaConta,
    enviadoCaixinhas,
    saldoLivreReal,
    diasRestantes,
    limiteDiarioSugerido,
    faturasPorCartao,
    resumoCadernetas,
    contasFixasMes,
    acertosTerceiros,
    totalAReceberTerceiros,
    totalRecebidoTerceiros,
    projecaoParcelas,
    saldoPorConta,
  };
}
