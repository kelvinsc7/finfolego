"use client";

import { useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { Caderneta, ContextoFinanceiro } from "@/types/financeiro";
import { ResumoCaderneta, ResumoFinanceiroMes } from "@/lib/calculos";
import { formatarDataCurta, formatarMoeda, hojeIso } from "@/lib/format";
import {
  BookOpen,
  Plus,
  CheckCircle2,
  X,
  Pencil,
  Trash2,
  Banknote,
} from "lucide-react";

interface Props {
  ctx: ContextoFinanceiro;
  resumo: ResumoFinanceiroMes;
  onAtualizar: () => Promise<void>;
}

export function AbaCaderneta({ ctx, resumo, onAtualizar }: Props) {
  const supabase = createClient();

  const contasBancarias = ctx.contas.filter(
    (c) => c.con_tipo === "corrente" && c.con_ativa
  );
  const carteira = ctx.contas.find(
    (c) => c.con_tipo === "dinheiro" && c.con_ativa
  );

  // Modal criar/editar caderneta
  const [modalCad, setModalCad] = useState(false);
  const [editandoId, setEditandoId] = useState<string | null>(null);
  const [nome, setNome] = useState("");
  const [diaAcerto, setDiaAcerto] = useState(30);
  const [salvando, setSalvando] = useState(false);

  // Modal pagar/abater (tudo ou parte)
  const [pagandoCad, setPagandoCad] = useState<ResumoCaderneta | null>(null);
  const [valorPagar, setValorPagar] = useState("");
  const [formaPagar, setFormaPagar] = useState<"pix" | "debito" | "dinheiro">("pix");
  const [contaPagarId, setContaPagarId] = useState(
    contasBancarias[0]?.con_id ?? ""
  );
  const [obsPagar, setObsPagar] = useState("");

  const parseNum = (v: string) =>
    Number(v.replace(/\./g, "").replace(",", ".")) || 0;

  function abrirNova() {
    setEditandoId(null);
    setNome("");
    setDiaAcerto(30);
    setModalCad(true);
  }

  function abrirEditar(c: Caderneta) {
    setEditandoId(c.cad_id);
    setNome(c.cad_nome);
    setDiaAcerto(c.cad_dia_acerto);
    setModalCad(true);
  }

  async function salvarCaderneta(e: React.FormEvent) {
    e.preventDefault();
    setSalvando(true);
    try {
      if (editandoId) {
        const { error } = await supabase
          .from("tb_cadernetas")
          .update({
            cad_nome: nome.trim(),
            cad_dia_acerto: diaAcerto,
          })
          .eq("cad_id", editandoId);
        if (error) throw error;
      } else {
        const { error } = await supabase.from("tb_cadernetas").insert({
          cad_fam_id: ctx.familia.fam_id,
          cad_nome: nome.trim(),
          cad_dia_acerto: diaAcerto,
        });
        if (error) throw error;
      }
      setModalCad(false);
      setNome("");
      setEditandoId(null);
      await onAtualizar();
    } finally {
      setSalvando(false);
    }
  }

  async function arquivarCaderneta(cadId: string) {
    if (!confirm("Arquivar esta caderneta?")) return;
    await supabase
      .from("tb_cadernetas")
      .update({ cad_ativa: false })
      .eq("cad_id", cadId);
    await onAtualizar();
  }

  function abrirPagamento(rc: ResumoCaderneta) {
    setPagandoCad(rc);
    setValorPagar(rc.saldoDevedorAtual.toFixed(2).replace(".", ","));
    setFormaPagar("pix");
    setContaPagarId(contasBancarias[0]?.con_id ?? "");
    setObsPagar("");
  }

  async function confirmarPagamento(e: React.FormEvent) {
    e.preventDefault();
    if (!pagandoCad) return;
    const val = parseNum(valorPagar);
    if (val <= 0) return;

    setSalvando(true);
    try {
      const conId =
        formaPagar === "dinheiro"
          ? carteira?.con_id ?? null
          : contaPagarId || contasBancarias[0]?.con_id || null;

      const { error } = await supabase.from("tb_pagamentos_caderneta").insert({
        pca_fam_id: ctx.familia.fam_id,
        pca_cad_id: pagandoCad.caderneta.cad_id,
        pca_con_id: conId,
        pca_usu_id: ctx.usuario.usu_id,
        pca_forma_pagamento: formaPagar,
        pca_valor: Number(val.toFixed(2)),
        pca_data: hojeIso(),
        pca_competencia: resumo.competencia,
        pca_observacao: obsPagar.trim() || null,
      });
      if (error) throw error;

      setPagandoCad(null);
      await onAtualizar();
    } finally {
      setSalvando(false);
    }
  }

  async function excluirPagamento(pcaId: string) {
    if (!confirm("Remover este pagamento da caderneta?")) return;
    await supabase.from("tb_pagamentos_caderneta").delete().eq("pca_id", pcaId);
    await onAtualizar();
  }

  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-lg font-bold text-slate-900">Caderneta (Fiado)</h2>
          <p className="text-xs text-slate-500">
            Compras marcadas no mercadinho/padaria — pague tudo ou abata uma parte
          </p>
        </div>
        <button
          onClick={abrirNova}
          className="px-3.5 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
        >
          <Plus className="w-4 h-4" />
          Nova Caderneta
        </button>
      </div>

      {/* Resumo */}
      <div className="grid grid-cols-2 gap-3">
        <div className="bg-amber-50/50 rounded-2xl p-4 border border-amber-200">
          <p className="text-xs text-amber-800 font-medium">Saldo em aberto total</p>
          <p className="text-xl font-bold text-amber-700 mt-1">
            {formatarMoeda(resumo.totalCadernetasAberto)}
          </p>
        </div>
        <div className="bg-white rounded-2xl p-4 border border-slate-100 shadow-sm">
          <p className="text-xs text-slate-500">Já pago neste mês</p>
          <p className="text-xl font-bold text-emerald-600 mt-1">
            {formatarMoeda(resumo.totalCadernetasPagoMes)}
          </p>
        </div>
      </div>

      {resumo.resumoCadernetas.length === 0 ? (
        <div className="bg-white rounded-2xl p-8 text-center border border-dashed border-slate-200">
          <BookOpen className="w-10 h-10 text-slate-300 mx-auto mb-3" />
          <p className="text-sm font-semibold text-slate-700">
            Nenhuma caderneta cadastrada
          </p>
          <p className="text-xs text-slate-500 mt-1 mb-4">
            Cadastre o Mercadinho do bairro para marcar compras fiadas e abater quando
            pagar no fim do mês.
          </p>
          <button
            onClick={abrirNova}
            className="px-4 py-2.5 rounded-xl bg-amber-600 text-white text-xs font-semibold cursor-pointer"
          >
            Cadastrar Mercadinho
          </button>
        </div>
      ) : (
        <div className="space-y-4">
          {resumo.resumoCadernetas.map((rc) => (
            <div
              key={rc.caderneta.cad_id}
              className="bg-white rounded-2xl p-5 border border-slate-100 shadow-sm space-y-4"
            >
              <div className="flex items-start justify-between gap-3">
                <div>
                  <div className="flex items-center gap-2">
                    <h3 className="text-base font-bold text-slate-900">
                      {rc.caderneta.cad_nome}
                    </h3>
                    <span className="text-[11px] px-2 py-0.5 rounded-full bg-slate-100 text-slate-600 font-medium">
                      Acerto dia {rc.caderneta.cad_dia_acerto}
                    </span>
                  </div>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Compras no mês: {formatarMoeda(rc.comprasMes)} • Pago no mês:{" "}
                    {formatarMoeda(rc.pagoNoMes)}
                  </p>
                </div>

                <div className="flex items-center gap-1">
                  <button
                    onClick={() => abrirEditar(rc.caderneta)}
                    className="p-1.5 text-slate-400 hover:text-indigo-600 cursor-pointer"
                    title="Editar"
                  >
                    <Pencil className="w-4 h-4" />
                  </button>
                  <button
                    onClick={() => arquivarCaderneta(rc.caderneta.cad_id)}
                    className="p-1.5 text-slate-300 hover:text-rose-500 cursor-pointer"
                    title="Arquivar"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>

              <div className="flex items-center justify-between flex-wrap gap-3 p-3.5 rounded-xl bg-amber-50/70 border border-amber-100">
                <div>
                  <p className="text-[11px] font-semibold uppercase text-amber-800">
                    Saldo em aberto (a pagar)
                  </p>
                  <p className="text-2xl font-extrabold text-amber-700">
                    {formatarMoeda(rc.saldoDevedorAtual)}
                  </p>
                </div>
                <button
                  onClick={() => abrirPagamento(rc)}
                  disabled={rc.saldoDevedorAtual <= 0}
                  className="px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-40 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                >
                  <CheckCircle2 className="w-4 h-4" />
                  Pagar / Abater
                </button>
              </div>

              {/* Compras marcadas no mês */}
              {rc.lancamentosMes.length > 0 && (
                <div>
                  <p className="text-xs font-bold text-slate-600 mb-2">
                    Compras marcadas neste mês
                  </p>
                  <div className="divide-y divide-slate-100">
                    {rc.lancamentosMes.map((l) => (
                      <div
                        key={l.lan_id}
                        className="py-2 flex items-center justify-between text-xs"
                      >
                        <span className="text-slate-700">
                          {formatarDataCurta(l.lan_data)} • {l.lan_descricao}
                        </span>
                        <span className="font-bold text-slate-900">
                          {formatarMoeda(Number(l.lan_valor))}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Pagamentos realizados no mês */}
              {rc.pagamentosMes.length > 0 && (
                <div className="pt-2 border-t border-slate-100">
                  <p className="text-xs font-bold text-emerald-700 mb-2">
                    Pagamentos / Abatimentos neste mês
                  </p>
                  <div className="divide-y divide-slate-100">
                    {rc.pagamentosMes.map((p) => (
                      <div
                        key={p.pca_id}
                        className="py-2 flex items-center justify-between text-xs"
                      >
                        <span className="text-slate-600">
                          {formatarDataCurta(p.pca_data)} •{" "}
                          {p.pca_forma_pagamento.toUpperCase()}
                          {p.pca_observacao ? ` • ${p.pca_observacao}` : ""}
                        </span>
                        <div className="flex items-center gap-2">
                          <span className="font-bold text-emerald-600">
                            -{formatarMoeda(Number(p.pca_valor))}
                          </span>
                          <button
                            onClick={() => excluirPagamento(p.pca_id)}
                            className="text-slate-300 hover:text-rose-500 cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          ))}
        </div>
      )}

      {/* Modal Criar/Editar Caderneta */}
      {modalCad && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4">
          <div className="bg-white w-full sm:max-w-md rounded-t-3xl sm:rounded-3xl p-6 shadow-2xl">
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-base font-bold text-slate-900">
                {editandoId ? "Editar Caderneta" : "Nova Caderneta (Fiado)"}
              </h3>
              <button
                onClick={() => setModalCad(false)}
                className="p-1.5 rounded-full hover:bg-slate-100 cursor-pointer"
              >
                <X className="w-5 h-5 text-slate-500" />
              </button>
            </div>
            <form onSubmit={salvarCaderneta} className="space-y-3.5">
              <div>
                <label className="block text-xs font-semibold text-slate-500 mb-1">
                  Nome do Local
                </label>
                <input
                  type="text"
                  required
                  value={nome}
                  onChange={(e) => setNome(e.target.value)}
                  placeholder="Ex: Mercadinho do Bairro, Padaria"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-500 mb-1">
                  Dia habitual de acerto
                </label>
                <input
                  type="number"
                  min={1}
                  max={31}
                  value={diaAcerto}
                  onChange={(e) => setDiaAcerto(Number(e.target.value))}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm"
                />
              </div>
              <button
                type="submit"
                disabled={salvando}
                className="w-full py-3 rounded-xl bg-amber-600 hover:bg-amber-700 text-white font-semibold text-sm cursor-pointer"
              >
                {salvando ? "Salvando..." : "Salvar Caderneta"}
              </button>
            </form>
          </div>
        </div>
      )}

      {/* Modal Pagar / Abater Caderneta */}
      {pagandoCad && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4">
          <div className="bg-white w-full sm:max-w-md rounded-t-3xl sm:rounded-3xl p-6 shadow-2xl">
            <div className="flex items-center justify-between mb-3">
              <h3 className="text-base font-bold text-slate-900">
                Pagar {pagandoCad.caderneta.cad_nome}
              </h3>
              <button
                onClick={() => setPagandoCad(null)}
                className="p-1.5 rounded-full hover:bg-slate-100 cursor-pointer"
              >
                <X className="w-5 h-5 text-slate-500" />
              </button>
            </div>
            <p className="text-xs text-slate-500 mb-4">
              Saldo em aberto:{" "}
              <strong>{formatarMoeda(pagandoCad.saldoDevedorAtual)}</strong>. Você pode
              pagar tudo ou informar apenas a parte que pagou agora (o restante fica
              salvo automaticamente).
            </p>
            <form onSubmit={confirmarPagamento} className="space-y-3.5">
              <div>
                <label className="block text-xs font-semibold text-slate-500 mb-1">
                  Valor que está pagando (R$)
                </label>
                <input
                  type="text"
                  required
                  inputMode="decimal"
                  value={valorPagar}
                  onChange={(e) => setValorPagar(e.target.value)}
                  className="w-full px-4 py-3 rounded-xl border border-slate-200 text-lg font-bold text-center"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-500 mb-1">
                  Forma de pagamento
                </label>
                <div className="grid grid-cols-3 gap-2">
                  {(["pix", "debito", "dinheiro"] as const).map((f) => (
                    <button
                      type="button"
                      key={f}
                      onClick={() => setFormaPagar(f)}
                      className={`py-2 rounded-xl text-xs font-semibold border cursor-pointer ${
                        formaPagar === f
                          ? "bg-emerald-600 text-white border-emerald-600"
                          : "bg-white text-slate-600 border-slate-200"
                      }`}
                    >
                      {f === "pix" ? "Pix" : f === "debito" ? "Débito" : "Dinheiro"}
                    </button>
                  ))}
                </div>
              </div>

              {formaPagar === "dinheiro" ? (
                <div className="p-2.5 rounded-xl bg-emerald-50 text-emerald-800 text-xs flex items-center gap-2">
                  <Banknote className="w-4 h-4 shrink-0" />
                  Debita da <strong>{carteira?.con_nome ?? "Carteira"}</strong>
                </div>
              ) : (
                <div>
                  <label className="block text-xs font-semibold text-slate-500 mb-1">
                    Qual conta bancária?
                  </label>
                  <select
                    value={contaPagarId || contasBancarias[0]?.con_id || ""}
                    onChange={(e) => setContaPagarId(e.target.value)}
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

              <div>
                <label className="block text-xs font-semibold text-slate-500 mb-1">
                  Observação (opcional)
                </label>
                <input
                  type="text"
                  value={obsPagar}
                  onChange={(e) => setObsPagar(e.target.value)}
                  placeholder="Ex: Pagamento parcial"
                  className="w-full px-3.5 py-2 rounded-xl border border-slate-200 text-sm"
                />
              </div>

              <button
                type="submit"
                disabled={salvando}
                className="w-full py-3 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-semibold text-sm cursor-pointer"
              >
                {salvando ? "Registrando..." : "Confirmar Pagamento"}
              </button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
