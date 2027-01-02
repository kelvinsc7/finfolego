"use client";

import { useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { ContextoFinanceiro } from "@/types/financeiro";
import { ResumoFinanceiroMes } from "@/lib/calculos";
import { formatarDataCurta, formatarMoeda } from "@/lib/format";
import {
  ArrowDownLeft,
  ArrowUpRight,
  CreditCard,
  CalendarClock,
  Trash2,
  PiggyBank,
  Sparkles,
  BookOpen,
  CheckCircle2,
  Clock,
  ChevronRight,
} from "lucide-react";

type Aba = "inicio" | "cartoes" | "fixas" | "caderneta" | "acerto" | "caixinhas";

interface Props {
  ctx: ContextoFinanceiro;
  resumo: ResumoFinanceiroMes;
  onMudarAba: (aba: Aba) => void;
  onLancarEntrada: () => void;
  onAtualizar: () => Promise<void>;
}

export function AbaDashboard({ ctx, resumo, onMudarAba, onLancarEntrada, onAtualizar }: Props) {
  const supabase = createClient();
  const [mostrarDetalhesCartao, setMostrarDetalhesCartao] = useState(false);

  const membrosMap = new Map(ctx.membros.map((m) => [m.usu_id, m]));
  const categoriasMap = new Map(ctx.categorias.map((c) => [c.cat_id, c]));
  const cartoesMap = new Map(ctx.cartoes.map((c) => [c.car_id, c]));
  const cadernetasMap = new Map(ctx.cadernetas.map((c) => [c.cad_id, c]));
  const contasMap = new Map(ctx.contas.map((c) => [c.con_id, c]));

  const lancamentosPendentesAvulsos = ctx.lancamentos
    .filter(
      (l) =>
        l.lan_competencia === resumo.competencia &&
        l.lan_status === "pendente" &&
        !l.lan_fix_id &&
        l.lan_forma_pagamento !== "credito" &&
        l.lan_forma_pagamento !== "fiado"
    )
    .sort((a, b) => a.lan_data.localeCompare(b.lan_data));

  const lancamentosMes = ctx.lancamentos
    .filter((l) => l.lan_competencia === resumo.competencia && l.lan_status === "pago")
    .filter((l) =>
      mostrarDetalhesCartao
        ? true
        : l.lan_forma_pagamento !== "credito" && l.lan_forma_pagamento !== "fiado"
    )
    .sort(
      (a, b) =>
        b.lan_data.localeCompare(a.lan_data) ||
        b.lan_criado_em.localeCompare(a.lan_criado_em)
    );

  async function marcarAvulsoComoPago(lanId: string) {
    await supabase
      .from("tb_lancamentos")
      .update({ lan_status: "pago" })
      .eq("lan_id", lanId);
    await onAtualizar();
  }

  async function excluirLancamento(lanId: string) {
    if (!confirm("Excluir este lançamento?")) return;
    await supabase.from("tb_lancamentos").delete().eq("lan_id", lanId);
    await onAtualizar();
  }

  const positivo = resumo.saldoLivreReal >= 0;

  return (
    <div className="space-y-5">
      {/* HERO: Saldo Livre Real + Entradas vs Despesas do Mês */}
      <div
        className={`rounded-3xl p-5 sm:p-6 text-white shadow-xl ${
          positivo
            ? "bg-gradient-to-br from-slate-900 via-slate-900 to-emerald-950"
            : "bg-gradient-to-br from-slate-900 via-rose-950 to-rose-900"
        }`}
      >
        <div className="flex items-start justify-between gap-2">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wider text-emerald-300/90 flex items-center gap-1.5">
              <Sparkles className="w-3.5 h-3.5" />
              Saldo Livre Real do Mês
            </p>
            <p className="text-3xl sm:text-4xl font-extrabold tracking-tight mt-1.5">
              {formatarMoeda(resumo.saldoLivreReal)}
            </p>
          </div>

          <div className="bg-white/10 backdrop-blur-xs rounded-2xl px-3.5 py-2.5 text-right shrink-0">
            <p className="text-[10px] uppercase tracking-wide text-slate-300">
              Por dia ({resumo.diasRestantes}d)
            </p>
            <p className="text-base sm:text-lg font-bold text-emerald-300">
              {formatarMoeda(resumo.limiteDiarioSugerido)}
            </p>
          </div>
        </div>

        {/* Entradas x Despesas do Mês */}
        <div className="grid grid-cols-2 gap-3 mt-5 pt-4 border-t border-white/10">
          <div className="bg-white/5 rounded-2xl p-3">
            <p className="text-[11px] text-emerald-300 flex items-center gap-1">
              <ArrowDownLeft className="w-3.5 h-3.5" />
              Entradas Reais do Mês
            </p>
            <p className="text-lg font-bold mt-0.5">
              {formatarMoeda(resumo.entradasRecebidas)}
            </p>
            {resumo.entradasRecebidas === 0 ? (
              <button
                onClick={onLancarEntrada}
                className="mt-1 text-[11px] font-bold text-emerald-300 underline hover:text-emerald-200 cursor-pointer"
              >
                + Lançar salário / entrada
              </button>
            ) : (
              <p className="text-[10px] text-slate-400">Valor real recebido</p>
            )}
          </div>

          <div className="bg-white/5 rounded-2xl p-3">
            <p className="text-[11px] text-rose-300 flex items-center gap-1">
              <ArrowUpRight className="w-3.5 h-3.5" />
              Despesas do Mês
            </p>
            <p className="text-lg font-bold mt-0.5">
              {formatarMoeda(resumo.totalDespesasMes)}
            </p>
            <p className="text-[10px] text-slate-400">
              Fixas + Cartões + Caderneta + Pix
            </p>
          </div>
        </div>
      </div>

      {/* CONTAS A PAGAR NO MÊS (AGRUPADAS: Faturas de Cartão + Mercadinho/Caderneta + Contas Fixas) */}
      <div className="bg-white rounded-2xl p-5 border border-slate-100 shadow-sm space-y-3">
        <div className="flex items-center justify-between">
          <div>
            <h3 className="text-sm font-bold text-slate-900">
              Contas do Mês (Agrupadas)
            </h3>
            <p className="text-[11px] text-slate-400">
              Faturas de cartão, cadernetas e contas fixas em um só lugar
            </p>
          </div>
        </div>

        <div className="divide-y divide-slate-100">
          {/* Faturas de Cartão Agrupadas */}
          {resumo.faturasPorCartao
            .filter((f) => f.totalBruto > 0)
            .map((f) => (
              <button
                key={f.cartao.car_id}
                onClick={() => onMudarAba("cartoes")}
                className="w-full py-3 flex items-center justify-between gap-3 text-left hover:bg-slate-50/70 rounded-xl px-1 transition cursor-pointer"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <div
                    className="w-9 h-9 rounded-xl flex items-center justify-center text-white shrink-0"
                    style={{ backgroundColor: f.cartao.car_cor }}
                  >
                    <CreditCard className="w-4 h-4" />
                  </div>
                  <div className="min-w-0">
                    <p className="text-sm font-bold text-slate-900 truncate">
                      Fatura {f.cartao.car_nome}
                    </p>
                    <p className="text-[11px] text-slate-400">
                      Vence dia {f.cartao.car_dia_vencimento} •{" "}
                      {f.lancamentos.length} compra(s)
                      {f.parteTerceiros > 0
                        ? ` • Reembolso: ${formatarMoeda(f.parteTerceiros)}`
                        : ""}
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  <div className="text-right">
                    <p className="text-sm font-extrabold text-slate-900">
                      {formatarMoeda(f.parteCasal)}
                    </p>
                    {f.parteTerceiros > 0 && (
                      <p className="text-[10px] text-slate-400">
                        Total {formatarMoeda(f.totalBruto)}
                      </p>
                    )}
                  </div>
                  <ChevronRight className="w-4 h-4 text-slate-300" />
                </div>
              </button>
            ))}

          {/* Cadernetas / Fiado Agrupadas (ex: Mercadinho) */}
          {resumo.resumoCadernetas
            .filter((rc) => rc.saldoDevedorAtual > 0 || rc.comprasMes > 0)
            .map((rc) => (
              <button
                key={rc.caderneta.cad_id}
                onClick={() => onMudarAba("caderneta")}
                className="w-full py-3 flex items-center justify-between gap-3 text-left hover:bg-slate-50/70 rounded-xl px-1 transition cursor-pointer"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <div className="w-9 h-9 rounded-xl bg-amber-100 text-amber-700 flex items-center justify-center shrink-0">
                    <BookOpen className="w-4 h-4" />
                  </div>
                  <div className="min-w-0">
                    <p className="text-sm font-bold text-slate-900 truncate">
                      {rc.caderneta.cad_nome}
                    </p>
                    <p className="text-[11px] text-slate-400">
                      Caderneta (Fiado) • Acerto dia {rc.caderneta.cad_dia_acerto}
                      {rc.pagoNoMes > 0
                        ? ` • Já pago: ${formatarMoeda(rc.pagoNoMes)}`
                        : ""}
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  <div className="text-right">
                    <p className="text-sm font-extrabold text-amber-700">
                      {formatarMoeda(rc.saldoDevedorAtual)}
                    </p>
                    <p className="text-[10px] text-amber-600">
                      {rc.saldoDevedorAtual > 0 ? "Em aberto" : "Quitado"}
                    </p>
                  </div>
                  <ChevronRight className="w-4 h-4 text-slate-300" />
                </div>
              </button>
            ))}

          {/* Contas Fixas do Mês */}
          {resumo.contasFixasMes.map((item) => (
            <button
              key={item.contaFixa.fix_id}
              onClick={() => onMudarAba("fixas")}
              className="w-full py-3 flex items-center justify-between gap-3 text-left hover:bg-slate-50/70 rounded-xl px-1 transition cursor-pointer"
            >
              <div className="flex items-center gap-3 min-w-0">
                <div
                  className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${
                    item.pago
                      ? "bg-emerald-50 text-emerald-600"
                      : "bg-slate-100 text-slate-600"
                  }`}
                >
                  {item.pago ? (
                    <CheckCircle2 className="w-4 h-4" />
                  ) : (
                    <CalendarClock className="w-4 h-4" />
                  )}
                </div>
                <div className="min-w-0">
                  <p
                    className={`text-sm font-bold truncate ${
                      item.pago ? "text-slate-400 line-through" : "text-slate-900"
                    }`}
                  >
                    {item.contaFixa.fix_nome}
                    {item.totalParcelas && (
                      <span className="ml-1.5 px-1.5 py-0.5 text-[10px] font-bold bg-rose-50 text-rose-700 rounded-md">
                        {item.parcelaAtual}/{item.totalParcelas}
                      </span>
                    )}
                  </p>
                  <p className="text-[11px] text-slate-400 flex items-center gap-1">
                    {item.pago ? (
                      <span className="text-emerald-600 font-medium">Pago</span>
                    ) : (
                      <>
                        <Clock className="w-3 h-3" />
                        Vence dia {item.contaFixa.fix_dia_vencimento}
                      </>
                    )}
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-1.5 shrink-0">
                <p
                  className={`text-sm font-bold ${
                    item.pago ? "text-slate-400" : "text-slate-900"
                  }`}
                >
                  {formatarMoeda(item.pago ? item.valorPago : item.valorEsperado)}
                </p>
                <ChevronRight className="w-4 h-4 text-slate-300" />
              </div>
            </button>
          ))}

          {/* Lançamentos avulsos marcados como A Pagar / A Receber */}
          {lancamentosPendentesAvulsos.map((l) => (
            <div
              key={l.lan_id}
              className="w-full py-3 flex items-center justify-between gap-3 px-1"
            >
              <div className="flex items-center gap-3 min-w-0">
                <button
                  onClick={() => marcarAvulsoComoPago(l.lan_id)}
                  title="Marcar como pago"
                  className="w-9 h-9 rounded-xl bg-amber-50 hover:bg-emerald-50 text-amber-600 hover:text-emerald-600 flex items-center justify-center shrink-0 cursor-pointer transition"
                >
                  <Clock className="w-4 h-4" />
                </button>
                <div className="min-w-0">
                  <p className="text-sm font-bold text-slate-900 truncate">
                    {l.lan_descricao}
                  </p>
                  <p className="text-[11px] text-amber-600 font-medium">
                    {l.lan_tipo === "entrada" ? "A receber" : "A pagar"} •{" "}
                    {formatarDataCurta(l.lan_data)} •{" "}
                    {l.lan_forma_pagamento.toUpperCase()}
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <p
                  className={`text-sm font-bold ${
                    l.lan_tipo === "entrada" ? "text-emerald-600" : "text-slate-900"
                  }`}
                >
                  {formatarMoeda(Number(l.lan_valor))}
                </p>
                <button
                  onClick={() => marcarAvulsoComoPago(l.lan_id)}
                  className="px-2.5 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-semibold cursor-pointer"
                >
                  {l.lan_tipo === "entrada" ? "Receber" : "Pagar"}
                </button>
              </div>
            </div>
          ))}

          {resumo.faturasPorCartao.every((f) => f.totalBruto === 0) &&
            resumo.resumoCadernetas.every(
              (rc) => rc.saldoDevedorAtual === 0 && rc.comprasMes === 0
            ) &&
            resumo.contasFixasMes.length === 0 &&
            lancamentosPendentesAvulsos.length === 0 && (
              <p className="text-xs text-slate-400 py-4 text-center">
                Nenhuma fatura, caderneta ou conta fixa registrada neste mês.
              </p>
            )}
        </div>
      </div>

      {/* Movimentações Diretas (Pix, Débito, Dinheiro, Entradas) */}
      <div className="bg-white rounded-2xl p-5 border border-slate-100 shadow-sm">
        <div className="flex items-center justify-between gap-2 mb-3">
          <h3 className="text-sm font-bold text-slate-900">
            Extrato do Mês ({lancamentosMes.length})
          </h3>
          <button
            onClick={() => setMostrarDetalhesCartao((v) => !v)}
            className="text-[11px] font-semibold text-indigo-600 hover:text-indigo-800 cursor-pointer"
          >
            {mostrarDetalhesCartao
              ? "Ocultar itens de cartão/fiado"
              : "Mostrar itens de cartão/fiado"}
          </button>
        </div>

        {lancamentosMes.length === 0 ? (
          <div className="py-6 text-center">
            <p className="text-xs text-slate-400">
              Nenhuma movimentação direta neste mês. Toque no <strong>+</strong> para
              lançar.
            </p>
          </div>
        ) : (
          <div className="divide-y divide-slate-100">
            {lancamentosMes.map((l) => {
              const cat = l.lan_cat_id ? categoriasMap.get(l.lan_cat_id) : undefined;
              const quem = l.lan_usu_id ? membrosMap.get(l.lan_usu_id) : undefined;
              const cartao = l.lan_car_id ? cartoesMap.get(l.lan_car_id) : undefined;
              const cad = l.lan_cad_id ? cadernetasMap.get(l.lan_cad_id) : undefined;
              const conta = l.lan_con_id ? contasMap.get(l.lan_con_id) : undefined;

              return (
                <div
                  key={l.lan_id}
                  className="py-3 flex items-center justify-between gap-3"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <div
                      className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${
                        l.lan_tipo === "entrada"
                          ? "bg-emerald-50 text-emerald-600"
                          : l.lan_tipo === "transferencia"
                          ? "bg-sky-50 text-sky-600"
                          : l.lan_forma_pagamento === "credito"
                          ? "bg-indigo-50 text-indigo-600"
                          : l.lan_forma_pagamento === "fiado"
                          ? "bg-amber-50 text-amber-600"
                          : "bg-rose-50 text-rose-600"
                      }`}
                    >
                      {l.lan_tipo === "entrada" ? (
                        <ArrowDownLeft className="w-4 h-4" />
                      ) : l.lan_tipo === "transferencia" ? (
                        <PiggyBank className="w-4 h-4" />
                      ) : l.lan_forma_pagamento === "credito" ? (
                        <CreditCard className="w-4 h-4" />
                      ) : l.lan_forma_pagamento === "fiado" ? (
                        <BookOpen className="w-4 h-4" />
                      ) : (
                        <ArrowUpRight className="w-4 h-4" />
                      )}
                    </div>

                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-slate-900 truncate">
                        {l.lan_descricao}
                        {l.lan_parcela_total > 1 && (
                          <span className="ml-1.5 px-1.5 py-0.5 text-[10px] font-semibold bg-indigo-50 text-indigo-700 rounded-md">
                            {l.lan_parcela_atual}/{l.lan_parcela_total}
                          </span>
                        )}
                      </p>
                      <p className="text-[11px] text-slate-400 truncate">
                        {formatarDataCurta(l.lan_data)} •{" "}
                        {cartao
                          ? cartao.car_nome
                          : cad
                          ? cad.cad_nome
                          : conta
                          ? `${l.lan_forma_pagamento.toUpperCase()} (${conta.con_nome})`
                          : l.lan_forma_pagamento.toUpperCase()}
                        {cat ? ` • ${cat.cat_nome}` : ""}
                        {quem ? ` • ${quem.usu_nome}` : ""}
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    <p
                      className={`text-sm font-bold ${
                        l.lan_tipo === "entrada"
                          ? "text-emerald-600"
                          : l.lan_tipo === "transferencia"
                          ? "text-sky-600"
                          : "text-slate-900"
                      }`}
                    >
                      {l.lan_tipo === "entrada" ? "+" : "-"}
                      {formatarMoeda(Number(l.lan_valor))}
                    </p>
                    <button
                      onClick={() => excluirLancamento(l.lan_id)}
                      className="p-1 text-slate-300 hover:text-rose-500 cursor-pointer"
                      title="Excluir"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
