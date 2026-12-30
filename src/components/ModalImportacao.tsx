"use client";

import { useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { ContextoFinanceiro } from "@/types/financeiro";
import { LinhaImportada, parsearCSV, parsearOFX } from "@/lib/importador";
import { formatarDataCurta, formatarMoeda } from "@/lib/format";
import {
  X,
  Upload,
  FileSpreadsheet,
  AlertTriangle,
  CheckCircle2,
  Loader2,
  CreditCard,
  Landmark,
} from "lucide-react";

interface Props {
  aberto: boolean;
  onFechar: () => void;
  ctx: ContextoFinanceiro;
  competenciaPadrao: string;
  onImportado: () => Promise<void>;
}

export function ModalImportacao({
  aberto,
  onFechar,
  ctx,
  competenciaPadrao,
  onImportado,
}: Props) {
  const supabase = createClient();

  const contasBancarias = ctx.contas.filter(
    (c) => c.con_tipo === "corrente" && c.con_ativa
  );
  const cartoesAtivos = ctx.cartoes.filter((c) => c.car_ativo);

  const [destino, setDestino] = useState<"conta" | "cartao">("cartao");
  const [contaId, setContaId] = useState(contasBancarias[0]?.con_id ?? "");
  const [cartaoId, setCartaoId] = useState(cartoesAtivos[0]?.car_id ?? "");
  const [competenciaAlvo, setCompetenciaAlvo] = useState(competenciaPadrao);

  const [linhas, setLinhas] = useState<LinhaImportada[]>([]);
  const [nomeArquivo, setNomeArquivo] = useState<string | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const [importando, setImportando] = useState(false);

  if (!aberto) return null;

  async function handleArquivo(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setErro(null);
    setNomeArquivo(file.name);

    try {
      const texto = await file.text();
      const lower = file.name.toLowerCase();
      const modoCartao = destino === "cartao";

      const resultado = lower.endsWith(".ofx") || texto.includes("<OFX>")
        ? parsearOFX(texto, modoCartao, ctx.categorias, ctx.lancamentos)
        : parsearCSV(texto, modoCartao, ctx.categorias, ctx.lancamentos);

      if (resultado.length === 0) {
        setErro(
          "Não encontramos lançamentos válidos nesse arquivo. Verifique se é um CSV ou OFX de extrato/fatura."
        );
        setLinhas([]);
      } else {
        setLinhas(resultado);
      }
    } catch {
      setErro("Erro ao ler o arquivo. Tente novamente com um CSV ou OFX válido.");
    }
  }

  function atualizarLinha(idTemp: string, patch: Partial<LinhaImportada>) {
    setLinhas((prev) =>
      prev.map((l) => (l.idTemp === idTemp ? { ...l, ...patch } : l))
    );
  }

  const selecionadas = linhas.filter((l) => l.selecionada);
  const totalSelecionado = selecionadas.reduce((s, l) => s + l.valor, 0);
  const qtdDuplicadas = linhas.filter((l) => l.duplicada).length;

  async function confirmarImportacao() {
    if (selecionadas.length === 0) return;

    const conEscolhida = contaId || contasBancarias[0]?.con_id || "";
    const carEscolhido = cartaoId || cartoesAtivos[0]?.car_id || "";

    if (destino === "cartao" && !carEscolhido) {
      setErro("Selecione um cartão de crédito para importar a fatura.");
      return;
    }
    if (destino === "conta" && !conEscolhida) {
      setErro("Selecione uma conta bancária para importar o extrato.");
      return;
    }

    setImportando(true);
    setErro(null);
    try {
      const payload = selecionadas.map((l) => ({
        lan_fam_id: ctx.familia.fam_id,
        lan_usu_id: ctx.usuario.usu_id,
        lan_cat_id: l.categoriaId,
        lan_con_id: destino === "conta" ? conEscolhida : null,
        lan_car_id: destino === "cartao" ? carEscolhido : null,
        lan_tipo: l.tipo,
        lan_forma_pagamento:
          destino === "cartao"
            ? ("credito" as const)
            : l.tipo === "entrada"
            ? ("pix" as const)
            : ("debito" as const),
        lan_descricao: l.descricao.trim() || "Importado",
        lan_valor: Number(l.valor.toFixed(2)),
        lan_data: l.data,
        lan_competencia:
          destino === "cartao" ? competenciaAlvo : l.data.slice(0, 7),
        lan_status: "pago" as const,
        lan_origem: "importacao" as const,
      }));

      const { error } = await supabase.from("tb_lancamentos").insert(payload);
      if (error) throw error;

      setLinhas([]);
      setNomeArquivo(null);
      await onImportado();
      onFechar();
    } catch (err: unknown) {
      setErro(
        err instanceof Error ? err.message : "Erro ao salvar lançamentos importados."
      );
    } finally {
      setImportando(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4">
      <div className="bg-white w-full sm:max-w-3xl rounded-t-3xl sm:rounded-3xl p-5 sm:p-6 max-h-[92vh] flex flex-col shadow-2xl">
        <div className="flex items-center justify-between mb-4 shrink-0">
          <div>
            <h3 className="text-base font-bold text-slate-900 flex items-center gap-2">
              <FileSpreadsheet className="w-5 h-5 text-indigo-600" />
              Importar Extrato ou Fatura (CSV / OFX)
            </h3>
            <p className="text-xs text-slate-500">
              Categorização automática + detecção de lançamentos duplicados
            </p>
          </div>
          <button
            onClick={onFechar}
            className="p-2 rounded-full hover:bg-slate-100 cursor-pointer"
          >
            <X className="w-5 h-5 text-slate-500" />
          </button>
        </div>

        <div className="overflow-y-auto flex-1 space-y-4 pr-1">
          {/* Passo 1: Destino */}
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => {
                setDestino("cartao");
                setLinhas([]);
              }}
              className={`p-3 rounded-2xl border text-left transition flex items-center gap-2.5 cursor-pointer ${
                destino === "cartao"
                  ? "bg-indigo-50 border-indigo-500 text-indigo-900"
                  : "bg-white border-slate-200 text-slate-600"
              }`}
            >
              <CreditCard className="w-5 h-5 shrink-0" />
              <div>
                <p className="text-xs font-bold">Fatura de Cartão</p>
                <p className="text-[11px] opacity-75">Mercado Pago, Nubank, etc.</p>
              </div>
            </button>

            <button
              type="button"
              onClick={() => {
                setDestino("conta");
                setLinhas([]);
              }}
              className={`p-3 rounded-2xl border text-left transition flex items-center gap-2.5 cursor-pointer ${
                destino === "conta"
                  ? "bg-sky-50 border-sky-500 text-sky-900"
                  : "bg-white border-slate-200 text-slate-600"
              }`}
            >
              <Landmark className="w-5 h-5 shrink-0" />
              <div>
                <p className="text-xs font-bold">Extrato Bancário</p>
                <p className="text-[11px] opacity-75">Pix, Débito e Entradas</p>
              </div>
            </button>
          </div>

          {/* Seletor de Conta/Cartão + Competência */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {destino === "cartao" ? (
              <>
                <div>
                  <label className="block text-xs font-semibold text-slate-500 mb-1">
                    Cartão de Destino
                  </label>
                  <select
                    value={cartaoId || cartoesAtivos[0]?.car_id || ""}
                    onChange={(e) => setCartaoId(e.target.value)}
                    className="w-full px-3 py-2.5 rounded-xl border border-slate-200 bg-white text-sm"
                  >
                    {cartoesAtivos.map((c) => (
                      <option key={c.car_id} value={c.car_id}>
                        {c.car_nome}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-500 mb-1">
                    Mês da Fatura
                  </label>
                  <input
                    type="month"
                    value={competenciaAlvo}
                    onChange={(e) => setCompetenciaAlvo(e.target.value)}
                    className="w-full px-3 py-2.5 rounded-xl border border-slate-200 text-sm"
                  />
                </div>
              </>
            ) : (
              <div className="sm:col-span-2">
                <label className="block text-xs font-semibold text-slate-500 mb-1">
                  Conta Bancária de Destino
                </label>
                <select
                  value={contaId || contasBancarias[0]?.con_id || ""}
                  onChange={(e) => setContaId(e.target.value)}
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
          </div>

          {/* Upload */}
          <label className="block border-2 border-dashed border-slate-200 hover:border-indigo-400 rounded-2xl p-6 text-center cursor-pointer transition bg-slate-50/50">
            <input
              type="file"
              accept=".csv,.ofx,.txt"
              onChange={handleArquivo}
              className="hidden"
            />
            <Upload className="w-7 h-7 text-indigo-500 mx-auto mb-2" />
            <p className="text-sm font-semibold text-slate-800">
              {nomeArquivo
                ? `Arquivo: ${nomeArquivo}`
                : "Clique para escolher um arquivo CSV ou OFX"}
            </p>
            <p className="text-xs text-slate-400 mt-1">
              Suporta extratos e faturas de bancos brasileiros (CSV com ; ou , e OFX)
            </p>
          </label>

          {erro && (
            <div className="p-3 rounded-xl bg-rose-50 text-rose-700 text-xs font-medium">
              {erro}
            </div>
          )}

          {/* Pré-visualização das linhas */}
          {linhas.length > 0 && (
            <div className="space-y-3">
              <div className="flex items-center justify-between flex-wrap gap-2">
                <p className="text-xs font-bold text-slate-700">
                  Pré-visualização: {selecionadas.length} de {linhas.length}{" "}
                  selecionados
                </p>
                {qtdDuplicadas > 0 && (
                  <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-amber-50 text-amber-700 text-[11px] font-semibold">
                    <AlertTriangle className="w-3.5 h-3.5" />
                    {qtdDuplicadas} possível(is) duplicada(s) desmarcada(s)
                  </span>
                )}
              </div>

              <div className="border border-slate-200 rounded-2xl divide-y divide-slate-100 max-h-72 overflow-y-auto">
                {linhas.map((l) => {
                  const cats = ctx.categorias.filter(
                    (c) => c.cat_ativa && c.cat_tipo === l.tipo
                  );
                  return (
                    <div
                      key={l.idTemp}
                      className={`p-3 flex flex-col sm:flex-row sm:items-center gap-2 sm:gap-3 ${
                        !l.selecionada ? "opacity-50 bg-slate-50" : "bg-white"
                      }`}
                    >
                      <div className="flex items-center gap-2.5 flex-1 min-w-0">
                        <input
                          type="checkbox"
                          checked={l.selecionada}
                          onChange={(e) =>
                            atualizarLinha(l.idTemp, {
                              selecionada: e.target.checked,
                            })
                          }
                          className="w-4 h-4 accent-indigo-600 shrink-0"
                        />
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-1.5">
                            <span className="text-[11px] text-slate-400 font-mono">
                              {formatarDataCurta(l.data)}
                            </span>
                            {l.duplicada && (
                              <span className="px-1.5 py-0.5 rounded bg-amber-100 text-amber-800 text-[10px] font-bold">
                                Duplicada?
                              </span>
                            )}
                          </div>
                          <input
                            type="text"
                            value={l.descricao}
                            onChange={(e) =>
                              atualizarLinha(l.idTemp, {
                                descricao: e.target.value,
                              })
                            }
                            className="w-full text-xs font-semibold text-slate-800 bg-transparent focus:bg-slate-50 rounded px-1 -ml-1 focus:outline-none"
                          />
                        </div>
                      </div>

                      <div className="flex items-center justify-between sm:justify-end gap-2 pl-6 sm:pl-0">
                        <select
                          value={l.categoriaId ?? ""}
                          onChange={(e) =>
                            atualizarLinha(l.idTemp, {
                              categoriaId: e.target.value || null,
                            })
                          }
                          className="px-2 py-1 rounded-lg border border-slate-200 bg-white text-[11px] max-w-[130px]"
                        >
                          {cats.map((c) => (
                            <option key={c.cat_id} value={c.cat_id}>
                              {c.cat_nome}
                            </option>
                          ))}
                        </select>

                        <span
                          className={`text-xs font-bold min-w-[78px] text-right ${
                            l.tipo === "entrada"
                              ? "text-emerald-600"
                              : "text-slate-900"
                          }`}
                        >
                          {l.tipo === "entrada" ? "+" : "-"}
                          {formatarMoeda(l.valor)}
                        </span>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>

        {/* Rodapé */}
        {linhas.length > 0 && (
          <div className="pt-4 mt-4 border-t border-slate-100 flex items-center justify-between gap-3 shrink-0">
            <div>
              <p className="text-[11px] text-slate-400">Total selecionado</p>
              <p className="text-base font-extrabold text-slate-900">
                {formatarMoeda(totalSelecionado)}
              </p>
            </div>
            <button
              onClick={confirmarImportacao}
              disabled={importando || selecionadas.length === 0}
              className="px-5 py-3 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white text-xs sm:text-sm font-bold flex items-center gap-2 cursor-pointer"
            >
              {importando ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <CheckCircle2 className="w-4 h-4" />
              )}
              Importar {selecionadas.length} lançamento(s)
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
