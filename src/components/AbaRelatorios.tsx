"use client";

import { useMemo } from "react";
import { ContextoFinanceiro } from "@/types/financeiro";
import { calcularResumoMes, ResumoFinanceiroMes } from "@/lib/calculos";
import { adicionarMesesCompetencia, formatarMoeda } from "@/lib/format";
import { exportarLancamentosCSV } from "@/lib/importador";
import {
  BarChart3,
  Download,
  Upload,
  PieChart,
  Users,
  Wallet,
} from "lucide-react";

interface Props {
  ctx: ContextoFinanceiro;
  resumo: ResumoFinanceiroMes;
  onAbrirImportacao: () => void;
}

export function AbaRelatorios({ ctx, resumo, onAbrirImportacao }: Props) {
  const categoriasMap = useMemo(
    () => new Map(ctx.categorias.map((c) => [c.cat_id, c])),
    [ctx.categorias]
  );
  const membrosMap = useMemo(
    () => new Map(ctx.membros.map((m) => [m.usu_id, m])),
    [ctx.membros]
  );
  const contasMap = useMemo(
    () => new Map(ctx.contas.map((c) => [c.con_id, c.con_nome])),
    [ctx.contas]
  );
  const cartoesMap = useMemo(
    () => new Map(ctx.cartoes.map((c) => [c.car_id, c.car_nome])),
    [ctx.cartoes]
  );

  // 1. Evolução dos últimos 6 meses (até a competência atual)
  const evolucao6Meses = useMemo(() => {
    return Array.from({ length: 6 }, (_, i) => {
      const comp = adicionarMesesCompetencia(resumo.competencia, i - 5);
      const r = calcularResumoMes(ctx, comp);
      return {
        competencia: comp,
        entradas: r.baseRenda,
        despesas: r.totalDespesasMes,
        cartoes: r.totalFaturasCasal,
        saldoLivre: r.saldoLivreReal,
      };
    });
  }, [ctx, resumo.competencia]);

  const maxEvolucao = Math.max(
    1,
    ...evolucao6Meses.flatMap((m) => [m.entradas, m.despesas])
  );

  // 2. Gastos por Categoria no mês (saídas reais do casal)
  const gastosPorCategoria = useMemo(() => {
    const divisoesPorLan = new Map<string, number>();
    for (const d of ctx.divisoes) {
      divisoesPorLan.set(
        d.div_lan_id,
        (divisoesPorLan.get(d.div_lan_id) ?? 0) + Number(d.div_valor)
      );
    }

    const totais = new Map<string, { nome: string; cor: string; valor: number }>();
    const lansMes = ctx.lancamentos.filter(
      (l) => l.lan_competencia === resumo.competencia && l.lan_tipo === "saida"
    );

    for (const l of lansMes) {
      const parteTerceiro = divisoesPorLan.get(l.lan_id) ?? 0;
      const valorCasal = Math.max(0, Number(l.lan_valor) - parteTerceiro);
      if (valorCasal <= 0) continue;

      const cat = l.lan_cat_id ? categoriasMap.get(l.lan_cat_id) : undefined;
      const chave = cat?.cat_id ?? "sem-cat";
      const atual = totais.get(chave) ?? {
        nome: cat?.cat_nome ?? "Sem categoria",
        cor: cat?.cat_cor ?? "#94a3b8",
        valor: 0,
      };
      atual.valor += valorCasal;
      totais.set(chave, atual);
    }

    return Array.from(totais.values()).sort((a, b) => b.valor - a.valor);
  }, [ctx.lancamentos, ctx.divisoes, resumo.competencia, categoriasMap]);

  const totalCategorias = gastosPorCategoria.reduce((s, c) => s + c.valor, 0);

  // 3. Gastos por Forma de Pagamento
  const gastosPorForma = useMemo(() => {
    const labels: Record<string, { nome: string; cor: string }> = {
      credito: { nome: "Cartão de Crédito", cor: "#6366f1" },
      pix: { nome: "Pix", cor: "#10b981" },
      debito: { nome: "Débito", cor: "#0ea5e9" },
      dinheiro: { nome: "Dinheiro (Carteira)", cor: "#16a34a" },
      fiado: { nome: "Caderneta (Fiado)", cor: "#f59e0b" },
      boleto: { nome: "Boleto", cor: "#64748b" },
    };

    const mapa = new Map<string, number>();
    const lansMes = ctx.lancamentos.filter(
      (l) => l.lan_competencia === resumo.competencia && l.lan_tipo === "saida"
    );
    for (const l of lansMes) {
      mapa.set(
        l.lan_forma_pagamento,
        (mapa.get(l.lan_forma_pagamento) ?? 0) + Number(l.lan_valor)
      );
    }

    return Array.from(mapa.entries())
      .map(([forma, valor]) => ({
        forma,
        nome: labels[forma]?.nome ?? forma,
        cor: labels[forma]?.cor ?? "#64748b",
        valor,
      }))
      .sort((a, b) => b.valor - a.valor);
  }, [ctx.lancamentos, resumo.competencia]);

  // 4. Gastos por Pessoa (Quem lançou)
  const gastosPorPessoa = useMemo(() => {
    const mapa = new Map<string, { nome: string; cor: string; valor: number; qtd: number }>();
    const lansMes = ctx.lancamentos.filter(
      (l) => l.lan_competencia === resumo.competencia && l.lan_tipo === "saida"
    );
    for (const l of lansMes) {
      const m = l.lan_usu_id ? membrosMap.get(l.lan_usu_id) : undefined;
      const key = m?.usu_id ?? "desconhecido";
      const atual = mapa.get(key) ?? {
        nome: m?.usu_nome ?? "Não identificado",
        cor: m?.usu_avatar_cor ?? "#64748b",
        valor: 0,
        qtd: 0,
      };
      atual.valor += Number(l.lan_valor);
      atual.qtd += 1;
      mapa.set(key, atual);
    }
    return Array.from(mapa.values()).sort((a, b) => b.valor - a.valor);
  }, [ctx.lancamentos, resumo.competencia, membrosMap]);

  function handleExportarMes() {
    const lansMes = ctx.lancamentos
      .filter((l) => l.lan_competencia === resumo.competencia)
      .sort((a, b) => a.lan_data.localeCompare(b.lan_data));

    const catNomes = new Map(ctx.categorias.map((c) => [c.cat_id, c.cat_nome]));
    const memNomes = new Map(ctx.membros.map((m) => [m.usu_id, m.usu_nome]));

    exportarLancamentosCSV(
      lansMes,
      catNomes,
      memNomes,
      contasMap,
      cartoesMap,
      `financeiro-${resumo.competencia}.csv`
    );
  }

  return (
    <div className="space-y-5">
      {/* Cabeçalho com Ações de Importar e Exportar */}
      <div className="flex items-center justify-between flex-wrap gap-3">
        <div>
          <h2 className="text-lg font-bold text-slate-900">
            Relatórios & Importação
          </h2>
          <p className="text-xs text-slate-500">
            Análise visual do mês, evolução de 6 meses, importação CSV/OFX e exportação
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            onClick={onAbrirImportacao}
            className="px-3.5 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold flex items-center gap-1.5 cursor-pointer shadow-sm"
          >
            <Upload className="w-4 h-4" />
            Importar CSV/OFX
          </button>
          <button
            onClick={handleExportarMes}
            className="px-3.5 py-2 rounded-xl bg-white hover:bg-slate-50 border border-slate-200 text-slate-700 text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
          >
            <Download className="w-4 h-4 text-emerald-600" />
            Exportar Planilha
          </button>
        </div>
      </div>

      {/* Evolução Mensal (6 meses): Entradas vs Despesas vs Cartões */}
      <div className="bg-white rounded-2xl p-5 border border-slate-100 shadow-sm">
        <div className="flex items-center justify-between flex-wrap gap-2 mb-4">
          <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
            <BarChart3 className="w-4 h-4 text-emerald-600" />
            Evolução Mensal (Últimos 6 meses)
          </h3>
          <div className="flex items-center gap-3 text-[11px] font-medium text-slate-500">
            <span className="flex items-center gap-1">
              <span className="w-2.5 h-2.5 rounded-xs bg-emerald-500" /> Entradas
            </span>
            <span className="flex items-center gap-1">
              <span className="w-2.5 h-2.5 rounded-xs bg-rose-400" /> Despesas
            </span>
            <span className="flex items-center gap-1">
              <span className="w-2.5 h-2.5 rounded-xs bg-indigo-500" /> Cartões
            </span>
          </div>
        </div>

        <div className="grid grid-cols-6 gap-2 sm:gap-4 items-end h-44 pt-4">
          {evolucao6Meses.map((m) => {
            const hEnt = Math.max(4, (m.entradas / maxEvolucao) * 100);
            const hDesp = Math.max(4, (m.despesas / maxEvolucao) * 100);
            const hCart = Math.max(2, (m.cartoes / maxEvolucao) * 100);
            const [ano, mes] = m.competencia.split("-");
            const atual = m.competencia === resumo.competencia;

            return (
              <div
                key={m.competencia}
                className="flex flex-col items-center h-full justify-end gap-1.5"
              >
                <div className="w-full flex items-end justify-center gap-1 h-32">
                  <div
                    title={`Entradas: ${formatarMoeda(m.entradas)}`}
                    className="w-2.5 sm:w-3.5 rounded-t bg-emerald-500 transition-all"
                    style={{ height: `${m.entradas > 0 ? hEnt : 2}%` }}
                  />
                  <div
                    title={`Despesas: ${formatarMoeda(m.despesas)}`}
                    className="w-2.5 sm:w-3.5 rounded-t bg-rose-400 transition-all"
                    style={{ height: `${m.despesas > 0 ? hDesp : 2}%` }}
                  />
                  <div
                    title={`Cartões: ${formatarMoeda(m.cartoes)}`}
                    className="w-2.5 sm:w-3.5 rounded-t bg-indigo-500 transition-all"
                    style={{ height: `${m.cartoes > 0 ? hCart : 2}%` }}
                  />
                </div>
                <span
                  className={`text-[10px] font-semibold ${
                    atual ? "text-emerald-700 font-bold" : "text-slate-400"
                  }`}
                >
                  {mes}/{ano.slice(2)}
                </span>
              </div>
            );
          })}
        </div>
      </div>

      {/* Grid Desktop: Categorias + Formas de Pagamento / Membros */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {/* Gastos por Categoria */}
        <div className="bg-white rounded-2xl p-5 border border-slate-100 shadow-sm">
          <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2 mb-4">
            <PieChart className="w-4 h-4 text-indigo-600" />
            Gastos por Categoria (Parte de Vocês)
          </h3>

          {gastosPorCategoria.length === 0 ? (
            <p className="text-xs text-slate-400 py-6 text-center">
              Nenhuma saída registrada neste mês.
            </p>
          ) : (
            <div className="space-y-3">
              {gastosPorCategoria.map((c) => {
                const pct =
                  totalCategorias > 0 ? (c.valor / totalCategorias) * 100 : 0;
                return (
                  <div key={c.nome}>
                    <div className="flex items-center justify-between text-xs mb-1">
                      <span className="font-semibold text-slate-700 flex items-center gap-1.5">
                        <span
                          className="w-2.5 h-2.5 rounded-full"
                          style={{ backgroundColor: c.cor }}
                        />
                        {c.nome}
                      </span>
                      <span className="font-bold text-slate-900">
                        {formatarMoeda(c.valor)}{" "}
                        <span className="text-slate-400 font-normal">
                          ({Math.round(pct)}%)
                        </span>
                      </span>
                    </div>
                    <div className="h-2 rounded-full bg-slate-100 overflow-hidden">
                      <div
                        className="h-full rounded-full transition-all"
                        style={{
                          width: `${pct}%`,
                          backgroundColor: c.cor,
                        }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Coluna direita: Forma de Pagamento + Quem Lançou */}
        <div className="space-y-4">
          <div className="bg-white rounded-2xl p-5 border border-slate-100 shadow-sm">
            <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2 mb-3">
              <Wallet className="w-4 h-4 text-emerald-600" />
              Por Forma de Pagamento
            </h3>
            {gastosPorForma.length === 0 ? (
              <p className="text-xs text-slate-400 py-4 text-center">
                Sem dados neste mês.
              </p>
            ) : (
              <div className="space-y-2.5">
                {gastosPorForma.map((f) => (
                  <div
                    key={f.forma}
                    className="flex items-center justify-between text-xs"
                  >
                    <span className="font-medium text-slate-700 flex items-center gap-2">
                      <span
                        className="w-2.5 h-2.5 rounded-full"
                        style={{ backgroundColor: f.cor }}
                      />
                      {f.nome}
                    </span>
                    <span className="font-bold text-slate-900">
                      {formatarMoeda(f.valor)}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="bg-white rounded-2xl p-5 border border-slate-100 shadow-sm">
            <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2 mb-3">
              <Users className="w-4 h-4 text-pink-500" />
              Lançamentos por Pessoa
            </h3>
            {gastosPorPessoa.length === 0 ? (
              <p className="text-xs text-slate-400 py-4 text-center">
                Sem dados neste mês.
              </p>
            ) : (
              <div className="space-y-2.5">
                {gastosPorPessoa.map((p) => (
                  <div
                    key={p.nome}
                    className="flex items-center justify-between text-xs"
                  >
                    <span className="font-medium text-slate-700 flex items-center gap-2">
                      <span
                        className="w-2.5 h-2.5 rounded-full"
                        style={{ backgroundColor: p.cor }}
                      />
                      {p.nome}{" "}
                      <span className="text-slate-400">({p.qtd} itens)</span>
                    </span>
                    <span className="font-bold text-slate-900">
                      {formatarMoeda(p.valor)}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
