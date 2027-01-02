"use client";

import { useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { ContextoFinanceiro, Cartao, Lancamento } from "@/types/financeiro";
import { ResumoFinanceiroMes } from "@/lib/calculos";
import { formatarCompetencia, formatarDataCurta, formatarMoeda } from "@/lib/format";
import {
  CreditCard,
  Plus,
  AlertTriangle,
  Star,
  Trash2,
  Pencil,
  X,
  TrendingDown,
  Users,
} from "lucide-react";

interface Props {
  ctx: ContextoFinanceiro;
  resumo: ResumoFinanceiroMes;
  onAtualizar: () => Promise<void>;
}

const CORES_CARTAO = [
  "#009ee3", // Mercado Pago
  "#820ad1", // Nubank
  "#0f172a", // Black
  "#ea580c", // Itaú / Inter
  "#dc2626", // Santander / Bradesco
  "#059669", // Verde
];

export function AbaCartoes({ ctx, resumo, onAtualizar }: Props) {
  const supabase = createClient();
  const [modalAberto, setModalAberto] = useState(false);
  const [editandoId, setEditandoId] = useState<string | null>(null);
  const [cartaoSelecionadoId, setCartaoSelecionadoId] = useState<string | null>(
    resumo.faturasPorCartao[0]?.cartao.car_id ?? null
  );

  // Form novo cartão
  const [nome, setNome] = useState("");
  const [bandeira, setBandeira] = useState("Mastercard");
  const [titularId, setTitularId] = useState(ctx.usuario.usu_id);
  const [diaFechamento, setDiaFechamento] = useState(20);
  const [diaVencimento, setDiaVencimento] = useState(28);
  const [limiteTotal, setLimiteTotal] = useState("");
  const [tetoMensal, setTetoMensal] = useState("");
  const [principal, setPrincipal] = useState(ctx.cartoes.length === 0);
  const [cor, setCor] = useState("#009ee3");
  const [salvando, setSalvando] = useState(false);

  // Modal Editar lançamento da fatura (descrição, valor, data, categoria + divisão/reembolso)
  const [itemEditando, setItemEditando] = useState<Lancamento | null>(null);
  const [editDesc, setEditDesc] = useState("");
  const [editValor, setEditValor] = useState("");
  const [editData, setEditData] = useState("");
  const [editCatId, setEditCatId] = useState("");
  const [temDiv, setTemDiv] = useState(false);
  const [modoDiv, setModoDiv] = useState<"metade" | "terco" | "total" | "custom">("metade");
  const [pessoaDiv, setPessoaDiv] = useState("Cunhada");
  const [valorCustomDiv, setValorCustomDiv] = useState("");
  const [aplicarFuturas, setAplicarFuturas] = useState(true);

  const membrosMap = new Map(ctx.membros.map((m) => [m.usu_id, m]));
  const categoriasMap = new Map(ctx.categorias.map((c) => [c.cat_id, c]));
  const categoriasSaida = ctx.categorias.filter((c) => c.cat_ativa && c.cat_tipo === "saida");
  const divisaoPorLan = new Map(ctx.divisoes.map((d) => [d.div_lan_id, d]));

  const parseNum = (v: string) =>
    Number(v.replace(/\./g, "").replace(",", ".")) || 0;

  function abrirModalEditarItem(l: Lancamento) {
    const existente = divisaoPorLan.get(l.lan_id);
    setItemEditando(l);
    setEditDesc(l.lan_descricao);
    setEditValor(Number(l.lan_valor).toFixed(2).replace(".", ","));
    setEditData(l.lan_data.slice(0, 10));
    setEditCatId(l.lan_cat_id ?? categoriasSaida[0]?.cat_id ?? "");
    setAplicarFuturas(true);

    if (existente) {
      setTemDiv(true);
      setPessoaDiv(existente.div_pessoa);
      const val = Number(l.lan_valor);
      const dVal = Number(existente.div_valor);
      if (Math.abs(dVal - val / 2) < 0.05) {
        setModoDiv("metade");
        setValorCustomDiv("");
      } else if (Math.abs(dVal - val / 3) < 0.05) {
        setModoDiv("terco");
        setValorCustomDiv("");
      } else if (Math.abs(dVal - val) < 0.05) {
        setModoDiv("total");
        setValorCustomDiv("");
      } else {
        setModoDiv("custom");
        setValorCustomDiv(dVal.toFixed(2).replace(".", ","));
      }
    } else {
      setTemDiv(false);
      setPessoaDiv("Cunhada");
      setModoDiv("metade");
      setValorCustomDiv("");
    }
  }

  function calcularValorDivisao(): number {
    const val = parseNum(editValor);
    if (modoDiv === "metade") return Number((val / 2).toFixed(2));
    if (modoDiv === "terco") return Number((val / 3).toFixed(2));
    if (modoDiv === "total") return Number(val.toFixed(2));
    return Math.min(val, Number(parseNum(valorCustomDiv).toFixed(2)));
  }

  async function salvarEdicaoItem(e: React.FormEvent) {
    e.preventDefault();
    if (!itemEditando) return;
    const novoValor = parseNum(editValor);
    if (novoValor <= 0) return;

    setSalvando(true);
    try {
      const alvos =
        aplicarFuturas && itemEditando.lan_parcela_grupo_id
          ? ctx.lancamentos.filter(
              (x) =>
                x.lan_parcela_grupo_id === itemEditando.lan_parcela_grupo_id &&
                x.lan_competencia >= itemEditando.lan_competencia
            )
          : [itemEditando];

      const alvoIds = alvos.map((a) => a.lan_id);

      // Executa atualizações do lançamento e limpeza da divisão em paralelo
      const tarefas: PromiseLike<unknown>[] = [
        supabase
          .from("tb_lancamentos")
          .update({
            lan_descricao: editDesc.trim() || itemEditando.lan_descricao,
            lan_cat_id: editCatId || null,
            lan_valor: Number(novoValor.toFixed(2)),
            lan_data: editData,
          })
          .eq("lan_id", itemEditando.lan_id),
        supabase.from("tb_divisoes").delete().in("div_lan_id", alvoIds),
      ];

      if (alvoIds.length > 1) {
        const futurosIds = alvoIds.filter((id) => id !== itemEditando.lan_id);
        tarefas.push(
          supabase
            .from("tb_lancamentos")
            .update({
              lan_descricao: editDesc.trim() || itemEditando.lan_descricao,
              lan_cat_id: editCatId || null,
              lan_valor: Number(novoValor.toFixed(2)),
            })
            .in("lan_id", futurosIds)
        );
      }

      await Promise.all(tarefas);

      if (temDiv) {
        const valDiv = calcularValorDivisao();
        if (valDiv > 0) {
          const linhas = alvos.map((a) => ({
            div_fam_id: ctx.familia.fam_id,
            div_lan_id: a.lan_id,
            div_pessoa: pessoaDiv.trim() || "Cunhada",
            div_valor: valDiv,
            div_pago: false,
          }));
          const { error: errDiv } = await supabase
            .from("tb_divisoes")
            .insert(linhas);
          if (errDiv) throw errDiv;
        }
      }

      setItemEditando(null);
      await onAtualizar();
    } finally {
      setSalvando(false);
    }
  }

  async function excluirItemFatura() {
    if (!itemEditando) return;
    const msg =
      aplicarFuturas && itemEditando.lan_parcela_grupo_id
        ? "Excluir esta parcela e todas as parcelas futuras desta compra?"
        : "Excluir este lançamento da fatura?";
    if (!confirm(msg)) return;

    setSalvando(true);
    try {
      const alvoIds =
        aplicarFuturas && itemEditando.lan_parcela_grupo_id
          ? ctx.lancamentos
              .filter(
                (x) =>
                  x.lan_parcela_grupo_id === itemEditando.lan_parcela_grupo_id &&
                  x.lan_competencia >= itemEditando.lan_competencia
              )
              .map((a) => a.lan_id)
          : [itemEditando.lan_id];

      await supabase.from("tb_lancamentos").delete().in("lan_id", alvoIds);
      setItemEditando(null);
      await onAtualizar();
    } finally {
      setSalvando(false);
    }
  }

  const maxProjecao = Math.max(
    1,
    ...resumo.projecaoParcelas.map((p) => p.totalCasal)
  );

  function abrirNovoCartao() {
    setEditandoId(null);
    setNome("");
    setBandeira("Mastercard");
    setTitularId(ctx.usuario.usu_id);
    setDiaFechamento(20);
    setDiaVencimento(28);
    setLimiteTotal("");
    setTetoMensal("");
    setPrincipal(ctx.cartoes.length === 0);
    setCor("#009ee3");
    setModalAberto(true);
  }

  function abrirEditarCartao(c: Cartao) {
    setEditandoId(c.car_id);
    setNome(c.car_nome);
    setBandeira(c.car_bandeira);
    setTitularId(c.car_usu_id ?? ctx.usuario.usu_id);
    setDiaFechamento(c.car_dia_fechamento);
    setDiaVencimento(c.car_dia_vencimento);
    setLimiteTotal(
      c.car_limite_total ? Number(c.car_limite_total).toFixed(2).replace(".", ",") : ""
    );
    setTetoMensal(
      c.car_teto_mensal ? Number(c.car_teto_mensal).toFixed(2).replace(".", ",") : ""
    );
    setPrincipal(c.car_principal);
    setCor(c.car_cor);
    setModalAberto(true);
  }

  async function salvarCartao(e: React.FormEvent) {
    e.preventDefault();
    setSalvando(true);
    try {
      const parseNum = (v: string) =>
        Number(v.replace(/\./g, "").replace(",", ".")) || 0;

      const payload = {
        car_usu_id: titularId,
        car_nome: nome.trim(),
        car_bandeira: bandeira,
        car_dia_fechamento: diaFechamento,
        car_dia_vencimento: diaVencimento,
        car_limite_total: parseNum(limiteTotal),
        car_teto_mensal: parseNum(tetoMensal),
        car_principal: principal,
        car_cor: cor,
      };

      if (editandoId) {
        const { error } = await supabase
          .from("tb_cartoes")
          .update(payload)
          .eq("car_id", editandoId);
        if (error) throw error;
      } else {
        const { error } = await supabase.from("tb_cartoes").insert({
          car_fam_id: ctx.familia.fam_id,
          ...payload,
        });
        if (error) throw error;
      }

      setEditandoId(null);
      setNome("");
      setLimiteTotal("");
      setTetoMensal("");
      setModalAberto(false);
      await onAtualizar();
    } finally {
      setSalvando(false);
    }
  }

  async function excluirCartao(carId: string) {
    if (!confirm("Deseja arquivar este cartão? Os lançamentos antigos serão mantidos."))
      return;
    await supabase
      .from("tb_cartoes")
      .update({ car_ativo: false })
      .eq("car_id", carId);
    await onAtualizar();
  }

  const faturaAtiva =
    resumo.faturasPorCartao.find((f) => f.cartao.car_id === cartaoSelecionadoId) ??
    resumo.faturasPorCartao[0];

  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-lg font-bold text-slate-900">Cartões de Crédito</h2>
          <p className="text-xs text-slate-500">
            Foco: zerar compras à vista no crédito e reduzir parcelas mês a mês
          </p>
        </div>
        <button
          onClick={abrirNovoCartao}
          className="px-3.5 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
        >
          <Plus className="w-4 h-4" />
          Novo Cartão
        </button>
      </div>

      {/* Termômetro Geral: Uso Diário vs Parcelado */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <div className="bg-white rounded-2xl p-4 border border-slate-100 shadow-sm">
          <p className="text-xs font-medium text-slate-500">Faturas (Parte de Vocês)</p>
          <p className="text-xl font-bold text-slate-900 mt-1">
            {formatarMoeda(resumo.totalFaturasCasal)}
          </p>
          {resumo.totalFaturasTerceiros > 0 && (
            <p className="text-[11px] text-amber-600 font-medium mt-1">
              + {formatarMoeda(resumo.totalFaturasTerceiros)} a reembolsar (total{" "}
              {formatarMoeda(resumo.totalFaturasBruto)})
            </p>
          )}
        </div>

        <div className="bg-white rounded-2xl p-4 border border-slate-100 shadow-sm">
          <p className="text-xs font-medium text-slate-500">Uso Diário (À vista no crédito)</p>
          <p
            className={`text-xl font-bold mt-1 ${
              resumo.totalCreditoAvistaCasal > 0 ? "text-rose-600" : "text-emerald-600"
            }`}
          >
            {formatarMoeda(resumo.totalCreditoAvistaCasal)}
          </p>
          <p className="text-[11px] text-slate-400 mt-1">
            {resumo.totalCreditoAvistaCasal === 0
              ? "Meta batida: zero uso diário!"
              : "Objetivo: migrar esses gastos para o Pix"}
          </p>
        </div>

        <div className="bg-white rounded-2xl p-4 border border-slate-100 shadow-sm">
          <p className="text-xs font-medium text-slate-500">Comprometido c/ Parcelas</p>
          <p className="text-xl font-bold text-indigo-600 mt-1">
            {formatarMoeda(resumo.totalCreditoParceladoCasal)}
          </p>
          <p className="text-[11px] text-slate-400 mt-1">
            Parcelas ativas nesta fatura
          </p>
        </div>
      </div>

      {/* Lista de Cartões */}
      {resumo.faturasPorCartao.length === 0 ? (
        <div className="bg-white rounded-2xl p-8 text-center border border-dashed border-slate-200">
          <CreditCard className="w-10 h-10 text-slate-300 mx-auto mb-3" />
          <p className="text-sm font-semibold text-slate-700">
            Nenhum cartão cadastrado ainda
          </p>
          <p className="text-xs text-slate-500 mt-1 mb-4">
            Cadastre seus cartões (ex.: Mercado Pago) e os da sua esposa para acompanhar
            as faturas e tetos de gasto.
          </p>
          <button
            onClick={abrirNovoCartao}
            className="px-4 py-2.5 rounded-xl bg-emerald-600 text-white text-xs font-semibold cursor-pointer"
          >
            Cadastrar primeiro cartão
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          {resumo.faturasPorCartao.map((f) => {
            const titular = f.cartao.car_usu_id
              ? membrosMap.get(f.cartao.car_usu_id)?.usu_nome
              : undefined;
            const selecionado = faturaAtiva?.cartao.car_id === f.cartao.car_id;
            const estourou = f.percentualTeto >= 100;
            const alerta = f.percentualTeto >= 80 && !estourou;

            return (
              <div
                key={f.cartao.car_id}
                onClick={() => setCartaoSelecionadoId(f.cartao.car_id)}
                className={`rounded-2xl p-4 border transition cursor-pointer ${
                  selecionado
                    ? "bg-white border-emerald-500 ring-2 ring-emerald-500/20 shadow-md"
                    : "bg-white border-slate-100 hover:border-slate-300 shadow-sm"
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-2.5">
                    <div
                      className="w-10 h-10 rounded-xl flex items-center justify-center text-white shrink-0"
                      style={{ backgroundColor: f.cartao.car_cor }}
                    >
                      <CreditCard className="w-5 h-5" />
                    </div>
                    <div>
                      <div className="flex items-center gap-1.5">
                        <h3 className="text-sm font-bold text-slate-900">
                          {f.cartao.car_nome}
                        </h3>
                        {f.cartao.car_principal && (
                          <Star className="w-3.5 h-3.5 text-amber-500 fill-amber-400" />
                        )}
                      </div>
                      <p className="text-[11px] text-slate-500">
                        {titular ? `${titular} • ` : ""}
                        Fecha dia {f.cartao.car_dia_fechamento} • Vence dia{" "}
                        {f.cartao.car_dia_vencimento}
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center gap-1">
                    <button
                      onClick={(e) => {
                        e.stopPropagation();
                        abrirEditarCartao(f.cartao);
                      }}
                      title="Editar cartão"
                      className="p-1.5 text-slate-400 hover:text-indigo-600 cursor-pointer"
                    >
                      <Pencil className="w-4 h-4" />
                    </button>
                    <button
                      onClick={(e) => {
                        e.stopPropagation();
                        excluirCartao(f.cartao.car_id);
                      }}
                      title="Arquivar cartão"
                      className="p-1.5 text-slate-300 hover:text-rose-500 cursor-pointer"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>

                <div className="mt-4 flex items-baseline justify-between">
                  <div>
                    <p className="text-[11px] text-slate-400">Fatura de vocês</p>
                    <p className="text-lg font-bold text-slate-900">
                      {formatarMoeda(f.parteCasal)}
                    </p>
                  </div>
                  {f.parteTerceiros > 0 && (
                    <div className="text-right">
                      <p className="text-[11px] text-amber-600">Reembolso</p>
                      <p className="text-sm font-semibold text-amber-700">
                        {formatarMoeda(f.parteTerceiros)}
                      </p>
                    </div>
                  )}
                </div>

                {Number(f.cartao.car_teto_mensal) > 0 && (
                  <div className="mt-3">
                    <div className="flex justify-between text-[11px] mb-1">
                      <span
                        className={`font-medium flex items-center gap-1 ${
                          estourou
                            ? "text-rose-600"
                            : alerta
                            ? "text-amber-600"
                            : "text-slate-500"
                        }`}
                      >
                        {(estourou || alerta) && (
                          <AlertTriangle className="w-3 h-3" />
                        )}
                        Teto mensal: {formatarMoeda(Number(f.cartao.car_teto_mensal))}
                      </span>
                      <span className="font-semibold text-slate-700">
                        {Math.round(f.percentualTeto)}%
                      </span>
                    </div>
                    <div className="h-2 rounded-full bg-slate-100 overflow-hidden">
                      <div
                        className={`h-full rounded-full transition-all ${
                          estourou
                            ? "bg-rose-500"
                            : alerta
                            ? "bg-amber-500"
                            : "bg-emerald-500"
                        }`}
                        style={{ width: `${Math.min(100, f.percentualTeto)}%` }}
                      />
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      {/* Projeção de Desmame do Cartão (6 meses) */}
      <div className="bg-white rounded-2xl p-5 border border-slate-100 shadow-sm">
        <div className="flex items-center gap-2 mb-4">
          <TrendingDown className="w-4 h-4 text-emerald-600" />
          <h3 className="text-sm font-bold text-slate-900">
            Raio-X de Parcelas Futuras (Próximos 6 meses)
          </h3>
        </div>
        <div className="grid grid-cols-6 gap-2 items-end h-32">
          {resumo.projecaoParcelas.map((p) => {
            const altura = Math.max(8, (p.totalCasal / maxProjecao) * 100);
            const [ano, mes] = p.competencia.split("-");
            return (
              <div key={p.competencia} className="flex flex-col items-center gap-1.5 h-full justify-end">
                <span className="text-[10px] font-semibold text-slate-600 truncate max-w-full">
                  {p.totalCasal > 0
                    ? `R$${Math.round(p.totalCasal)}`
                    : "R$0"}
                </span>
                <div className="w-full max-w-[36px] bg-slate-100 rounded-t-lg flex items-end h-20 overflow-hidden">
                  <div
                    className={`w-full rounded-t-lg transition-all ${
                      p.competencia === resumo.competencia
                        ? "bg-emerald-500"
                        : "bg-indigo-400"
                    }`}
                    style={{ height: `${p.totalCasal > 0 ? altura : 4}%` }}
                  />
                </div>
                <span className="text-[10px] text-slate-400 font-medium">
                  {mes}/{ano.slice(2)}
                </span>
              </div>
            );
          })}
        </div>
      </div>

      {/* Itens da Fatura do Cartão Selecionado */}
      {faturaAtiva && (
        <div className="bg-white rounded-2xl p-5 border border-slate-100 shadow-sm">
          <h3 className="text-sm font-bold text-slate-900 mb-3">
            Lançamentos em {faturaAtiva.cartao.car_nome} ({formatarCompetencia(resumo.competencia)})
          </h3>
          {faturaAtiva.lancamentos.length === 0 ? (
            <p className="text-xs text-slate-400 py-4 text-center">
              Nenhuma compra neste cartão neste mês.
            </p>
          ) : (
            <div className="divide-y divide-slate-100">
              {faturaAtiva.lancamentos
                .slice()
                .sort((a, b) => b.lan_data.localeCompare(a.lan_data))
                .map((l) => {
                  const cat = l.lan_cat_id ? categoriasMap.get(l.lan_cat_id) : undefined;
                  const quem = l.lan_usu_id ? membrosMap.get(l.lan_usu_id) : undefined;
                  const div = divisaoPorLan.get(l.lan_id);
                  return (
                    <div key={l.lan_id} className="py-3 flex items-center justify-between gap-2">
                      <div className="min-w-0 flex-1">
                        <p className="text-sm font-medium text-slate-900 truncate">
                          {l.lan_descricao}
                          {l.lan_parcela_total > 1 && (
                            <span className="ml-1.5 px-1.5 py-0.5 text-[10px] font-semibold bg-indigo-50 text-indigo-700 rounded-md">
                              {l.lan_parcela_atual}/{l.lan_parcela_total}
                            </span>
                          )}
                        </p>
                        <div className="flex items-center gap-1.5 flex-wrap mt-0.5">
                          <span className="text-[11px] text-slate-400">
                            {formatarDataCurta(l.lan_data)} • {cat?.cat_nome ?? "Geral"}
                            {quem ? ` • ${quem.usu_nome}` : ""}
                          </span>
                          {div && (
                            <span className="px-1.5 py-0.5 rounded-md bg-amber-100 text-amber-800 text-[10px] font-bold">
                              Reembolso ({div.div_pessoa}): {formatarMoeda(Number(div.div_valor))}
                            </span>
                          )}
                        </div>
                      </div>

                      <div className="flex items-center gap-2 shrink-0">
                        <p className="text-sm font-bold text-slate-900">
                          {formatarMoeda(Number(l.lan_valor))}
                        </p>
                        <button
                          onClick={() => abrirModalEditarItem(l)}
                          title="Editar lançamento"
                          className="p-1.5 rounded-lg text-slate-400 hover:text-indigo-600 hover:bg-indigo-50 cursor-pointer transition"
                        >
                          <Pencil className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                  );
                })}
            </div>
          )}
        </div>
      )}

      {/* Modal Novo Cartão */}
      {modalAberto && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4">
          <div className="bg-white w-full sm:max-w-md rounded-t-3xl sm:rounded-3xl p-6 max-h-[90vh] overflow-y-auto shadow-2xl">
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-base font-bold text-slate-900">
                {editandoId ? "Editar Cartão de Crédito" : "Novo Cartão de Crédito"}
              </h3>
              <button
                onClick={() => setModalAberto(false)}
                className="p-1.5 rounded-full hover:bg-slate-100 cursor-pointer"
              >
                <X className="w-5 h-5 text-slate-500" />
              </button>
            </div>

            <form onSubmit={salvarCartao} className="space-y-3.5">
              <div>
                <label className="block text-xs font-semibold text-slate-500 mb-1">
                  Nome do Cartão
                </label>
                <input
                  type="text"
                  required
                  value={nome}
                  onChange={(e) => setNome(e.target.value)}
                  placeholder="Ex: Mercado Pago Kelvin"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-500 mb-1">
                    Titular
                  </label>
                  <select
                    value={titularId}
                    onChange={(e) => setTitularId(e.target.value)}
                    className="w-full px-3 py-2.5 rounded-xl border border-slate-200 text-sm bg-white"
                  >
                    {ctx.membros.map((m) => (
                      <option key={m.usu_id} value={m.usu_id}>
                        {m.usu_nome}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-500 mb-1">
                    Bandeira
                  </label>
                  <select
                    value={bandeira}
                    onChange={(e) => setBandeira(e.target.value)}
                    className="w-full px-3 py-2.5 rounded-xl border border-slate-200 text-sm bg-white"
                  >
                    <option value="Mastercard">Mastercard</option>
                    <option value="Visa">Visa</option>
                    <option value="Elo">Elo</option>
                    <option value="Outra">Outra</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-500 mb-1">
                    Dia Fechamento
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={31}
                    value={diaFechamento}
                    onChange={(e) => setDiaFechamento(Number(e.target.value))}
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

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-500 mb-1">
                    Limite Total (R$)
                  </label>
                  <input
                    type="text"
                    inputMode="decimal"
                    value={limiteTotal}
                    onChange={(e) => setLimiteTotal(e.target.value)}
                    placeholder="2000,00"
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-500 mb-1">
                    Teto Mensal Desejado (R$)
                  </label>
                  <input
                    type="text"
                    inputMode="decimal"
                    value={tetoMensal}
                    onChange={(e) => setTetoMensal(e.target.value)}
                    placeholder="800,00"
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-500 mb-1.5">
                  Cor do Cartão
                </label>
                <div className="flex gap-2">
                  {CORES_CARTAO.map((c) => (
                    <button
                      type="button"
                      key={c}
                      onClick={() => setCor(c)}
                      className={`w-8 h-8 rounded-full cursor-pointer transition ${
                        cor === c ? "ring-2 ring-offset-2 ring-slate-900 scale-110" : ""
                      }`}
                      style={{ backgroundColor: c }}
                    />
                  ))}
                </div>
              </div>

              <label className="flex items-center gap-2 text-xs font-medium text-slate-700 pt-1">
                <input
                  type="checkbox"
                  checked={principal}
                  onChange={(e) => setPrincipal(e.target.checked)}
                  className="rounded accent-emerald-600"
                />
                Marcar como cartão principal
              </label>

              <button
                type="submit"
                disabled={salvando}
                className="w-full py-3 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-semibold text-sm cursor-pointer disabled:opacity-50"
              >
                {salvando
                  ? "Salvando..."
                  : editandoId
                  ? "Salvar Alterações"
                  : "Salvar Cartão"}
              </button>
            </form>
          </div>
        </div>
      )}

      {/* Modal Editar Lançamento da Fatura */}
      {itemEditando && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4">
          <div className="bg-white w-full sm:max-w-md rounded-t-3xl sm:rounded-3xl p-6 max-h-[92vh] overflow-y-auto shadow-2xl">
            <div className="flex items-center justify-between mb-4">
              <div>
                <h3 className="text-base font-bold text-slate-900">
                  Editar Lançamento
                </h3>
                {itemEditando.lan_parcela_total > 1 && (
                  <p className="text-[11px] text-indigo-600 font-semibold">
                    Parcela {itemEditando.lan_parcela_atual}/{itemEditando.lan_parcela_total}
                  </p>
                )}
              </div>
              <button
                onClick={() => setItemEditando(null)}
                className="p-1.5 rounded-full hover:bg-slate-100 cursor-pointer"
              >
                <X className="w-5 h-5 text-slate-500" />
              </button>
            </div>

            <form onSubmit={salvarEdicaoItem} className="space-y-3.5">
              <div>
                <label className="block text-xs font-semibold text-slate-500 mb-1">
                  Descrição
                </label>
                <input
                  type="text"
                  required
                  value={editDesc}
                  onChange={(e) => setEditDesc(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-500 mb-1">
                    Valor (R$)
                  </label>
                  <input
                    type="text"
                    required
                    inputMode="decimal"
                    value={editValor}
                    onChange={(e) => setEditValor(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm font-bold"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-500 mb-1">
                    Data
                  </label>
                  <input
                    type="date"
                    required
                    value={editData}
                    onChange={(e) => setEditData(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-500 mb-1">
                  Categoria
                </label>
                <select
                  value={editCatId}
                  onChange={(e) => setEditCatId(e.target.value)}
                  className="w-full px-3 py-2.5 rounded-xl border border-slate-200 bg-white text-sm"
                >
                  {categoriasSaida.map((c) => (
                    <option key={c.cat_id} value={c.cat_id}>
                      {c.cat_nome}
                    </option>
                  ))}
                </select>
              </div>

              {/* Bloco Dividir / Reembolso */}
              <div className="p-3.5 rounded-2xl bg-amber-50/70 border border-amber-200/80 space-y-3">
                <label className="flex items-center justify-between cursor-pointer">
                  <span className="text-xs font-bold text-amber-900 flex items-center gap-1.5">
                    <Users className="w-4 h-4 text-amber-600" />
                    Dividir / Reembolso de terceiro?
                  </span>
                  <input
                    type="checkbox"
                    checked={temDiv}
                    onChange={(e) => setTemDiv(e.target.checked)}
                    className="w-4 h-4 accent-amber-600"
                  />
                </label>

                {temDiv && (
                  <div className="space-y-2.5 pt-1">
                    <div className="grid grid-cols-4 gap-1.5">
                      {(
                        [
                          { id: "metade", label: "÷ 2" },
                          { id: "terco", label: "÷ 3" },
                          { id: "total", label: "100%" },
                          { id: "custom", label: "Outro" },
                        ] as const
                      ).map((op) => (
                        <button
                          type="button"
                          key={op.id}
                          onClick={() => setModoDiv(op.id)}
                          className={`py-1.5 rounded-lg text-xs font-semibold cursor-pointer ${
                            modoDiv === op.id
                              ? "bg-amber-600 text-white"
                              : "bg-white text-amber-900 border border-amber-200"
                          }`}
                        >
                          {op.label}
                        </button>
                      ))}
                    </div>

                    <div className="grid grid-cols-2 gap-2">
                      <input
                        type="text"
                        required
                        value={pessoaDiv}
                        onChange={(e) => setPessoaDiv(e.target.value)}
                        placeholder="Pessoa (ex: Cunhada)"
                        className="px-3 py-2 rounded-xl border border-amber-200 bg-white text-xs"
                      />
                      {modoDiv === "custom" ? (
                        <input
                          type="text"
                          required
                          inputMode="decimal"
                          value={valorCustomDiv}
                          onChange={(e) => setValorCustomDiv(e.target.value)}
                          placeholder="Reembolso (R$)"
                          className="px-3 py-2 rounded-xl border border-amber-200 bg-white text-xs font-bold"
                        />
                      ) : (
                        <div className="px-3 py-2 rounded-xl bg-amber-100/70 text-xs font-bold text-amber-900 flex items-center justify-center">
                          Reembolso: {formatarMoeda(calcularValorDivisao())}
                        </div>
                      )}
                    </div>
                  </div>
                )}
              </div>

              {itemEditando.lan_parcela_grupo_id && (
                <label className="flex items-center gap-2 p-3 rounded-xl bg-indigo-50/70 border border-indigo-100 text-xs text-indigo-900 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={aplicarFuturas}
                    onChange={(e) => setAplicarFuturas(e.target.checked)}
                    className="accent-indigo-600"
                  />
                  <span>
                    Aplicar alterações também às <strong>parcelas futuras</strong>
                  </span>
                </label>
              )}

              <div className="flex gap-2 pt-1">
                <button
                  type="button"
                  disabled={salvando}
                  onClick={excluirItemFatura}
                  className="px-4 py-3 rounded-xl bg-rose-50 hover:bg-rose-100 text-rose-700 font-semibold text-xs cursor-pointer"
                >
                  Excluir
                </button>
                <button
                  type="submit"
                  disabled={salvando}
                  className="flex-1 py-3 rounded-xl bg-slate-900 hover:bg-slate-800 text-white font-semibold text-sm cursor-pointer disabled:opacity-50"
                >
                  {salvando ? "Salvando..." : "Salvar Alterações"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
