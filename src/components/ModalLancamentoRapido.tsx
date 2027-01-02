"use client";

import { useEffect, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { ContextoFinanceiro } from "@/types/financeiro";
import {
  adicionarMesesCompetencia,
  calcularCompetenciaCartao,
  formatarMoeda,
  hojeIso,
} from "@/lib/format";
import {
  X,
  CreditCard,
  Smartphone,
  Users,
  Loader2,
  Banknote,
  BookOpen,
  Landmark,
} from "lucide-react";

interface Props {
  aberto: boolean;
  onFechar: () => void;
  ctx: ContextoFinanceiro;
  competenciaPadrao: string;
  tipoInicial?: "saida" | "entrada";
  onSalvo: () => Promise<void>;
}

export function ModalLancamentoRapido({
  aberto,
  onFechar,
  ctx,
  competenciaPadrao,
  tipoInicial = "saida",
  onSalvo,
}: Props) {
  const supabase = createClient();

  const contasBancarias = ctx.contas.filter(
    (c) => c.con_tipo === "corrente" && c.con_ativa
  );
  const carteira = ctx.contas.find(
    (c) => c.con_tipo === "dinheiro" && c.con_ativa
  );
  const cartoesAtivos = ctx.cartoes.filter((c) => c.car_ativo);
  const cartaoPadrao =
    cartoesAtivos.find((c) => c.car_principal) ?? cartoesAtivos[0];
  const cadernetasAtivas = ctx.cadernetas.filter((c) => c.cad_ativa);

  const [tipo, setTipo] = useState<"saida" | "entrada">(tipoInicial);
  const [valorStr, setValorStr] = useState("");
  const [descricao, setDescricao] = useState("");
  const [competenciaEntrada, setCompetenciaEntrada] = useState(competenciaPadrao);
  const [forma, setForma] = useState<
    "pix" | "debito" | "credito" | "dinheiro" | "fiado"
  >("pix");
  const [contaId, setContaId] = useState<string>(
    contasBancarias[0]?.con_id ?? ""
  );
  const [cartaoId, setCartaoId] = useState<string>(cartaoPadrao?.car_id ?? "");
  const [cadernetaId, setCadernetaId] = useState<string>(
    cadernetasAtivas[0]?.cad_id ?? ""
  );
  const [categoriaId, setCategoriaId] = useState<string>("");
  const [data, setData] = useState(hojeIso());
  const [parcelas, setParcelas] = useState(1);
  const [statusLancamento, setStatusLancamento] = useState<"pago" | "pendente">("pago");
  const [competenciaCartao, setCompetenciaCartao] = useState(() =>
    calcularCompetenciaCartao(hojeIso(), cartaoPadrao?.car_dia_fechamento ?? 20)
  );

  // Divisão / Reembolso
  const [temDivisao, setTemDivisao] = useState(false);
  const [pessoaDivisao, setPessoaDivisao] = useState("Cunhada");
  const [modoDivisao, setModoDivisao] = useState<
    "metade" | "terco" | "total" | "custom"
  >("metade");
  const [valorCustomDivisao, setValorCustomDivisao] = useState("");

  const [salvando, setSalvando] = useState(false);
  const [erro, setErro] = useState<string | null>(null);

  useEffect(() => {
    if (aberto) {
      setTipo(tipoInicial);
      setCompetenciaEntrada(competenciaPadrao);
      setStatusLancamento("pago");
      const carAtual =
        ctx.cartoes.find((c) => c.car_id === (cartaoId || cartaoPadrao?.car_id)) ??
        cartaoPadrao;
      setCompetenciaCartao(
        calcularCompetenciaCartao(data, carAtual?.car_dia_fechamento ?? 20)
      );
    }
  }, [aberto, tipoInicial, competenciaPadrao]);

  if (!aberto) return null;

  const parseNum = (v: string) =>
    Number(v.replace(/\./g, "").replace(",", ".")) || 0;

  const valorTotal = parseNum(valorStr);
  const valorParcela = parcelas > 1 ? valorTotal / parcelas : valorTotal;

  const valorTerceiroTotal = !temDivisao
    ? 0
    : modoDivisao === "metade"
    ? valorTotal / 2
    : modoDivisao === "terco"
    ? valorTotal / 3
    : modoDivisao === "total"
    ? valorTotal
    : Math.min(valorTotal, parseNum(valorCustomDivisao));

  const valorTerceiroPorParcela =
    parcelas > 1 ? valorTerceiroTotal / parcelas : valorTerceiroTotal;

  const categoriasFiltradas = ctx.categorias.filter(
    (c) => c.cat_ativa && c.cat_tipo === tipo
  );

  async function handleSalvar(e: React.FormEvent) {
    e.preventDefault();
    setErro(null);

    if (valorTotal <= 0) {
      setErro("Informe um valor maior que zero.");
      return;
    }

    const cartaoEscolhido = cartaoId || cartaoPadrao?.car_id || "";
    const cadernetaEscolhida = cadernetaId || cadernetasAtivas[0]?.cad_id || "";
    const contaBancariaEscolhida = contaId || contasBancarias[0]?.con_id || "";

    if (tipo === "saida" && forma === "credito" && !cartaoEscolhido) {
      setErro("Cadastre ou selecione um cartão de crédito na aba Cartões.");
      return;
    }
    if (tipo === "saida" && forma === "fiado" && !cadernetaEscolhida) {
      setErro(
        "Cadastre primeiro sua caderneta (ex.: Mercadinho) na aba Caderneta."
      );
      return;
    }
    if (
      tipo === "saida" &&
      (forma === "pix" || forma === "debito") &&
      !contaBancariaEscolhida
    ) {
      setErro("Cadastre ou selecione uma conta bancária na aba Contas.");
      return;
    }

    setSalvando(true);
    try {
      const catEscolhida =
        categoriaId || categoriasFiltradas[0]?.cat_id || null;

      if (tipo === "saida" && forma === "credito") {
        const cartao = ctx.cartoes.find((c) => c.car_id === cartaoEscolhido);
        const compInicial =
          competenciaCartao ||
          calcularCompetenciaCartao(data, cartao?.car_dia_fechamento ?? 20);
        const grupoId = parcelas > 1 ? crypto.randomUUID() : null;

        const linhas = Array.from({ length: parcelas }, (_, i) => ({
          lan_fam_id: ctx.familia.fam_id,
          lan_usu_id: ctx.usuario.usu_id,
          lan_cat_id: catEscolhida,
          lan_car_id: cartaoEscolhido,
          lan_tipo: "saida" as const,
          lan_forma_pagamento: "credito" as const,
          lan_descricao: descricao.trim() || "Compra no cartão",
          lan_valor: Number(valorParcela.toFixed(2)),
          lan_data: data,
          lan_competencia: adicionarMesesCompetencia(compInicial, i),
          lan_parcela_grupo_id: grupoId,
          lan_parcela_atual: i + 1,
          lan_parcela_total: parcelas,
          lan_status: statusLancamento,
          lan_origem: "manual" as const,
        }));

        const { data: inseridos, error } = await supabase
          .from("tb_lancamentos")
          .insert(linhas)
          .select("lan_id");

        if (error) throw error;

        if (temDivisao && valorTerceiroPorParcela > 0 && inseridos?.length) {
          const divs = inseridos.map((row) => ({
            div_fam_id: ctx.familia.fam_id,
            div_lan_id: row.lan_id,
            div_pessoa: pessoaDivisao.trim() || "Cunhada",
            div_valor: Number(valorTerceiroPorParcela.toFixed(2)),
            div_pago: false,
          }));
          const { error: divErr } = await supabase
            .from("tb_divisoes")
            .insert(divs);
          if (divErr) throw divErr;
        }
      } else {
        // Determinar conta de origem/destino conforme regra de negócio
        let conIdFinal: string | null = null;
        let cadIdFinal: string | null = null;

        if (tipo === "entrada") {
          conIdFinal = contaBancariaEscolhida || carteira?.con_id || null;
        } else if (forma === "dinheiro") {
          conIdFinal = carteira?.con_id ?? null;
        } else if (forma === "fiado") {
          cadIdFinal = cadernetaEscolhida;
        } else {
          // pix ou debito -> conta bancária
          conIdFinal = contaBancariaEscolhida;
        }

        const { data: inserido, error } = await supabase
          .from("tb_lancamentos")
          .insert({
            lan_fam_id: ctx.familia.fam_id,
            lan_usu_id: ctx.usuario.usu_id,
            lan_cat_id: catEscolhida,
            lan_con_id: conIdFinal,
            lan_cad_id: cadIdFinal,
            lan_tipo: tipo,
            lan_forma_pagamento: tipo === "entrada" ? "pix" : forma,
            lan_descricao:
              descricao.trim() ||
              (tipo === "entrada"
                ? "Salário / Entrada"
                : forma === "fiado"
                ? "Compra na caderneta"
                : "Gasto"),
            lan_valor: Number(valorTotal.toFixed(2)),
            lan_data: data,
            lan_competencia: tipo === "entrada" ? competenciaEntrada : competenciaPadrao,
            lan_status: statusLancamento,
            lan_origem: "manual",
          })
          .select("lan_id")
          .single();

        if (error) throw error;

        if (
          tipo === "saida" &&
          temDivisao &&
          valorTerceiroTotal > 0 &&
          inserido?.lan_id
        ) {
          const { error: divErr } = await supabase.from("tb_divisoes").insert({
            div_fam_id: ctx.familia.fam_id,
            div_lan_id: inserido.lan_id,
            div_pessoa: pessoaDivisao.trim() || "Cunhada",
            div_valor: Number(valorTerceiroTotal.toFixed(2)),
            div_pago: false,
          });
          if (divErr) throw divErr;
        }
      }

      setValorStr("");
      setDescricao("");
      setParcelas(1);
      setTemDivisao(false);
      setValorCustomDivisao("");
      await onSalvo();
      onFechar();
    } catch (err: unknown) {
      setErro(err instanceof Error ? err.message : "Erro ao salvar lançamento.");
    } finally {
      setSalvando(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4">
      <div className="bg-white w-full sm:max-w-lg rounded-t-3xl sm:rounded-3xl p-5 sm:p-6 max-h-[92vh] overflow-y-auto shadow-2xl">
        <div className="flex items-center justify-between mb-4">
          <div className="grid grid-cols-2 gap-1 p-1 bg-slate-100 rounded-xl">
            <button
              type="button"
              onClick={() => {
                setTipo("saida");
                setCategoriaId("");
              }}
              className={`px-4 py-1.5 text-xs font-bold rounded-lg transition cursor-pointer ${
                tipo === "saida"
                  ? "bg-rose-600 text-white shadow-sm"
                  : "text-slate-500"
              }`}
            >
              Saída / Gasto
            </button>
            <button
              type="button"
              onClick={() => {
                setTipo("entrada");
                setCategoriaId("");
              }}
              className={`px-4 py-1.5 text-xs font-bold rounded-lg transition cursor-pointer ${
                tipo === "entrada"
                  ? "bg-emerald-600 text-white shadow-sm"
                  : "text-slate-500"
              }`}
            >
              Entrada / Salário
            </button>
          </div>

          <button
            onClick={onFechar}
            className="p-2 rounded-full hover:bg-slate-100 cursor-pointer"
          >
            <X className="w-5 h-5 text-slate-500" />
          </button>
        </div>

        <form onSubmit={handleSalvar} className="space-y-4">
          {/* Valor */}
          <div className="bg-slate-50 rounded-2xl p-4 border border-slate-200 text-center">
            <label className="block text-[11px] font-semibold uppercase tracking-wide text-slate-400 mb-1">
              Valor Total (R$)
            </label>
            <input
              type="text"
              inputMode="decimal"
              autoFocus
              required
              value={valorStr}
              onChange={(e) => setValorStr(e.target.value)}
              placeholder="0,00"
              className="w-full bg-transparent text-3xl font-extrabold text-center text-slate-900 focus:outline-none"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-500 mb-1">
                Descrição
              </label>
              <input
                type="text"
                required
                value={descricao}
                onChange={(e) => setDescricao(e.target.value)}
                placeholder={
                  tipo === "entrada"
                    ? "Ex: Salário + Horas Extras"
                    : forma === "fiado"
                    ? "Ex: Pão, leite e carne"
                    : "Ex: Mercado, Farmácia"
                }
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-500 mb-1">
                Data
              </label>
              <input
                type="date"
                required
                value={data}
                onChange={(e) => {
                  const novaData = e.target.value;
                  setData(novaData);
                  if (novaData.length === 10) {
                    // Se for entrada recebida a partir do dia 25 (ex: 30/12), sugere o mês seguinte
                    if (tipo === "entrada") {
                      const dia = Number(novaData.slice(8, 10));
                      const ym = novaData.slice(0, 7);
                      setCompetenciaEntrada(
                        dia >= 25 ? adicionarMesesCompetencia(ym, 1) : ym
                      );
                    }
                    // Recalcula automaticamente a fatura do cartão pelo dia de fechamento
                    const carAtual =
                      ctx.cartoes.find(
                        (c) => c.car_id === (cartaoId || cartaoPadrao?.car_id)
                      ) ?? cartaoPadrao;
                    setCompetenciaCartao(
                      calcularCompetenciaCartao(
                        novaData,
                        carAtual?.car_dia_fechamento ?? 20
                      )
                    );
                  }
                }}
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm"
              />
            </div>
          </div>

          {/* Entrada -> Conta destino + Competência (mês de referência) */}
          {tipo === "entrada" && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 p-3.5 rounded-2xl bg-emerald-50/70 border border-emerald-100">
              <div>
                <label className="block text-xs font-semibold text-emerald-900 mb-1">
                  Entrou em qual conta?
                </label>
                <select
                  value={contaId || contasBancarias[0]?.con_id || ""}
                  onChange={(e) => setContaId(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-emerald-200 bg-white text-sm"
                >
                  {contasBancarias.map((c) => (
                    <option key={c.con_id} value={c.con_id}>
                      {c.con_nome}
                    </option>
                  ))}
                  {carteira && (
                    <option value={carteira.con_id}>
                      {carteira.con_nome}
                    </option>
                  )}
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-emerald-900 mb-1">
                  Vale para qual mês?
                </label>
                <input
                  type="month"
                  required
                  value={competenciaEntrada}
                  onChange={(e) => setCompetenciaEntrada(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-emerald-200 bg-white text-sm"
                />
              </div>
              <p className="sm:col-span-2 text-[11px] text-emerald-800">
                Ex.: salário recebido em 30/12 vale para pagar as contas de Janeiro.
              </p>
            </div>
          )}

          {/* Forma de pagamento (se saída) */}
          {tipo === "saida" && (
            <div>
              <label className="block text-xs font-semibold text-slate-500 mb-1.5">
                Como pagou?
              </label>
              <div className="grid grid-cols-5 gap-1.5">
                {(
                  [
                    { id: "pix", label: "Pix", icon: Smartphone },
                    { id: "debito", label: "Débito", icon: Landmark },
                    { id: "credito", label: "Cartão", icon: CreditCard },
                    { id: "dinheiro", label: "Dinheiro", icon: Banknote },
                    { id: "fiado", label: "Fiado", icon: BookOpen },
                  ] as const
                ).map((item) => {
                  const Icon = item.icon;
                  return (
                    <button
                      type="button"
                      key={item.id}
                      onClick={() => setForma(item.id)}
                      className={`py-2 px-1 rounded-xl text-[11px] font-semibold border transition flex flex-col items-center justify-center gap-1 cursor-pointer ${
                        forma === item.id
                          ? item.id === "credito"
                            ? "bg-indigo-600 text-white border-indigo-600"
                            : item.id === "fiado"
                            ? "bg-amber-600 text-white border-amber-600"
                            : "bg-emerald-600 text-white border-emerald-600"
                          : "bg-white text-slate-600 border-slate-200 hover:bg-slate-50"
                      }`}
                    >
                      <Icon className="w-3.5 h-3.5" />
                      {item.label}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* Pix ou Débito -> Selecionar Conta Bancária */}
          {tipo === "saida" && (forma === "pix" || forma === "debito") && (
            <div className="p-3 rounded-2xl bg-sky-50/70 border border-sky-100">
              <label className="block text-xs font-semibold text-sky-900 mb-1">
                Sai de qual conta bancária?
              </label>
              <select
                value={contaId || contasBancarias[0]?.con_id || ""}
                onChange={(e) => setContaId(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-sky-200 bg-white text-sm"
              >
                {contasBancarias.map((c) => (
                  <option key={c.con_id} value={c.con_id}>
                    {c.con_nome}
                  </option>
                ))}
              </select>
            </div>
          )}

          {/* Dinheiro -> Sai da Carteira */}
          {tipo === "saida" && forma === "dinheiro" && (
            <div className="p-3 rounded-2xl bg-emerald-50 border border-emerald-100 flex items-center gap-2 text-xs text-emerald-800 font-medium">
              <Banknote className="w-4 h-4 text-emerald-600 shrink-0" />
              <span>
                Sai automaticamente da <strong>{carteira?.con_nome ?? "Carteira (Dinheiro)"}</strong>.
              </span>
            </div>
          )}

          {/* Fiado -> Selecionar Caderneta (ex: Mercadinho) */}
          {tipo === "saida" && forma === "fiado" && (
            <div className="p-3.5 rounded-2xl bg-amber-50 border border-amber-200 space-y-2">
              <label className="block text-xs font-semibold text-amber-900">
                Marcar em qual caderneta?
              </label>
              <select
                value={cadernetaId || cadernetasAtivas[0]?.cad_id || ""}
                onChange={(e) => setCadernetaId(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-amber-200 bg-white text-sm"
              >
                {cadernetasAtivas.length === 0 ? (
                  <option value="">Cadastre na aba Caderneta (ex: Mercadinho)</option>
                ) : (
                  cadernetasAtivas.map((c) => (
                    <option key={c.cad_id} value={c.cad_id}>
                      {c.cad_nome}
                    </option>
                  ))
                )}
              </select>
              <p className="text-[11px] text-amber-800">
                O valor fica somado na caderneta até você pagar (tudo ou parte) no fim do mês.
              </p>
            </div>
          )}

          {/* Status: Pago ou A pagar */}
          {forma !== "fiado" && (
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setStatusLancamento("pago")}
                className={`py-2 rounded-xl text-xs font-semibold border transition cursor-pointer ${
                  statusLancamento === "pago"
                    ? "bg-emerald-600 text-white border-emerald-600"
                    : "bg-white text-slate-600 border-slate-200"
                }`}
              >
                {tipo === "entrada" ? "Recebido" : "Pago"}
              </button>
              <button
                type="button"
                onClick={() => setStatusLancamento("pendente")}
                className={`py-2 rounded-xl text-xs font-semibold border transition cursor-pointer ${
                  statusLancamento === "pendente"
                    ? "bg-amber-500 text-white border-amber-500"
                    : "bg-white text-slate-600 border-slate-200"
                }`}
              >
                {tipo === "entrada" ? "A receber" : "A pagar"}
              </button>
            </div>
          )}

          {/* Cartão + Parcelas + Fatura */}
          {tipo === "saida" && forma === "credito" && (
            <div className="p-3.5 rounded-2xl bg-indigo-50/70 border border-indigo-100 space-y-3">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-indigo-900 mb-1">
                    Qual cartão?
                  </label>
                  <select
                    value={cartaoId || cartaoPadrao?.car_id || ""}
                    onChange={(e) => {
                      const novoId = e.target.value;
                      setCartaoId(novoId);
                      const car = ctx.cartoes.find((c) => c.car_id === novoId);
                      if (car && data.length === 10) {
                        setCompetenciaCartao(
                          calcularCompetenciaCartao(data, car.car_dia_fechamento)
                        );
                      }
                    }}
                    className="w-full px-3 py-2.5 rounded-xl border border-indigo-200 bg-white text-sm"
                  >
                    {cartoesAtivos.length === 0 ? (
                      <option value="">Cadastre um cartão primeiro</option>
                    ) : (
                      cartoesAtivos.map((c) => (
                        <option key={c.car_id} value={c.car_id}>
                          {c.car_nome} (fecha dia {c.car_dia_fechamento})
                        </option>
                      ))
                    )}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-indigo-900 mb-1">
                    Parcelas
                  </label>
                  <select
                    value={parcelas}
                    onChange={(e) => setParcelas(Number(e.target.value))}
                    className="w-full px-3 py-2.5 rounded-xl border border-indigo-200 bg-white text-sm"
                  >
                    {[1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12].map((n) => (
                      <option key={n} value={n}>
                        {n === 1 ? "À vista (1x)" : `${n}x de ${formatarMoeda(valorTotal / n)}`}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-indigo-900 mb-1">
                  Fatura de referência (calculada pelo fechamento)
                </label>
                <input
                  type="month"
                  required
                  value={competenciaCartao}
                  onChange={(e) => setCompetenciaCartao(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-indigo-200 bg-white text-sm font-semibold text-indigo-950"
                />
                {parcelas > 1 && (
                  <p className="text-[11px] text-indigo-700 mt-1">
                    A 1ª parcela entra nesta fatura e as demais nos meses seguintes.
                  </p>
                )}
              </div>
            </div>
          )}

          {/* Categoria */}
          <div>
            <label className="block text-xs font-semibold text-slate-500 mb-1.5">
              Categoria
            </label>
            <div className="flex flex-wrap gap-1.5">
              {categoriasFiltradas.map((c) => {
                const ativa =
                  categoriaId === c.cat_id ||
                  (!categoriaId && categoriasFiltradas[0]?.cat_id === c.cat_id);
                return (
                  <button
                    type="button"
                    key={c.cat_id}
                    onClick={() => setCategoriaId(c.cat_id)}
                    className={`px-3 py-1.5 rounded-full text-xs font-medium border transition cursor-pointer ${
                      ativa
                        ? "bg-slate-900 text-white border-slate-900"
                        : "bg-white text-slate-600 border-slate-200 hover:bg-slate-50"
                    }`}
                  >
                    {c.cat_nome}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Dividir / Reembolso */}
          {tipo === "saida" && forma !== "fiado" && (
            <div className="p-3.5 rounded-2xl bg-amber-50/70 border border-amber-200/80 space-y-3">
              <label className="flex items-center justify-between cursor-pointer">
                <span className="text-xs font-bold text-amber-900 flex items-center gap-1.5">
                  <Users className="w-4 h-4 text-amber-600" />
                  Dividir / Reembolso de terceiro?
                </span>
                <input
                  type="checkbox"
                  checked={temDivisao}
                  onChange={(e) => setTemDivisao(e.target.checked)}
                  className="w-4 h-4 accent-amber-600"
                />
              </label>

              {temDivisao && (
                <div className="space-y-2.5 pt-1">
                  <div className="grid grid-cols-4 gap-1.5">
                    <button
                      type="button"
                      onClick={() => setModoDivisao("metade")}
                      className={`py-1.5 rounded-lg text-xs font-semibold cursor-pointer ${
                        modoDivisao === "metade"
                          ? "bg-amber-600 text-white"
                          : "bg-white text-amber-900 border border-amber-200"
                      }`}
                    >
                      ÷ 2
                    </button>
                    <button
                      type="button"
                      onClick={() => setModoDivisao("terco")}
                      className={`py-1.5 rounded-lg text-xs font-semibold cursor-pointer ${
                        modoDivisao === "terco"
                          ? "bg-amber-600 text-white"
                          : "bg-white text-amber-900 border border-amber-200"
                      }`}
                    >
                      ÷ 3
                    </button>
                    <button
                      type="button"
                      onClick={() => setModoDivisao("total")}
                      className={`py-1.5 rounded-lg text-xs font-semibold cursor-pointer ${
                        modoDivisao === "total"
                          ? "bg-amber-600 text-white"
                          : "bg-white text-amber-900 border border-amber-200"
                      }`}
                    >
                      100%
                    </button>
                    <button
                      type="button"
                      onClick={() => setModoDivisao("custom")}
                      className={`py-1.5 rounded-lg text-xs font-semibold cursor-pointer ${
                        modoDivisao === "custom"
                          ? "bg-amber-600 text-white"
                          : "bg-white text-amber-900 border border-amber-200"
                      }`}
                    >
                      Outro
                    </button>
                  </div>

                  <div className="grid grid-cols-2 gap-2">
                    <input
                      type="text"
                      value={pessoaDivisao}
                      onChange={(e) => setPessoaDivisao(e.target.value)}
                      placeholder="Pessoa (ex: Cunhada)"
                      className="px-3 py-2 rounded-xl border border-amber-200 bg-white text-xs"
                    />
                    {modoDivisao === "custom" ? (
                      <input
                        type="text"
                        inputMode="decimal"
                        value={valorCustomDivisao}
                        onChange={(e) => setValorCustomDivisao(e.target.value)}
                        placeholder="Valor reembolso (R$)"
                        className="px-3 py-2 rounded-xl border border-amber-200 bg-white text-xs"
                      />
                    ) : (
                      <div className="px-3 py-2 rounded-xl bg-amber-100/70 text-xs font-bold text-amber-900 flex items-center justify-center">
                        Reembolso: {formatarMoeda(valorTerceiroTotal)}
                      </div>
                    )}
                  </div>
                </div>
              )}
            </div>
          )}

          {erro && (
            <div className="p-3 rounded-xl bg-rose-50 text-rose-700 text-xs font-medium">
              {erro}
            </div>
          )}

          <button
            type="submit"
            disabled={salvando}
            className="w-full py-3.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white font-bold text-sm flex items-center justify-center gap-2 transition cursor-pointer disabled:opacity-50"
          >
            {salvando ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              "Salvar Lançamento"
            )}
          </button>
        </form>
      </div>
    </div>
  );
}
