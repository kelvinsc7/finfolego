"use client";

import { useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { ContextoFinanceiro, Lancamento } from "@/types/financeiro";
import { ItemContaFixaMes, ResumoCartao, ResumoFinanceiroMes } from "@/lib/calculos";
import { formatarDataCurta, formatarMoeda, hojeIso } from "@/lib/format";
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
  X,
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

  // Modal unificado para pagar qualquer conta (Fatura, Conta Fixa/Empréstimo ou Avulso) sempre podendo mudar o valor!
  const [alvoPagamento, setAlvoPagamento] = useState<
    | { tipo: "fixa"; item: ItemContaFixaMes }
    | { tipo: "fatura"; item: ResumoCartao }
    | { tipo: "avulso"; item: Lancamento }
    | null
  >(null);
  const [valorPagarModal, setValorPagarModal] = useState("");
  const [descontoModal, setDescontoModal] = useState("");
  const [contaPagId, setContaPagId] = useState("");
  const [salvandoPag, setSalvandoPag] = useState(false);

  const membrosMap = new Map(ctx.membros.map((m) => [m.usu_id, m]));
  const categoriasMap = new Map(ctx.categorias.map((c) => [c.cat_id, c]));
  const cartoesMap = new Map(ctx.cartoes.map((c) => [c.car_id, c]));
  const cadernetasMap = new Map(ctx.cadernetas.map((c) => [c.cad_id, c]));
  const contasMap = new Map(ctx.contas.map((c) => [c.con_id, c]));
  const contasBancarias = ctx.contas.filter(
    (c) => (c.con_tipo === "corrente" || c.con_tipo === "dinheiro") && c.con_ativa
  );
  const contaPrincipal =
    ctx.contas.find((c) => c.con_tipo === "corrente" && c.con_ativa) ?? ctx.contas[0];
  const catMoradia =
    ctx.categorias.find((c) => c.cat_nome.toLowerCase().includes("moradia")) ??
    ctx.categorias.find((c) => c.cat_tipo === "saida");

  const parseNum = (v: string) =>
    Number(v.replace(/\./g, "").replace(",", ".")) || 0;

  function abrirPagarFixa(item: ItemContaFixaMes) {
    setAlvoPagamento({ tipo: "fixa", item });
    setValorPagarModal(item.valorEsperado.toFixed(2).replace(".", ","));
    setDescontoModal("");
    setContaPagId(item.contaFixa.fix_con_id ?? contaPrincipal?.con_id ?? "");
  }

  function abrirPagarFatura(item: ResumoCartao) {
    setAlvoPagamento({ tipo: "fatura", item });
    setValorPagarModal(item.totalBruto.toFixed(2).replace(".", ","));
    setDescontoModal("");
    setContaPagId(contaPrincipal?.con_id ?? "");
  }

  function abrirPagarAvulso(item: Lancamento) {
    setAlvoPagamento({ tipo: "avulso", item });
    setValorPagarModal(Number(item.lan_valor).toFixed(2).replace(".", ","));
    setDescontoModal("");
    setContaPagId(item.lan_con_id ?? contaPrincipal?.con_id ?? "");
  }

  async function confirmarPagamentoModal(e: React.FormEvent) {
    e.preventDefault();
    if (!alvoPagamento) return;
    const val = parseNum(valorPagarModal);
    if (val <= 0) return;

    setSalvandoPag(true);
    try {
      if (alvoPagamento.tipo === "fixa") {
        const fixa = alvoPagamento.item;
        const economia = fixa.totalParcelas
          ? Math.max(0, Number((fixa.valorEsperado - val).toFixed(2)))
          : 0;
        const obs =
          economia > 0
            ? `Antecipação com desconto de ${formatarMoeda(economia)} (parcela original ${formatarMoeda(fixa.valorEsperado)})`
            : null;

        if (fixa.lancamento) {
          await supabase
            .from("tb_lancamentos")
            .update({
              lan_valor: val,
              lan_con_id: contaPagId || contaPrincipal?.con_id || null,
              lan_status: "pago",
              lan_data: hojeIso(),
              lan_observacao: obs,
            })
            .eq("lan_id", fixa.lancamento.lan_id);
        } else {
          await supabase.from("tb_lancamentos").insert({
            lan_fam_id: ctx.familia.fam_id,
            lan_usu_id: ctx.usuario.usu_id,
            lan_cat_id: fixa.contaFixa.fix_cat_id ?? catMoradia?.cat_id ?? null,
            lan_con_id: contaPagId || contaPrincipal?.con_id || null,
            lan_fix_id: fixa.contaFixa.fix_id,
            lan_tipo: "saida",
            lan_forma_pagamento: "pix",
            lan_descricao: fixa.contaFixa.fix_nome,
            lan_valor: val,
            lan_data: hojeIso(),
            lan_competencia: resumo.competencia,
            lan_status: "pago",
            lan_origem: "manual",
            lan_observacao: obs,
          });
        }
      } else if (alvoPagamento.tipo === "fatura") {
        const fat = alvoPagamento.item;
        await supabase.from("tb_pagamentos_fatura").insert({
          pfa_fam_id: ctx.familia.fam_id,
          pfa_car_id: fat.cartao.car_id,
          pfa_con_id: contaPagId || contaPrincipal?.con_id || null,
          pfa_usu_id: ctx.usuario.usu_id,
          pfa_competencia: resumo.competencia,
          pfa_valor: Number(val.toFixed(2)),
          pfa_data: hojeIso(),
        });
      } else if (alvoPagamento.tipo === "avulso") {
        await supabase
          .from("tb_lancamentos")
          .update({
            lan_valor: Number(val.toFixed(2)),
            lan_con_id: contaPagId || alvoPagamento.item.lan_con_id || null,
            lan_status: "pago",
          })
          .eq("lan_id", alvoPagamento.item.lan_id);
      }

      setAlvoPagamento(null);
      await onAtualizar();
    } finally {
      setSalvandoPag(false);
    }
  }

  async function desfazerPagamentoFatura(pfaId: string) {
    if (!confirm("Desmarcar o pagamento desta fatura?")) return;
    await supabase.from("tb_pagamentos_fatura").delete().eq("pfa_id", pfaId);
    await onAtualizar();
  }

  // Separação clara: A Pagar vs Já Pagas
  const faturasEmAberto = resumo.faturasPorCartao.filter(
    (f) => f.totalBruto > 0 && !f.faturaPaga
  );
  const faturasPagas = resumo.faturasPorCartao.filter(
    (f) => f.totalBruto > 0 && f.faturaPaga
  );
  const cadernetasEmAberto = resumo.resumoCadernetas.filter(
    (rc) => rc.saldoDevedorAtual > 0
  );
  const cadernetasQuitadas = resumo.resumoCadernetas.filter(
    (rc) => rc.saldoDevedorAtual === 0 && (rc.comprasMes > 0 || rc.pagoNoMes > 0)
  );
  const fixasEmAberto = resumo.contasFixasMes.filter((i) => !i.pago);
  const fixasPagas = resumo.contasFixasMes.filter((i) => i.pago);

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

  const totalEmAbertoBloco =
    faturasEmAberto.reduce((s, f) => s + f.parteCasal, 0) +
    cadernetasEmAberto.reduce((s, c) => s + c.saldoDevedorAtual, 0) +
    fixasEmAberto.reduce((s, i) => s + i.valorEsperado, 0) +
    lancamentosPendentesAvulsos
      .filter((l) => l.lan_tipo === "saida")
      .reduce((s, l) => s + Number(l.lan_valor), 0);

  const totalPagoBloco =
    faturasPagas.reduce((s, f) => s + f.valorPagoFatura, 0) +
    fixasPagas.reduce((s, i) => s + i.valorPago, 0) +
    cadernetasQuitadas.reduce((s, c) => s + c.pagoNoMes, 0);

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

      {/* CONTAS EM ABERTO / A PAGAR NO MÊS */}
      <div className="bg-white rounded-2xl p-5 border border-slate-100 shadow-sm space-y-3">
        <div className="flex items-center justify-between gap-2">
          <div>
            <h3 className="text-sm font-bold text-slate-900 flex items-center gap-1.5">
              <Clock className="w-4 h-4 text-amber-500" />
              A Pagar no Mês (Em aberto)
            </h3>
            <p className="text-[11px] text-slate-400">
              Faturas, caderneta, contas fixas, empréstimos e avulsos pendentes
            </p>
          </div>
          <span className="px-2.5 py-1 rounded-full bg-amber-50 text-amber-800 text-xs font-extrabold shrink-0">
            {formatarMoeda(totalEmAbertoBloco)}
          </span>
        </div>

        <div className="divide-y divide-slate-100">
          {/* Faturas de Cartão Em Aberto — com botão Pagar direto! */}
          {faturasEmAberto.map((f) => (
            <div
              key={f.cartao.car_id}
              className="w-full py-3 flex items-center justify-between gap-3 px-1"
            >
              <div
                onClick={() => onMudarAba("cartoes")}
                className="flex items-center gap-3 min-w-0 cursor-pointer flex-1"
              >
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
              <div className="flex items-center gap-2 shrink-0">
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
                <button
                  onClick={() => abrirPagarFatura(f)}
                  className="px-2.5 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-semibold cursor-pointer"
                >
                  Pagar
                </button>
              </div>
            </div>
          ))}

          {/* Cadernetas / Fiado Em Aberto (ex: Mercadinho) */}
          {cadernetasEmAberto.map((rc) => (
            <div
              key={rc.caderneta.cad_id}
              className="w-full py-3 flex items-center justify-between gap-3 px-1"
            >
              <div
                onClick={() => onMudarAba("caderneta")}
                className="flex items-center gap-3 min-w-0 cursor-pointer flex-1"
              >
                <div className="w-9 h-9 rounded-xl bg-amber-100 text-amber-700 flex items-center justify-center shrink-0">
                  <BookOpen className="w-4 h-4" />
                </div>
                <div className="min-w-0">
                  <p className="text-sm font-bold text-slate-900 truncate">
                    {rc.caderneta.cad_nome}
                  </p>
                  <p className="text-[11px] text-slate-400">
                    Caderneta • Acerto dia {rc.caderneta.cad_dia_acerto}
                    {rc.pagoNoMes > 0
                      ? ` • Já abatido: ${formatarMoeda(rc.pagoNoMes)}`
                      : ""}
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <p className="text-sm font-extrabold text-amber-700">
                  {formatarMoeda(rc.saldoDevedorAtual)}
                </p>
                <button
                  onClick={() => onMudarAba("caderneta")}
                  className="px-2.5 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-semibold cursor-pointer"
                >
                  Pagar
                </button>
              </div>
            </div>
          ))}

          {/* Contas Fixas & Empréstimos Em Aberto — com botão Pagar direto! */}
          {fixasEmAberto.map((item) => (
            <div
              key={item.contaFixa.fix_id}
              className="w-full py-3 flex items-center justify-between gap-3 px-1"
            >
              <div
                onClick={() => onMudarAba("fixas")}
                className="flex items-center gap-3 min-w-0 cursor-pointer flex-1"
              >
                <div className="w-9 h-9 rounded-xl bg-slate-100 text-slate-600 flex items-center justify-center shrink-0">
                  <CalendarClock className="w-4 h-4" />
                </div>
                <div className="min-w-0">
                  <p className="text-sm font-bold text-slate-900 truncate">
                    {item.contaFixa.fix_nome}
                    {item.totalParcelas && (
                      <span className="ml-1.5 px-1.5 py-0.5 text-[10px] font-bold bg-rose-50 text-rose-700 rounded-md">
                        {item.parcelaAtual}/{item.totalParcelas}
                      </span>
                    )}
                  </p>
                  <p className="text-[11px] text-slate-400 flex items-center gap-1">
                    <Clock className="w-3 h-3" />
                    Vence dia {item.contaFixa.fix_dia_vencimento}
                    {item.valorDefinidoPendente ? " • Fatura informada" : ""}
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <p className="text-sm font-bold text-slate-900">
                  {formatarMoeda(item.valorEsperado)}
                </p>
                <button
                  onClick={() => abrirPagarFixa(item)}
                  className="px-2.5 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-semibold cursor-pointer"
                >
                  Pagar
                </button>
              </div>
            </div>
          ))}

          {/* Lançamentos avulsos marcados como A Pagar / A Receber */}
          {lancamentosPendentesAvulsos.map((l) => (
            <div
              key={l.lan_id}
              className="w-full py-3 flex items-center justify-between gap-3 px-1"
            >
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-9 h-9 rounded-xl bg-amber-50 text-amber-600 flex items-center justify-center shrink-0">
                  <Clock className="w-4 h-4" />
                </div>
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
                  onClick={() => abrirPagarAvulso(l)}
                  className="px-2.5 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-semibold cursor-pointer"
                >
                  {l.lan_tipo === "entrada" ? "Receber" : "Pagar"}
                </button>
              </div>
            </div>
          ))}

          {faturasEmAberto.length === 0 &&
            cadernetasEmAberto.length === 0 &&
            fixasEmAberto.length === 0 &&
            lancamentosPendentesAvulsos.length === 0 && (
              <p className="text-xs text-emerald-600 font-medium py-4 text-center">
                Tudo quitado neste mês! Nenhuma conta pendente.
              </p>
            )}
        </div>
      </div>

      {/* CONTAS JÁ PAGAS NO MÊS (Separadas!) */}
      {(faturasPagas.length > 0 ||
        fixasPagas.length > 0 ||
        cadernetasQuitadas.length > 0) && (
        <div className="bg-emerald-50/40 rounded-2xl p-5 border border-emerald-100 shadow-sm space-y-3">
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-sm font-bold text-emerald-900 flex items-center gap-1.5">
              <CheckCircle2 className="w-4 h-4 text-emerald-600" />
              Já Pagas no Mês (
              {faturasPagas.length + fixasPagas.length + cadernetasQuitadas.length})
            </h3>
            <span className="px-2.5 py-1 rounded-full bg-emerald-100 text-emerald-800 text-xs font-extrabold">
              {formatarMoeda(totalPagoBloco)}
            </span>
          </div>

          <div className="divide-y divide-emerald-100/70">
            {faturasPagas.map((f) => (
              <div
                key={f.cartao.car_id}
                className="w-full py-2.5 flex items-center justify-between gap-3 px-1"
              >
                <div
                  onClick={() => onMudarAba("cartoes")}
                  className="flex items-center gap-3 min-w-0 cursor-pointer flex-1"
                >
                  <div className="w-8 h-8 rounded-xl bg-emerald-100 text-emerald-700 flex items-center justify-center shrink-0">
                    <CreditCard className="w-4 h-4" />
                  </div>
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-slate-500 line-through truncate">
                      Fatura {f.cartao.car_nome}
                    </p>
                    <p className="text-[11px] text-emerald-700">
                      Paga
                      {f.pagamentosFatura[0]?.pfa_data
                        ? ` em ${formatarDataCurta(f.pagamentosFatura[0].pfa_data)}`
                        : ""}
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <p className="text-sm font-bold text-emerald-700">
                    {formatarMoeda(f.valorPagoFatura)}
                  </p>
                  {f.pagamentosFatura[0] && (
                    <button
                      onClick={() =>
                        desfazerPagamentoFatura(f.pagamentosFatura[0].pfa_id)
                      }
                      title="Desmarcar pagamento"
                      className="text-[10px] text-slate-400 hover:text-rose-600 cursor-pointer"
                    >
                      Desfazer
                    </button>
                  )}
                </div>
              </div>
            ))}
            {fixasPagas.map((item) => (
              <button
                key={item.contaFixa.fix_id}
                onClick={() => onMudarAba("fixas")}
                className="w-full py-2.5 flex items-center justify-between gap-3 text-left hover:bg-emerald-50/70 rounded-xl px-1 transition cursor-pointer"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <div className="w-8 h-8 rounded-xl bg-emerald-100 text-emerald-700 flex items-center justify-center shrink-0">
                    <CheckCircle2 className="w-4 h-4" />
                  </div>
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-slate-500 line-through truncate">
                      {item.contaFixa.fix_nome}
                      {item.totalParcelas && (
                        <span className="ml-1.5 px-1.5 py-0.5 text-[10px] font-bold bg-emerald-100 text-emerald-700 rounded-md no-underline inline-block">
                          {item.parcelaAtual}/{item.totalParcelas}
                        </span>
                      )}
                    </p>
                    <p className="text-[11px] text-emerald-700">
                      Pago{item.lancamento?.lan_data ? ` em ${formatarDataCurta(item.lancamento.lan_data)}` : ""}
                    </p>
                  </div>
                </div>
                <p className="text-sm font-bold text-emerald-700 shrink-0">
                  {formatarMoeda(item.valorPago)}
                </p>
              </button>
            ))}

            {cadernetasQuitadas.map((rc) => (
              <button
                key={rc.caderneta.cad_id}
                onClick={() => onMudarAba("caderneta")}
                className="w-full py-2.5 flex items-center justify-between gap-3 text-left hover:bg-emerald-50/70 rounded-xl px-1 transition cursor-pointer"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <div className="w-8 h-8 rounded-xl bg-emerald-100 text-emerald-700 flex items-center justify-center shrink-0">
                    <CheckCircle2 className="w-4 h-4" />
                  </div>
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-slate-500 line-through truncate">
                      {rc.caderneta.cad_nome}
                    </p>
                    <p className="text-[11px] text-emerald-700">Caderneta quitada</p>
                  </div>
                </div>
                <p className="text-sm font-bold text-emerald-700 shrink-0">
                  {formatarMoeda(rc.pagoNoMes)}
                </p>
              </button>
            ))}
          </div>
        </div>
      )}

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

      {/* Modal Unificado de Pagamento (sempre permite alterar valor e escolher conta) */}
      {alvoPagamento && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4">
          <div className="bg-white w-full sm:max-w-sm rounded-t-3xl sm:rounded-3xl p-6 shadow-2xl">
            <div className="flex items-center justify-between mb-3">
              <h3 className="text-base font-bold text-slate-900 truncate pr-2">
                {alvoPagamento.tipo === "fatura"
                  ? `Pagar Fatura ${alvoPagamento.item.cartao.car_nome}`
                  : alvoPagamento.tipo === "fixa"
                  ? `Pagar ${alvoPagamento.item.contaFixa.fix_nome}`
                  : `${
                      alvoPagamento.item.lan_tipo === "entrada"
                        ? "Receber"
                        : "Pagar"
                    } ${alvoPagamento.item.lan_descricao}`}
              </h3>
              <button
                onClick={() => setAlvoPagamento(null)}
                className="p-1.5 rounded-full hover:bg-slate-100 cursor-pointer shrink-0"
              >
                <X className="w-5 h-5 text-slate-500" />
              </button>
            </div>

            <form onSubmit={confirmarPagamentoModal} className="space-y-4">
              {alvoPagamento.tipo === "fixa" && alvoPagamento.item.totalParcelas && (
                <div className="p-3 rounded-2xl bg-emerald-50/70 border border-emerald-100 space-y-2">
                  <div className="flex items-center justify-between text-xs text-slate-600">
                    <span>Parcela original:</span>
                    <strong>
                      {formatarMoeda(alvoPagamento.item.valorEsperado)}
                    </strong>
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold text-emerald-800 mb-1">
                      Desconto por antecipação (R$) — opcional
                    </label>
                    <input
                      type="text"
                      inputMode="decimal"
                      value={descontoModal}
                      onChange={(e) => {
                        const raw = e.target.value;
                        setDescontoModal(raw);
                        const novo = Math.max(
                          0,
                          alvoPagamento.item.valorEsperado - parseNum(raw)
                        );
                        setValorPagarModal(novo.toFixed(2).replace(".", ","));
                      }}
                      placeholder="Ex: 35,00"
                      className="w-full px-3 py-2 rounded-xl border border-emerald-200 bg-white text-sm font-semibold"
                    />
                  </div>
                </div>
              )}

              {alvoPagamento.tipo === "fatura" &&
                alvoPagamento.item.parteTerceiros > 0 && (
                  <div className="p-3 rounded-xl bg-amber-50 border border-amber-100 text-xs text-amber-900">
                    Total bruto da fatura:{" "}
                    <strong>{formatarMoeda(alvoPagamento.item.totalBruto)}</strong>{" "}
                    (Vocês: {formatarMoeda(alvoPagamento.item.parteCasal)} +
                    Reembolso: {formatarMoeda(alvoPagamento.item.parteTerceiros)}).
                  </div>
                )}

              <div>
                <label className="block text-xs font-semibold text-slate-500 mb-1 text-center">
                  Valor efetivamente{" "}
                  {alvoPagamento.tipo === "avulso" &&
                  alvoPagamento.item.lan_tipo === "entrada"
                    ? "recebido"
                    : "pago"}{" "}
                  (R$)
                </label>
                <input
                  type="text"
                  required
                  inputMode="decimal"
                  value={valorPagarModal}
                  onChange={(e) => setValorPagarModal(e.target.value)}
                  className="w-full px-4 py-3 rounded-xl border border-slate-200 text-lg font-bold text-center"
                />
              </div>

              {contasBancarias.length > 0 && (
                <div>
                  <label className="block text-xs font-semibold text-slate-500 mb-1">
                    {alvoPagamento.tipo === "avulso" &&
                    alvoPagamento.item.lan_tipo === "entrada"
                      ? "Entrou em qual conta?"
                      : "Saiu de qual conta?"}
                  </label>
                  <select
                    value={contaPagId}
                    onChange={(e) => setContaPagId(e.target.value)}
                    className="w-full px-3 py-2.5 rounded-xl border border-slate-200 bg-white text-sm"
                  >
                    {contasBancarias.map((c) => (
                      <option key={c.con_id} value={c.con_id}>
                        {c.con_nome}
                      </option>
                    ))}
                  </select>
                </div>
              )}

              <button
                type="submit"
                disabled={salvandoPag}
                className="w-full py-3 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-semibold text-sm cursor-pointer disabled:opacity-50"
              >
                {salvandoPag ? "Registrando..." : "Confirmar Pagamento"}
              </button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
