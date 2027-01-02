"use client";

import { useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { ContaFixa, ContextoFinanceiro } from "@/types/financeiro";
import { ItemContaFixaMes, ResumoFinanceiroMes } from "@/lib/calculos";
import { formatarCompetencia, formatarMoeda, hojeIso } from "@/lib/format";
import {
  CheckCircle2,
  Circle,
  Plus,
  TrendingUp,
  Droplets,
  X,
  Trash2,
  Pencil,
  History,
  Sparkles,
} from "lucide-react";

interface Props {
  ctx: ContextoFinanceiro;
  resumo: ResumoFinanceiroMes;
  onAtualizar: () => Promise<void>;
}

export function AbaContasFixas({ ctx, resumo, onAtualizar }: Props) {
  const supabase = createClient();

  // Modal criar/editar conta fixa / empréstimo
  const [modalNova, setModalNova] = useState(false);
  const [editandoFixId, setEditandoFixId] = useState<string | null>(null);
  const [tipoConta, setTipoConta] = useState<"fixa" | "variavel" | "emprestimo">("fixa");
  const [nome, setNome] = useState("");
  const [valorPrevisto, setValorPrevisto] = useState("");
  const [diaVencimento, setDiaVencimento] = useState(10);
  const [compInicioConta, setCompInicioConta] = useState(
    ctx.familia.fam_competencia_inicio || "2027-01"
  );
  const [totalParcelas, setTotalParcelas] = useState(12);
  const [parcelaInicial, setParcelaInicial] = useState(1);
  const [salvando, setSalvando] = useState(false);

  // Modal pagar conta fixa OU informar valor da conta que chegou (pendente)
  const [itemPagando, setItemPagando] = useState<ItemContaFixaMes | null>(null);
  const [modoModalValor, setModoModalValor] = useState<"pagar" | "pendente">("pagar");
  const [valorRealPagamento, setValorRealPagamento] = useState("");
  const [descontoAntecipacao, setDescontoAntecipacao] = useState("");

  // Modal Reajuste (aluguel, internet, etc.)
  const [itemReajustando, setItemReajustando] = useState<ItemContaFixaMes | null>(null);
  const [novoValorReajuste, setNovoValorReajuste] = useState("");
  const [compInicioReajuste, setCompInicioReajuste] = useState(resumo.competencia);
  const [motivoReajuste, setMotivoReajuste] = useState("");

  const contaPrincipal =
    ctx.contas.find((c) => c.con_tipo === "corrente") ?? ctx.contas[0];
  const catMoradia =
    ctx.categorias.find((c) => c.cat_nome.toLowerCase().includes("moradia")) ??
    ctx.categorias.find((c) => c.cat_tipo === "saida");

  const parseNum = (v: string) =>
    Number(v.replace(/\./g, "").replace(",", ".")) || 0;

  function abrirNovaConta() {
    setEditandoFixId(null);
    setTipoConta("fixa");
    setNome("");
    setValorPrevisto("");
    setDiaVencimento(10);
    setCompInicioConta(ctx.familia.fam_competencia_inicio || "2027-01");
    setTotalParcelas(12);
    setParcelaInicial(1);
    setModalNova(true);
  }

  function abrirEditarConta(fix: ContaFixa) {
    setEditandoFixId(fix.fix_id);
    setTipoConta(
      fix.fix_total_parcelas
        ? "emprestimo"
        : fix.fix_valor_variavel
        ? "variavel"
        : "fixa"
    );
    setNome(fix.fix_nome);
    setValorPrevisto(Number(fix.fix_valor_previsto || 0).toFixed(2).replace(".", ","));
    setDiaVencimento(fix.fix_dia_vencimento);
    setCompInicioConta(
      fix.fix_competencia_inicio || ctx.familia.fam_competencia_inicio || "2027-01"
    );
    setTotalParcelas(fix.fix_total_parcelas ?? 12);
    setParcelaInicial(fix.fix_parcela_inicial ?? 1);
    setModalNova(true);
  }

  async function salvarContaFixa(e: React.FormEvent) {
    e.preventDefault();
    setSalvando(true);
    try {
      const payload = {
        fix_nome: nome.trim(),
        fix_valor_previsto: parseNum(valorPrevisto),
        fix_dia_vencimento: diaVencimento,
        fix_valor_variavel: tipoConta === "variavel",
        fix_competencia_inicio:
          tipoConta === "emprestimo" ? compInicioConta : null,
        fix_total_parcelas:
          tipoConta === "emprestimo" ? Math.max(1, totalParcelas) : null,
        fix_parcela_inicial:
          tipoConta === "emprestimo" ? Math.max(1, parcelaInicial) : 1,
      };

      if (editandoFixId) {
        const { error } = await supabase
          .from("tb_contas_fixas")
          .update(payload)
          .eq("fix_id", editandoFixId);
        if (error) throw error;
      } else {
        const { error } = await supabase.from("tb_contas_fixas").insert({
          fix_fam_id: ctx.familia.fam_id,
          fix_cat_id: catMoradia?.cat_id ?? null,
          fix_con_id: contaPrincipal?.con_id ?? null,
          ...payload,
        });
        if (error) throw error;
      }

      setEditandoFixId(null);
      setNome("");
      setValorPrevisto("");
      setTipoConta("fixa");
      setTotalParcelas(12);
      setParcelaInicial(1);
      setModalNova(false);
      await onAtualizar();
    } finally {
      setSalvando(false);
    }
  }

  async function confirmarValorOuPagamento(e: React.FormEvent) {
    e.preventDefault();
    if (!itemPagando) return;
    setSalvando(true);
    try {
      const val = parseNum(valorRealPagamento);
      if (val <= 0) return;

      const statusFinal = modoModalValor === "pagar" ? "pago" : "pendente";
      const economia =
        itemPagando.totalParcelas && modoModalValor === "pagar"
          ? Math.max(0, Number((itemPagando.valorEsperado - val).toFixed(2)))
          : 0;
      const obs =
        economia > 0
          ? `Antecipação com desconto de ${formatarMoeda(economia)} (parcela original ${formatarMoeda(itemPagando.valorEsperado)})`
          : null;

      if (itemPagando.lancamento) {
        const { error } = await supabase
          .from("tb_lancamentos")
          .update({
            lan_valor: val,
            lan_status: statusFinal,
            lan_data: hojeIso(),
            lan_observacao: obs,
          })
          .eq("lan_id", itemPagando.lancamento.lan_id);
        if (error) throw error;
      } else {
        const { error } = await supabase.from("tb_lancamentos").insert({
          lan_fam_id: ctx.familia.fam_id,
          lan_usu_id: ctx.usuario.usu_id,
          lan_cat_id: itemPagando.contaFixa.fix_cat_id ?? catMoradia?.cat_id ?? null,
          lan_con_id: itemPagando.contaFixa.fix_con_id ?? contaPrincipal?.con_id ?? null,
          lan_fix_id: itemPagando.contaFixa.fix_id,
          lan_tipo: "saida",
          lan_forma_pagamento: "pix",
          lan_descricao: itemPagando.contaFixa.fix_nome,
          lan_valor: val,
          lan_data: hojeIso(),
          lan_competencia: resumo.competencia,
          lan_status: statusFinal,
          lan_origem: "manual",
          lan_observacao: obs,
        });
        if (error) throw error;
      }

      setItemPagando(null);
      setDescontoAntecipacao("");
      await onAtualizar();
    } finally {
      setSalvando(false);
    }
  }

  async function desmarcarPagamento(lanId: string) {
    await supabase.from("tb_lancamentos").delete().eq("lan_id", lanId);
    await onAtualizar();
  }

  async function salvarReajuste(e: React.FormEvent) {
    e.preventDefault();
    if (!itemReajustando) return;
    setSalvando(true);
    try {
      const novoVal = parseNum(novoValorReajuste);
      if (novoVal <= 0) return;

      const { error } = await supabase.from("tb_reajustes_fixos").insert({
        rea_fam_id: ctx.familia.fam_id,
        rea_fix_id: itemReajustando.contaFixa.fix_id,
        rea_valor_anterior: itemReajustando.valorEsperado,
        rea_valor_novo: novoVal,
        rea_competencia_inicio: compInicioReajuste,
        rea_motivo: motivoReajuste.trim() || null,
      });
      if (error) throw error;

      setItemReajustando(null);
      setNovoValorReajuste("");
      setMotivoReajuste("");
      await onAtualizar();
    } finally {
      setSalvando(false);
    }
  }

  async function arquivarContaFixa(fixId: string) {
    if (!confirm("Remover esta conta fixa dos próximos meses?")) return;
    await supabase
      .from("tb_contas_fixas")
      .update({ fix_ativa: false })
      .eq("fix_id", fixId);
    await onAtualizar();
  }

  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-lg font-bold text-slate-900">Contas Fixas & Empréstimos</h2>
          <p className="text-xs text-slate-500">
            Aluguel, internet (com reajustes), consumo (água/luz) e empréstimos parcelados
          </p>
        </div>
        <button
          onClick={abrirNovaConta}
          className="px-3.5 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
        >
          <Plus className="w-4 h-4" />
          Nova Conta
        </button>
      </div>

      {/* Resumo */}
      <div className="grid grid-cols-2 gap-3">
        <div className="bg-white rounded-2xl p-4 border border-slate-100 shadow-sm">
          <p className="text-xs text-slate-500">Total previsto no mês</p>
          <p className="text-xl font-bold text-slate-900 mt-1">
            {formatarMoeda(resumo.totalContasFixas)}
          </p>
        </div>
        <div className="bg-white rounded-2xl p-4 border border-slate-100 shadow-sm">
          <p className="text-xs text-slate-500">Já pago</p>
          <p className="text-xl font-bold text-emerald-600 mt-1">
            {formatarMoeda(resumo.totalContasFixasPagas)}
          </p>
        </div>
      </div>

      {/* Lista */}
      {resumo.contasFixasMes.length === 0 ? (
        <div className="bg-white rounded-2xl p-8 text-center border border-dashed border-slate-200">
          <p className="text-sm font-semibold text-slate-700">
            Nenhuma conta fixa cadastrada
          </p>
          <p className="text-xs text-slate-500 mt-1 mb-4">
            Cadastre aluguel, água, luz e internet para o sistema já descontar do seu
            Saldo Livre Real.
          </p>
          <button
            onClick={abrirNovaConta}
            className="px-4 py-2.5 rounded-xl bg-emerald-600 text-white text-xs font-semibold cursor-pointer"
          >
            Adicionar Aluguel / Contas
          </button>
        </div>
      ) : (
        <div className="space-y-2.5">
          {resumo.contasFixasMes.map((item) => (
            <div
              key={item.contaFixa.fix_id}
              className="bg-white rounded-2xl p-4 border border-slate-100 shadow-sm"
            >
              <div className="flex items-center justify-between gap-3">
                <div className="flex items-center gap-3 min-w-0">
                  <button
                    onClick={() => {
                      if (item.pago && item.lancamento) {
                        desmarcarPagamento(item.lancamento.lan_id);
                      } else {
                        setModoModalValor("pagar");
                        setItemPagando(item);
                        setDescontoAntecipacao("");
                        setValorRealPagamento(
                          item.valorEsperado.toFixed(2).replace(".", ",")
                        );
                      }
                    }}
                    className="shrink-0 cursor-pointer"
                    title={item.pago ? "Desmarcar pagamento" : "Marcar como pago"}
                  >
                    {item.pago ? (
                      <CheckCircle2 className="w-6 h-6 text-emerald-500" />
                    ) : (
                      <Circle className="w-6 h-6 text-slate-300 hover:text-emerald-500" />
                    )}
                  </button>

                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <p
                        className={`text-sm font-bold truncate ${
                          item.pago ? "text-slate-400 line-through" : "text-slate-900"
                        }`}
                      >
                        {item.contaFixa.fix_nome}
                      </p>
                      {item.totalParcelas ? (
                        <span className="px-1.5 py-0.5 rounded-md bg-rose-50 text-rose-700 text-[10px] font-bold">
                          Empréstimo {item.parcelaAtual}/{item.totalParcelas}
                        </span>
                      ) : item.contaFixa.fix_valor_variavel ? (
                        <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-md bg-sky-50 text-sky-700 text-[10px] font-semibold">
                          <Droplets className="w-2.5 h-2.5" />
                          Consumo
                        </span>
                      ) : (
                        <span className="px-1.5 py-0.5 rounded-md bg-slate-100 text-slate-600 text-[10px] font-semibold">
                          Fixo
                        </span>
                      )}
                    </div>
                    <p className="text-[11px] text-slate-400">
                      Vence dia {item.contaFixa.fix_dia_vencimento}
                      {item.pago
                        ? " • Pago neste mês"
                        : item.valorDefinidoPendente
                        ? " • Valor da fatura informado (a pagar)"
                        : " • Pendente"}
                      {item.saldoRestanteEmprestimo !== undefined &&
                        item.saldoRestanteEmprestimo > 0 && (
                          <span className="text-rose-600 font-medium">
                            {" "}
                            • Falta quitar {formatarMoeda(item.saldoRestanteEmprestimo)}
                          </span>
                        )}
                    </p>
                  </div>
                </div>

                <div className="text-right shrink-0">
                  <p className="text-sm font-bold text-slate-900">
                    {formatarMoeda(item.pago ? item.valorPago : item.valorEsperado)}
                  </p>
                  <div className="flex items-center justify-end gap-2 mt-1">
                    {!item.pago && item.contaFixa.fix_valor_variavel && (
                      <button
                        onClick={() => {
                          setModoModalValor("pendente");
                          setItemPagando(item);
                          setValorRealPagamento(
                            item.valorEsperado.toFixed(2).replace(".", ",")
                          );
                        }}
                        className="text-[11px] font-semibold text-sky-600 hover:text-sky-800 cursor-pointer"
                      >
                        {item.valorDefinidoPendente ? "Alterar valor" : "Informar valor"}
                      </button>
                    )}
                    {!item.contaFixa.fix_valor_variavel && !item.totalParcelas && (
                      <button
                        onClick={() => {
                          setItemReajustando(item);
                          setNovoValorReajuste(
                            item.valorEsperado.toFixed(2).replace(".", ",")
                          );
                          setCompInicioReajuste(resumo.competencia);
                        }}
                        className="text-[11px] font-semibold text-indigo-600 hover:text-indigo-800 flex items-center gap-0.5 cursor-pointer"
                      >
                        <TrendingUp className="w-3 h-3" />
                        Reajustar
                      </button>
                    )}
                    <button
                      onClick={() => abrirEditarConta(item.contaFixa)}
                      className="text-slate-400 hover:text-indigo-600 cursor-pointer"
                      title="Editar conta"
                    >
                      <Pencil className="w-3.5 h-3.5" />
                    </button>
                    <button
                      onClick={() => arquivarContaFixa(item.contaFixa.fix_id)}
                      className="text-slate-300 hover:text-rose-500 cursor-pointer"
                      title="Arquivar"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              </div>

              {item.pago && item.lancamento?.lan_observacao && (
                <div className="mt-2.5 pt-2 border-t border-slate-50 flex items-center gap-1.5 text-[11px] text-emerald-700 font-medium">
                  <Sparkles className="w-3 h-3 text-emerald-500 shrink-0" />
                  <span>{item.lancamento.lan_observacao}</span>
                </div>
              )}

              {item.historicoReajustes.length > 0 && (
                <div className="mt-3 pt-2.5 border-t border-slate-50 flex items-center gap-1.5 text-[11px] text-slate-400">
                  <History className="w-3 h-3 text-indigo-400 shrink-0" />
                  <span>
                    Último reajuste em{" "}
                    <strong className="text-slate-600">
                      {formatarCompetencia(
                        item.historicoReajustes[0].rea_competencia_inicio
                      )}
                    </strong>
                    : {formatarMoeda(Number(item.historicoReajustes[0].rea_valor_anterior))} →{" "}
                    {formatarMoeda(Number(item.historicoReajustes[0].rea_valor_novo))}
                    {item.historicoReajustes[0].rea_motivo
                      ? ` (${item.historicoReajustes[0].rea_motivo})`
                      : ""}
                  </span>
                </div>
              )}
            </div>
          ))}
        </div>
      )}

      {/* Modal Nova Conta Fixa */}
      {modalNova && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4">
          <div className="bg-white w-full sm:max-w-md rounded-t-3xl sm:rounded-3xl p-6 shadow-2xl">
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-base font-bold text-slate-900">
                {editandoFixId ? "Editar Conta" : "Nova Conta Fixa"}
              </h3>
              <button
                onClick={() => setModalNova(false)}
                className="p-1.5 rounded-full hover:bg-slate-100 cursor-pointer"
              >
                <X className="w-5 h-5 text-slate-500" />
              </button>
            </div>

            <form onSubmit={salvarContaFixa} className="space-y-3.5">
              <div>
                <label className="block text-xs font-semibold text-slate-500 mb-1.5">
                  Tipo de Conta
                </label>
                <div className="grid grid-cols-3 gap-1.5">
                  {(
                    [
                      { id: "fixa", label: "Fixa" },
                      { id: "variavel", label: "Água / Luz" },
                      { id: "emprestimo", label: "Empréstimo" },
                    ] as const
                  ).map((t) => (
                    <button
                      type="button"
                      key={t.id}
                      onClick={() => setTipoConta(t.id)}
                      className={`py-2 rounded-xl text-xs font-semibold border cursor-pointer transition ${
                        tipoConta === t.id
                          ? t.id === "emprestimo"
                            ? "bg-rose-600 text-white border-rose-600"
                            : "bg-slate-900 text-white border-slate-900"
                          : "bg-white text-slate-600 border-slate-200"
                      }`}
                    >
                      {t.label}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-500 mb-1">
                  Nome da Conta
                </label>
                <input
                  type="text"
                  required
                  value={nome}
                  onChange={(e) => setNome(e.target.value)}
                  placeholder={
                    tipoConta === "emprestimo"
                      ? "Ex: Empréstimo Mercado Pago"
                      : tipoConta === "variavel"
                      ? "Ex: Energia, Água"
                      : "Ex: Aluguel, Internet"
                  }
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-500 mb-1">
                    {tipoConta === "variavel"
                      ? "Média Mensal (R$)"
                      : tipoConta === "emprestimo"
                      ? "Valor da Parcela (R$)"
                      : "Valor Fixo (R$)"}
                  </label>
                  <input
                    type="text"
                    required
                    inputMode="decimal"
                    value={valorPrevisto}
                    onChange={(e) => setValorPrevisto(e.target.value)}
                    placeholder="450,00"
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-500 mb-1">
                    Dia Vencimento
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={31}
                    value={diaVencimento}
                    onChange={(e) => setDiaVencimento(Number(e.target.value))}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm"
                  />
                </div>
              </div>

              {tipoConta === "emprestimo" && (
                <div className="p-3.5 rounded-2xl bg-rose-50/70 border border-rose-100 space-y-3">
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-semibold text-rose-900 mb-1">
                        Parcela inicial
                      </label>
                      <input
                        type="number"
                        min={1}
                        max={360}
                        value={parcelaInicial}
                        onChange={(e) => setParcelaInicial(Number(e.target.value))}
                        className="w-full px-3 py-2 rounded-xl border border-rose-200 bg-white text-sm"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-rose-900 mb-1">
                        Total de parcelas
                      </label>
                      <input
                        type="number"
                        min={1}
                        max={360}
                        value={totalParcelas}
                        onChange={(e) => setTotalParcelas(Number(e.target.value))}
                        className="w-full px-3 py-2 rounded-xl border border-rose-200 bg-white text-sm"
                      />
                    </div>
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-rose-900 mb-1">
                      Mês dessa parcela inicial
                    </label>
                    <input
                      type="month"
                      value={compInicioConta}
                      onChange={(e) => setCompInicioConta(e.target.value)}
                      className="w-full px-3 py-2 rounded-xl border border-rose-200 bg-white text-sm"
                    />
                  </div>
                  <p className="text-[11px] text-rose-800">
                    Ex.: se já pagou 3 parcelas e em Jan/2027 será a 4ª de 12, coloque
                    Parcela inicial = <strong>4</strong> e Total = <strong>12</strong>.
                  </p>
                </div>
              )}

              <button
                type="submit"
                disabled={salvando}
                className="w-full py-3 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-semibold text-sm cursor-pointer disabled:opacity-50"
              >
                {salvando
                  ? "Salvando..."
                  : editandoFixId
                  ? "Salvar Alterações"
                  : tipoConta === "emprestimo"
                  ? "Salvar Empréstimo"
                  : "Salvar Conta Fixa"}
              </button>
            </form>
          </div>
        </div>
      )}

      {/* Modal Confirmar Pagamento ou Informar Valor (Pendente) */}
      {itemPagando && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4">
          <div className="bg-white w-full sm:max-w-sm rounded-t-3xl sm:rounded-3xl p-6 shadow-2xl">
            <div className="flex items-center justify-between mb-3">
              <h3 className="text-base font-bold text-slate-900">
                {modoModalValor === "pendente"
                  ? `Valor de ${itemPagando.contaFixa.fix_nome}`
                  : `Pagar ${itemPagando.contaFixa.fix_nome}`}
              </h3>
              <button
                onClick={() => setItemPagando(null)}
                className="p-1.5 rounded-full hover:bg-slate-100 cursor-pointer"
              >
                <X className="w-5 h-5 text-slate-500" />
              </button>
            </div>
            <p className="text-xs text-slate-500 mb-4">
              {modoModalValor === "pendente"
                ? "Informe quanto veio na conta deste mês. Ela continuará como Pendente (sem debitar do banco) até você pagar:"
                : itemPagando.contaFixa.fix_valor_variavel
                ? "Confirme o valor exato pago nesta conta:"
                : "Confirme o valor pago neste mês:"}
            </p>
            <form onSubmit={confirmarValorOuPagamento} className="space-y-4">
              {itemPagando.totalParcelas && modoModalValor === "pagar" && (
                <div className="p-3 rounded-2xl bg-emerald-50/70 border border-emerald-100 space-y-2">
                  <div className="flex items-center justify-between text-xs text-slate-600">
                    <span>Valor original da parcela:</span>
                    <strong>{formatarMoeda(itemPagando.valorEsperado)}</strong>
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold text-emerald-800 mb-1">
                      Desconto por antecipação (R$) — opcional
                    </label>
                    <input
                      type="text"
                      inputMode="decimal"
                      value={descontoAntecipacao}
                      onChange={(e) => {
                        const raw = e.target.value;
                        setDescontoAntecipacao(raw);
                        const desc = parseNum(raw);
                        const novoLiquido = Math.max(
                          0,
                          itemPagando.valorEsperado - desc
                        );
                        setValorRealPagamento(
                          novoLiquido.toFixed(2).replace(".", ",")
                        );
                      }}
                      placeholder="Ex: 35,00"
                      className="w-full px-3 py-2 rounded-xl border border-emerald-200 bg-white text-sm font-semibold"
                    />
                  </div>
                  {itemPagando.valorEsperado - parseNum(valorRealPagamento) > 0.01 && (
                    <p className="text-[11px] font-bold text-emerald-700 flex items-center gap-1">
                      <Sparkles className="w-3.5 h-3.5" />
                      Economia de{" "}
                      {formatarMoeda(
                        itemPagando.valorEsperado - parseNum(valorRealPagamento)
                      )}{" "}
                      (
                      {(
                        ((itemPagando.valorEsperado -
                          parseNum(valorRealPagamento)) /
                          itemPagando.valorEsperado) *
                        100
                      ).toFixed(1)}
                      % de desconto)
                    </p>
                  )}
                </div>
              )}

              <div>
                <label className="block text-xs font-semibold text-slate-500 mb-1 text-center">
                  {modoModalValor === "pendente"
                    ? "Valor da conta (R$)"
                    : "Valor efetivamente pago (R$)"}
                </label>
                <input
                  type="text"
                  required
                  inputMode="decimal"
                  value={valorRealPagamento}
                  onChange={(e) => {
                    const raw = e.target.value;
                    setValorRealPagamento(raw);
                    if (itemPagando.totalParcelas && modoModalValor === "pagar") {
                      const diff = Math.max(
                        0,
                        itemPagando.valorEsperado - parseNum(raw)
                      );
                      setDescontoAntecipacao(
                        diff > 0 ? diff.toFixed(2).replace(".", ",") : ""
                      );
                    }
                  }}
                  className="w-full px-4 py-3 rounded-xl border border-slate-200 text-lg font-bold text-center"
                />
              </div>
              <button
                type="submit"
                disabled={salvando}
                className={`w-full py-3 rounded-xl text-white font-semibold text-sm cursor-pointer ${
                  modoModalValor === "pendente"
                    ? "bg-sky-600 hover:bg-sky-700"
                    : "bg-emerald-600 hover:bg-emerald-700"
                }`}
              >
                {salvando
                  ? "Salvando..."
                  : modoModalValor === "pendente"
                  ? "Salvar Valor (A Pagar)"
                  : "Confirmar Pagamento"}
              </button>
            </form>
          </div>
        </div>
      )}

      {/* Modal Reajuste (valor deste mês em diante) */}
      {itemReajustando && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4">
          <div className="bg-white w-full sm:max-w-md rounded-t-3xl sm:rounded-3xl p-6 shadow-2xl">
            <div className="flex items-center justify-between mb-3">
              <h3 className="text-base font-bold text-slate-900">
                Reajustar {itemReajustando.contaFixa.fix_nome}
              </h3>
              <button
                onClick={() => setItemReajustando(null)}
                className="p-1.5 rounded-full hover:bg-slate-100 cursor-pointer"
              >
                <X className="w-5 h-5 text-slate-500" />
              </button>
            </div>
            <p className="text-xs text-slate-500 mb-4">
              O novo valor passa a valer a partir do mês escolhido em diante, mantendo o
              histórico dos meses anteriores intacto.
            </p>

            <form onSubmit={salvarReajuste} className="space-y-3.5">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-500 mb-1">
                    Valor Atual
                  </label>
                  <input
                    type="text"
                    disabled
                    value={formatarMoeda(itemReajustando.valorEsperado)}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-100 bg-slate-50 text-sm text-slate-500"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-500 mb-1">
                    Novo Valor (R$)
                  </label>
                  <input
                    type="text"
                    required
                    inputMode="decimal"
                    value={novoValorReajuste}
                    onChange={(e) => setNovoValorReajuste(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm font-bold"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-500 mb-1">
                  A partir do mês (AAAA-MM)
                </label>
                <input
                  type="month"
                  required
                  value={compInicioReajuste}
                  onChange={(e) => setCompInicioReajuste(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-500 mb-1">
                  Motivo (opcional)
                </label>
                <input
                  type="text"
                  value={motivoReajuste}
                  onChange={(e) => setMotivoReajuste(e.target.value)}
                  placeholder="Ex: Reajuste anual do aluguel / Upgrade plano"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm"
                />
              </div>

              <button
                type="submit"
                disabled={salvando}
                className="w-full py-3 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-semibold text-sm cursor-pointer"
              >
                {salvando ? "Salvando reajuste..." : "Aplicar Reajuste"}
              </button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
