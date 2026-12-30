"use client";

import { useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { Categoria, Conta, ContextoFinanceiro } from "@/types/financeiro";
import { ResumoFinanceiroMes, salarioPrevistoEfetivo } from "@/lib/calculos";
import { formatarCompetencia, formatarMoeda, hojeIso } from "@/lib/format";
import {
  PiggyBank,
  Plus,
  Copy,
  Check,
  Users,
  ArrowRightLeft,
  X,
  Landmark,
  Banknote,
  Tag,
  Pencil,
  Trash2,
  TrendingUp,
  History,
} from "lucide-react";

interface Props {
  ctx: ContextoFinanceiro;
  resumo: ResumoFinanceiroMes;
  onAtualizar: () => Promise<void>;
}

const CORES_CONTA = ["#009ee3", "#820ad1", "#0f172a", "#ea580c", "#16a34a", "#e11d48"];
const CORES_CAT = ["#10b981", "#6366f1", "#f59e0b", "#ef4444", "#ec4899", "#3b82f6", "#8b5cf6", "#06b6d4", "#64748b"];

export function AbaCaixinhas({ ctx, resumo, onAtualizar }: Props) {
  const supabase = createClient();
  const [copiado, setCopiado] = useState(false);

  // Modal Conta Bancária (criar/editar)
  const [modalBanco, setModalBanco] = useState(false);
  const [editBancoId, setEditBancoId] = useState<string | null>(null);
  const [nomeBanco, setNomeBanco] = useState("");
  const [saldoBanco, setSaldoBanco] = useState("");
  const [corBanco, setCorBanco] = useState("#009ee3");

  // Modal Caixinha (criar/editar vinculada a uma conta bancária)
  const [modalCaixinha, setModalCaixinha] = useState(false);
  const [editCaixinhaId, setEditCaixinhaId] = useState<string | null>(null);
  const [nomeCaixinha, setNomeCaixinha] = useState("");
  const [paiCaixinhaId, setPaiCaixinhaId] = useState("");
  const [metaCaixinha, setMetaCaixinha] = useState("");
  const [saldoCaixinha, setSaldoCaixinha] = useState("");

  // Modal Guardar na Caixinha
  const [modalGuardar, setModalGuardar] = useState<Conta | null>(null);
  const [valorGuardar, setValorGuardar] = useState("");

  // Modal Categoria (Entrada / Saída)
  const [abaCat, setAbaCat] = useState<"saida" | "entrada">("saida");
  const [modalCat, setModalCat] = useState(false);
  const [editCatId, setEditCatId] = useState<string | null>(null);
  const [nomeCat, setNomeCat] = useState("");
  const [tipoCat, setTipoCat] = useState<"saida" | "entrada">("saida");
  const [corCat, setCorCat] = useState("#6366f1");

  // Config família
  const [salarioPrevisto, setSalarioPrevisto] = useState(
    String(ctx.familia.fam_salario_previsto || "").replace(".", ",")
  );
  const [diaPagamento, setDiaPagamento] = useState(ctx.familia.fam_dia_pagamento);
  const [compInicio, setCompInicio] = useState(
    ctx.familia.fam_competencia_inicio || "2027-01"
  );
  // Modal Reajuste de Salário
  const [modalReajusteSal, setModalReajusteSal] = useState(false);
  const [novoSalReajuste, setNovoSalReajuste] = useState("");
  const [compInicioSal, setCompInicioSal] = useState(resumo.competencia);
  const [motivoSal, setMotivoSal] = useState("");

  const [salvando, setSalvando] = useState(false);

  const salarioAtualNoMes = salarioPrevistoEfetivo(
    ctx.familia,
    resumo.competencia,
    ctx.reajustesSalario
  );
  const historicoSalario = [...ctx.reajustesSalario].sort((a, b) =>
    b.rsa_competencia_inicio.localeCompare(a.rsa_competencia_inicio)
  );

  const contasBancarias = ctx.contas.filter((c) => c.con_tipo === "corrente" && c.con_ativa);
  const carteira = ctx.contas.find((c) => c.con_tipo === "dinheiro" && c.con_ativa);
  const caixinhas = ctx.contas.filter((c) => c.con_tipo === "caixinha" && c.con_ativa);
  const contasMap = new Map(ctx.contas.map((c) => [c.con_id, c]));

  const categoriasFiltradas = ctx.categorias.filter(
    (c) => c.cat_ativa && c.cat_tipo === abaCat
  );

  const parseNum = (v: string) =>
    Number(v.replace(/\./g, "").replace(",", ".")) || 0;

  function copiarCodigo() {
    navigator.clipboard.writeText(ctx.familia.fam_codigo_convite);
    setCopiado(true);
    setTimeout(() => setCopiado(false), 2000);
  }

  // --- Contas Bancárias / Carteira ---
  function abrirNovoBanco() {
    setEditBancoId(null);
    setNomeBanco("");
    setSaldoBanco("");
    setCorBanco("#009ee3");
    setModalBanco(true);
  }

  function abrirEditarConta(c: Conta) {
    setEditBancoId(c.con_id);
    setNomeBanco(c.con_nome);
    setSaldoBanco(Number(c.con_saldo_inicial || 0).toFixed(2).replace(".", ","));
    setCorBanco(c.con_cor);
    setModalBanco(true);
  }

  async function salvarBanco(e: React.FormEvent) {
    e.preventDefault();
    setSalvando(true);
    try {
      if (editBancoId) {
        const { error } = await supabase
          .from("tb_contas")
          .update({
            con_nome: nomeBanco.trim(),
            con_saldo_inicial: parseNum(saldoBanco),
            con_cor: corBanco,
          })
          .eq("con_id", editBancoId);
        if (error) throw error;
      } else {
        const { error } = await supabase.from("tb_contas").insert({
          con_fam_id: ctx.familia.fam_id,
          con_usu_id: ctx.usuario.usu_id,
          con_nome: nomeBanco.trim(),
          con_tipo: "corrente",
          con_saldo_inicial: parseNum(saldoBanco),
          con_cor: corBanco,
        });
        if (error) throw error;
      }
      setModalBanco(false);
      await onAtualizar();
    } finally {
      setSalvando(false);
    }
  }

  // --- Caixinhas ---
  function abrirNovaCaixinha() {
    setEditCaixinhaId(null);
    setNomeCaixinha("");
    setPaiCaixinhaId(contasBancarias[0]?.con_id ?? "");
    setMetaCaixinha("");
    setSaldoCaixinha("");
    setModalCaixinha(true);
  }

  function abrirEditarCaixinha(c: Conta) {
    setEditCaixinhaId(c.con_id);
    setNomeCaixinha(c.con_nome);
    setPaiCaixinhaId(c.con_pai_id ?? contasBancarias[0]?.con_id ?? "");
    setMetaCaixinha(c.con_meta_valor ? Number(c.con_meta_valor).toFixed(2).replace(".", ",") : "");
    setSaldoCaixinha(Number(c.con_saldo_inicial || 0).toFixed(2).replace(".", ","));
    setModalCaixinha(true);
  }

  async function salvarCaixinha(e: React.FormEvent) {
    e.preventDefault();
    setSalvando(true);
    try {
      const payload = {
        con_nome: nomeCaixinha.trim(),
        con_pai_id: paiCaixinhaId || contasBancarias[0]?.con_id || null,
        con_saldo_inicial: parseNum(saldoCaixinha),
        con_meta_valor: parseNum(metaCaixinha) || null,
      };
      if (editCaixinhaId) {
        const { error } = await supabase
          .from("tb_contas")
          .update(payload)
          .eq("con_id", editCaixinhaId);
        if (error) throw error;
      } else {
        const { error } = await supabase.from("tb_contas").insert({
          con_fam_id: ctx.familia.fam_id,
          con_usu_id: ctx.usuario.usu_id,
          con_tipo: "caixinha",
          con_cor: "#10b981",
          ...payload,
        });
        if (error) throw error;
      }
      setModalCaixinha(false);
      await onAtualizar();
    } finally {
      setSalvando(false);
    }
  }

  async function guardarNaCaixinha(e: React.FormEvent) {
    e.preventDefault();
    if (!modalGuardar) return;
    const origemId = modalGuardar.con_pai_id ?? contasBancarias[0]?.con_id;
    if (!origemId) return;
    setSalvando(true);
    try {
      const val = parseNum(valorGuardar);
      if (val <= 0) return;

      const { error } = await supabase.from("tb_lancamentos").insert({
        lan_fam_id: ctx.familia.fam_id,
        lan_usu_id: ctx.usuario.usu_id,
        lan_con_id: origemId,
        lan_con_destino_id: modalGuardar.con_id,
        lan_tipo: "transferencia",
        lan_forma_pagamento: "transferencia",
        lan_descricao: `Guardado em ${modalGuardar.con_nome}`,
        lan_valor: val,
        lan_data: hojeIso(),
        lan_competencia: resumo.competencia,
        lan_status: "pago",
        lan_origem: "manual",
      });
      if (error) throw error;
      setValorGuardar("");
      setModalGuardar(null);
      await onAtualizar();
    } finally {
      setSalvando(false);
    }
  }

  // --- Categorias ---
  function abrirNovaCategoria() {
    setEditCatId(null);
    setNomeCat("");
    setTipoCat(abaCat);
    setCorCat(abaCat === "entrada" ? "#10b981" : "#6366f1");
    setModalCat(true);
  }

  function abrirEditarCategoria(c: Categoria) {
    setEditCatId(c.cat_id);
    setNomeCat(c.cat_nome);
    setTipoCat(c.cat_tipo);
    setCorCat(c.cat_cor);
    setModalCat(true);
  }

  async function salvarCategoria(e: React.FormEvent) {
    e.preventDefault();
    setSalvando(true);
    try {
      if (editCatId) {
        const { error } = await supabase
          .from("tb_categorias")
          .update({
            cat_nome: nomeCat.trim(),
            cat_tipo: tipoCat,
            cat_cor: corCat,
          })
          .eq("cat_id", editCatId);
        if (error) throw error;
      } else {
        const { error } = await supabase.from("tb_categorias").insert({
          cat_fam_id: ctx.familia.fam_id,
          cat_nome: nomeCat.trim(),
          cat_tipo: tipoCat,
          cat_cor: corCat,
        });
        if (error) throw error;
      }
      setModalCat(false);
      await onAtualizar();
    } finally {
      setSalvando(false);
    }
  }

  async function arquivarCategoria(catId: string) {
    if (!confirm("Remover esta categoria?")) return;
    await supabase
      .from("tb_categorias")
      .update({ cat_ativa: false })
      .eq("cat_id", catId);
    await onAtualizar();
  }

  async function salvarReajusteSalario(e: React.FormEvent) {
    e.preventDefault();
    const novoVal = parseNum(novoSalReajuste);
    if (novoVal < 0) return;
    setSalvando(true);
    try {
      const { error } = await supabase.from("tb_reajustes_salario").insert({
        rsa_fam_id: ctx.familia.fam_id,
        rsa_valor_anterior: salarioAtualNoMes,
        rsa_valor_novo: novoVal,
        rsa_competencia_inicio: compInicioSal,
        rsa_motivo: motivoSal.trim() || null,
      });
      if (error) throw error;
      setModalReajusteSal(false);
      setNovoSalReajuste("");
      setMotivoSal("");
      await onAtualizar();
    } finally {
      setSalvando(false);
    }
  }

  async function salvarConfigFamilia(e: React.FormEvent) {
    e.preventDefault();
    setSalvando(true);
    try {
      await supabase
        .from("tb_familias")
        .update({
          fam_salario_previsto: parseNum(salarioPrevisto),
          fam_dia_pagamento: diaPagamento,
          fam_competencia_inicio: compInicio || "2027-01",
        })
        .eq("fam_id", ctx.familia.fam_id);
      await onAtualizar();
    } finally {
      setSalvando(false);
    }
  }

  return (
    <div className="space-y-6">
      {/* Contas Bancárias + Carteira */}
      <div>
        <div className="flex items-center justify-between mb-3">
          <h2 className="text-lg font-bold text-slate-900">Contas Bancárias & Carteira</h2>
          <button
            onClick={abrirNovoBanco}
            className="px-3 py-1.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold flex items-center gap-1 cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            Nova Conta
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          {contasBancarias.map((c) => (
            <div
              key={c.con_id}
              className="text-white rounded-2xl p-5 shadow-md relative"
              style={{ backgroundColor: c.con_cor }}
            >
              <button
                onClick={() => abrirEditarConta(c)}
                className="absolute top-3 right-3 p-1.5 rounded-lg bg-white/15 hover:bg-white/25 text-white cursor-pointer"
                title="Editar conta"
              >
                <Pencil className="w-3.5 h-3.5" />
              </button>
              <div className="flex items-center gap-1.5 text-white/80 text-xs font-medium">
                <Landmark className="w-4 h-4" />
                Conta Bancária (Pix / Débito)
              </div>
              <p className="text-base font-bold mt-1">{c.con_nome}</p>
              <p className="text-2xl font-extrabold mt-3">
                {formatarMoeda(resumo.saldoPorConta[c.con_id] ?? 0)}
              </p>
            </div>
          ))}

          {carteira && (
            <div className="bg-gradient-to-br from-emerald-600 to-emerald-700 text-white rounded-2xl p-5 shadow-md relative">
              <button
                onClick={() => abrirEditarConta(carteira)}
                className="absolute top-3 right-3 p-1.5 rounded-lg bg-white/15 hover:bg-white/25 text-white cursor-pointer"
                title="Ajustar saldo inicial da carteira"
              >
                <Pencil className="w-3.5 h-3.5" />
              </button>
              <div className="flex items-center gap-1.5 text-emerald-100 text-xs font-medium">
                <Banknote className="w-4 h-4" />
                Dinheiro Vivo
              </div>
              <p className="text-base font-bold mt-1">{carteira.con_nome}</p>
              <p className="text-2xl font-extrabold mt-3">
                {formatarMoeda(resumo.saldoPorConta[carteira.con_id] ?? 0)}
              </p>
            </div>
          )}
        </div>
      </div>

      {/* Caixinhas vinculadas às Contas Bancárias */}
      <div>
        <div className="flex items-center justify-between mb-3">
          <h3 className="text-sm font-bold text-slate-800 flex items-center gap-1.5">
            <PiggyBank className="w-4 h-4 text-emerald-600" />
            Caixinhas (vinculadas ao banco)
          </h3>
          <button
            onClick={abrirNovaCaixinha}
            className="px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold flex items-center gap-1 cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            Nova Caixinha
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          {caixinhas.map((c) => {
            const saldo = resumo.saldoPorConta[c.con_id] ?? 0;
            const meta = Number(c.con_meta_valor || 0);
            const pct = meta > 0 ? Math.min(100, (saldo / meta) * 100) : 0;
            const bancoPai = c.con_pai_id ? contasMap.get(c.con_pai_id) : undefined;

            return (
              <div
                key={c.con_id}
                className="bg-white rounded-2xl p-4 border border-slate-100 shadow-sm"
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <p className="text-sm font-bold text-slate-900">{c.con_nome}</p>
                    <p className="text-[11px] text-slate-400">
                      Banco: {bancoPai?.con_nome ?? "Sem vínculo"}
                    </p>
                    <p className="text-xl font-bold text-emerald-600 mt-1">
                      {formatarMoeda(saldo)}
                    </p>
                  </div>
                  <div className="flex items-center gap-1">
                    <button
                      onClick={() => abrirEditarCaixinha(c)}
                      className="p-1.5 text-slate-400 hover:text-indigo-600 cursor-pointer"
                      title="Editar caixinha"
                    >
                      <Pencil className="w-3.5 h-3.5" />
                    </button>
                    <button
                      onClick={() => setModalGuardar(c)}
                      className="px-2.5 py-1.5 rounded-lg bg-emerald-50 hover:bg-emerald-100 text-emerald-700 text-xs font-semibold flex items-center gap-1 cursor-pointer"
                    >
                      <ArrowRightLeft className="w-3.5 h-3.5" />
                      Guardar
                    </button>
                  </div>
                </div>

                {meta > 0 && (
                  <div className="mt-3">
                    <div className="flex justify-between text-[11px] text-slate-500 mb-1">
                      <span>Meta: {formatarMoeda(meta)}</span>
                      <span className="font-semibold">{Math.round(pct)}%</span>
                    </div>
                    <div className="h-2 rounded-full bg-slate-100 overflow-hidden">
                      <div
                        className="h-full rounded-full bg-emerald-500"
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>

      {/* Cadastro de Categorias (Entrada & Saída) */}
      <div className="bg-white rounded-2xl p-5 border border-slate-100 shadow-sm space-y-4">
        <div className="flex items-center justify-between flex-wrap gap-2">
          <h3 className="text-sm font-bold text-slate-900 flex items-center gap-1.5">
            <Tag className="w-4 h-4 text-indigo-600" />
            Categorias
          </h3>
          <div className="flex items-center gap-2">
            <div className="grid grid-cols-2 p-0.5 bg-slate-100 rounded-lg">
              <button
                onClick={() => setAbaCat("saida")}
                className={`px-3 py-1 text-xs font-semibold rounded-md cursor-pointer ${
                  abaCat === "saida"
                    ? "bg-white text-slate-900 shadow-xs"
                    : "text-slate-500"
                }`}
              >
                Saídas
              </button>
              <button
                onClick={() => setAbaCat("entrada")}
                className={`px-3 py-1 text-xs font-semibold rounded-md cursor-pointer ${
                  abaCat === "entrada"
                    ? "bg-white text-slate-900 shadow-xs"
                    : "text-slate-500"
                }`}
              >
                Entradas
              </button>
            </div>
            <button
              onClick={abrirNovaCategoria}
              className="px-3 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold flex items-center gap-1 cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              Nova
            </button>
          </div>
        </div>

        <div className="flex flex-wrap gap-2">
          {categoriasFiltradas.map((c) => (
            <div
              key={c.cat_id}
              className="px-3 py-1.5 rounded-full bg-slate-50 border border-slate-200 text-xs font-medium text-slate-700 flex items-center gap-2"
            >
              <span
                className="w-2.5 h-2.5 rounded-full"
                style={{ backgroundColor: c.cat_cor }}
              />
              <span>{c.cat_nome}</span>
              <button
                onClick={() => abrirEditarCategoria(c)}
                className="text-slate-400 hover:text-indigo-600 cursor-pointer"
                title="Editar"
              >
                <Pencil className="w-3 h-3" />
              </button>
              <button
                onClick={() => arquivarCategoria(c.cat_id)}
                className="text-slate-300 hover:text-rose-500 cursor-pointer"
                title="Remover"
              >
                <Trash2 className="w-3 h-3" />
              </button>
            </div>
          ))}
        </div>
      </div>

      {/* Família & Ciclo */}
      <div className="bg-white rounded-2xl p-5 border border-slate-100 shadow-sm space-y-4">
        <div className="flex items-center justify-between flex-wrap gap-3">
          <div>
            <h3 className="text-sm font-bold text-slate-900 flex items-center gap-1.5">
              <Users className="w-4 h-4 text-indigo-600" />
              Família: {ctx.familia.fam_nome}
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              Código de convite para sua esposa entrar com o login dela:
            </p>
          </div>
          <button
            onClick={copiarCodigo}
            className="px-3.5 py-2 rounded-xl bg-indigo-50 hover:bg-indigo-100 text-indigo-700 font-mono text-xs font-bold flex items-center gap-2 cursor-pointer"
          >
            {ctx.familia.fam_codigo_convite}
            {copiado ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
          </button>
        </div>

        <form
          onSubmit={salvarConfigFamilia}
          className="pt-3 border-t border-slate-100 grid grid-cols-1 sm:grid-cols-4 gap-3 items-end"
        >
          <div>
            <label className="block text-xs font-semibold text-slate-500 mb-1">
              Salário Base Previsto (R$)
            </label>
            <input
              type="text"
              inputMode="decimal"
              value={salarioPrevisto}
              onChange={(e) => setSalarioPrevisto(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-500 mb-1">
              Dia do Pagamento
            </label>
            <input
              type="number"
              min={1}
              max={31}
              value={diaPagamento}
              onChange={(e) => setDiaPagamento(Number(e.target.value))}
              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-500 mb-1">
              Mês de Início
            </label>
            <input
              type="month"
              value={compInicio}
              onChange={(e) => setCompInicio(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm"
            />
          </div>
          <button
            type="submit"
            disabled={salvando}
            className="py-2.5 px-4 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold cursor-pointer"
          >
            {salvando ? "Salvando..." : "Atualizar Ciclo"}
          </button>
        </form>

        {/* Reajuste de Salário com Histórico (deste mês em diante) */}
        <div className="pt-3 border-t border-slate-100 space-y-2.5">
          <div className="flex items-center justify-between flex-wrap gap-2">
            <div>
              <p className="text-xs font-bold text-slate-800">
                Salário previsto vigente em {formatarCompetencia(resumo.competencia)}:{" "}
                <span className="text-emerald-600">{formatarMoeda(salarioAtualNoMes)}</span>
              </p>
              <p className="text-[11px] text-slate-400">
                Use &quot;Reajustar Salário&quot; para aumentos ou troca de emprego sem alterar meses anteriores.
              </p>
            </div>
            <button
              type="button"
              onClick={() => {
                setNovoSalReajuste(salarioAtualNoMes.toFixed(2).replace(".", ","));
                setCompInicioSal(resumo.competencia);
                setModalReajusteSal(true);
              }}
              className="px-3 py-1.5 rounded-xl bg-indigo-50 hover:bg-indigo-100 text-indigo-700 text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
            >
              <TrendingUp className="w-3.5 h-3.5" />
              Reajustar Salário
            </button>
          </div>

          {historicoSalario.length > 0 && (
            <div className="space-y-1">
              {historicoSalario.slice(0, 3).map((h) => (
                <p
                  key={h.rsa_id}
                  className="text-[11px] text-slate-500 flex items-center gap-1.5"
                >
                  <History className="w-3 h-3 text-indigo-400 shrink-0" />
                  <span>
                    A partir de{" "}
                    <strong className="text-slate-700">
                      {formatarCompetencia(h.rsa_competencia_inicio)}
                    </strong>
                    : {formatarMoeda(Number(h.rsa_valor_anterior))} →{" "}
                    <strong className="text-emerald-700">
                      {formatarMoeda(Number(h.rsa_valor_novo))}
                    </strong>
                    {h.rsa_motivo ? ` (${h.rsa_motivo})` : ""}
                  </span>
                </p>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Modal Conta Bancária */}
      {modalBanco && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4">
          <div className="bg-white w-full sm:max-w-md rounded-t-3xl sm:rounded-3xl p-6 shadow-2xl">
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-base font-bold text-slate-900">
                {editBancoId ? "Editar Conta" : "Nova Conta Bancária"}
              </h3>
              <button
                onClick={() => setModalBanco(false)}
                className="p-1.5 rounded-full hover:bg-slate-100 cursor-pointer"
              >
                <X className="w-5 h-5 text-slate-500" />
              </button>
            </div>
            <form onSubmit={salvarBanco} className="space-y-3.5">
              <div>
                <label className="block text-xs font-semibold text-slate-500 mb-1">
                  Nome da Conta
                </label>
                <input
                  type="text"
                  required
                  value={nomeBanco}
                  onChange={(e) => setNomeBanco(e.target.value)}
                  placeholder="Ex: Mercado Pago, Nubank, Itaú"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-500 mb-1">
                  Saldo Inicial (R$)
                </label>
                <input
                  type="text"
                  inputMode="decimal"
                  value={saldoBanco}
                  onChange={(e) => setSaldoBanco(e.target.value)}
                  placeholder="0,00"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-500 mb-1.5">
                  Cor
                </label>
                <div className="flex gap-2">
                  {CORES_CONTA.map((c) => (
                    <button
                      type="button"
                      key={c}
                      onClick={() => setCorBanco(c)}
                      className={`w-7 h-7 rounded-full cursor-pointer ${
                        corBanco === c ? "ring-2 ring-offset-2 ring-slate-900" : ""
                      }`}
                      style={{ backgroundColor: c }}
                    />
                  ))}
                </div>
              </div>
              <button
                type="submit"
                disabled={salvando}
                className="w-full py-3 rounded-xl bg-slate-900 hover:bg-slate-800 text-white font-semibold text-sm cursor-pointer"
              >
                {salvando ? "Salvando..." : "Salvar Conta"}
              </button>
            </form>
          </div>
        </div>
      )}

      {/* Modal Caixinha */}
      {modalCaixinha && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4">
          <div className="bg-white w-full sm:max-w-md rounded-t-3xl sm:rounded-3xl p-6 shadow-2xl">
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-base font-bold text-slate-900">
                {editCaixinhaId ? "Editar Caixinha" : "Nova Caixinha"}
              </h3>
              <button
                onClick={() => setModalCaixinha(false)}
                className="p-1.5 rounded-full hover:bg-slate-100 cursor-pointer"
              >
                <X className="w-5 h-5 text-slate-500" />
              </button>
            </div>
            <form onSubmit={salvarCaixinha} className="space-y-3.5">
              <div>
                <label className="block text-xs font-semibold text-slate-500 mb-1">
                  Nome da Caixinha
                </label>
                <input
                  type="text"
                  required
                  value={nomeCaixinha}
                  onChange={(e) => setNomeCaixinha(e.target.value)}
                  placeholder="Ex: Enxoval do Bebê, Reserva, IPVA"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-500 mb-1">
                  Pertence a qual Conta Bancária?
                </label>
                <select
                  value={paiCaixinhaId}
                  onChange={(e) => setPaiCaixinhaId(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 bg-white text-sm"
                >
                  {contasBancarias.map((b) => (
                    <option key={b.con_id} value={b.con_id}>
                      {b.con_nome}
                    </option>
                  ))}
                </select>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-500 mb-1">
                    Já guardado (R$)
                  </label>
                  <input
                    type="text"
                    inputMode="decimal"
                    value={saldoCaixinha}
                    onChange={(e) => setSaldoCaixinha(e.target.value)}
                    placeholder="0,00"
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-500 mb-1">
                    Meta (R$)
                  </label>
                  <input
                    type="text"
                    inputMode="decimal"
                    value={metaCaixinha}
                    onChange={(e) => setMetaCaixinha(e.target.value)}
                    placeholder="5000,00"
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm"
                  />
                </div>
              </div>
              <button
                type="submit"
                disabled={salvando}
                className="w-full py-3 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-semibold text-sm cursor-pointer"
              >
                {salvando ? "Salvando..." : "Salvar Caixinha"}
              </button>
            </form>
          </div>
        </div>
      )}

      {/* Modal Guardar na Caixinha */}
      {modalGuardar && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4">
          <div className="bg-white w-full sm:max-w-sm rounded-t-3xl sm:rounded-3xl p-6 shadow-2xl">
            <div className="flex items-center justify-between mb-3">
              <h3 className="text-base font-bold text-slate-900">
                Guardar em {modalGuardar.con_nome}
              </h3>
              <button
                onClick={() => setModalGuardar(null)}
                className="p-1.5 rounded-full hover:bg-slate-100 cursor-pointer"
              >
                <X className="w-5 h-5 text-slate-500" />
              </button>
            </div>
            <p className="text-xs text-slate-500 mb-4">
              Transfere de{" "}
              <strong>
                {(modalGuardar.con_pai_id
                  ? contasMap.get(modalGuardar.con_pai_id)?.con_nome
                  : contasBancarias[0]?.con_nome) ?? "sua conta"}
              </strong>{" "}
              para a caixinha.
            </p>
            <form onSubmit={guardarNaCaixinha} className="space-y-4">
              <input
                type="text"
                required
                inputMode="decimal"
                value={valorGuardar}
                onChange={(e) => setValorGuardar(e.target.value)}
                placeholder="Ex: 200,00"
                className="w-full px-4 py-3 rounded-xl border border-slate-200 text-lg font-bold text-center"
              />
              <button
                type="submit"
                disabled={salvando}
                className="w-full py-3 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-semibold text-sm cursor-pointer"
              >
                {salvando ? "Transferindo..." : "Confirmar"}
              </button>
            </form>
          </div>
        </div>
      )}

      {/* Modal Categoria */}
      {modalCat && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4">
          <div className="bg-white w-full sm:max-w-sm rounded-t-3xl sm:rounded-3xl p-6 shadow-2xl">
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-base font-bold text-slate-900">
                {editCatId ? "Editar Categoria" : "Nova Categoria"}
              </h3>
              <button
                onClick={() => setModalCat(false)}
                className="p-1.5 rounded-full hover:bg-slate-100 cursor-pointer"
              >
                <X className="w-5 h-5 text-slate-500" />
              </button>
            </div>
            <form onSubmit={salvarCategoria} className="space-y-3.5">
              <div>
                <label className="block text-xs font-semibold text-slate-500 mb-1">
                  Nome
                </label>
                <input
                  type="text"
                  required
                  value={nomeCat}
                  onChange={(e) => setNomeCat(e.target.value)}
                  placeholder="Ex: Padaria, Bônus, Pet"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-500 mb-1">
                  Tipo
                </label>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setTipoCat("saida")}
                    className={`py-2 rounded-xl text-xs font-semibold border cursor-pointer ${
                      tipoCat === "saida"
                        ? "bg-rose-600 text-white border-rose-600"
                        : "bg-white text-slate-600 border-slate-200"
                    }`}
                  >
                    Saída
                  </button>
                  <button
                    type="button"
                    onClick={() => setTipoCat("entrada")}
                    className={`py-2 rounded-xl text-xs font-semibold border cursor-pointer ${
                      tipoCat === "entrada"
                        ? "bg-emerald-600 text-white border-emerald-600"
                        : "bg-white text-slate-600 border-slate-200"
                    }`}
                  >
                    Entrada
                  </button>
                </div>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-500 mb-1.5">
                  Cor
                </label>
                <div className="flex flex-wrap gap-2">
                  {CORES_CAT.map((c) => (
                    <button
                      type="button"
                      key={c}
                      onClick={() => setCorCat(c)}
                      className={`w-7 h-7 rounded-full cursor-pointer ${
                        corCat === c ? "ring-2 ring-offset-2 ring-slate-900" : ""
                      }`}
                      style={{ backgroundColor: c }}
                    />
                  ))}
                </div>
              </div>
              <button
                type="submit"
                disabled={salvando}
                className="w-full py-3 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-semibold text-sm cursor-pointer"
              >
                {salvando ? "Salvando..." : "Salvar Categoria"}
              </button>
            </form>
          </div>
        </div>
      )}

      {/* Modal Reajuste de Salário */}
      {modalReajusteSal && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4">
          <div className="bg-white w-full sm:max-w-md rounded-t-3xl sm:rounded-3xl p-6 shadow-2xl">
            <div className="flex items-center justify-between mb-3">
              <h3 className="text-base font-bold text-slate-900">
                Reajustar Salário Base Previsto
              </h3>
              <button
                onClick={() => setModalReajusteSal(false)}
                className="p-1.5 rounded-full hover:bg-slate-100 cursor-pointer"
              >
                <X className="w-5 h-5 text-slate-500" />
              </button>
            </div>
            <p className="text-xs text-slate-500 mb-4">
              O novo valor passa a valer a partir do mês escolhido em diante, sem
              alterar meses anteriores.
            </p>
            <form onSubmit={salvarReajusteSalario} className="space-y-3.5">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-500 mb-1">
                    Salário Atual
                  </label>
                  <input
                    type="text"
                    disabled
                    value={formatarMoeda(salarioAtualNoMes)}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-100 bg-slate-50 text-sm text-slate-500"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-500 mb-1">
                    Novo Salário (R$)
                  </label>
                  <input
                    type="text"
                    required
                    inputMode="decimal"
                    value={novoSalReajuste}
                    onChange={(e) => setNovoSalReajuste(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm font-bold"
                  />
                </div>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-500 mb-1">
                  A partir do mês
                </label>
                <input
                  type="month"
                  required
                  value={compInicioSal}
                  onChange={(e) => setCompInicioSal(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-500 mb-1">
                  Motivo (opcional)
                </label>
                <input
                  type="text"
                  value={motivoSal}
                  onChange={(e) => setMotivoSal(e.target.value)}
                  placeholder="Ex: Aumento anual, Novo emprego"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm"
                />
              </div>
              <button
                type="submit"
                disabled={salvando}
                className="w-full py-3 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-semibold text-sm cursor-pointer"
              >
                {salvando ? "Salvando..." : "Aplicar Reajuste"}
              </button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
