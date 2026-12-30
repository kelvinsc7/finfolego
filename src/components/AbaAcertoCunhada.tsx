"use client";

import { useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { ResumoFinanceiroMes } from "@/lib/calculos";
import { formatarCompetencia, formatarDataCurta, formatarMoeda } from "@/lib/format";
import { CheckCircle2, Circle, Copy, Check, Users } from "lucide-react";

interface Props {
  resumo: ResumoFinanceiroMes;
  onAtualizar: () => Promise<void>;
}

export function AbaAcertoCunhada({ resumo, onAtualizar }: Props) {
  const supabase = createClient();
  const [copiado, setCopiado] = useState(false);

  async function alternarPago(divId: string, pagoAtual: boolean) {
    await supabase
      .from("tb_divisoes")
      .update({
        div_pago: !pagoAtual,
        div_pago_em: !pagoAtual ? new Date().toISOString() : null,
      })
      .eq("div_id", divId);
    await onAtualizar();
  }

  function copiarResumoWhatsApp() {
    const pendentes = resumo.acertosTerceiros.filter((a) => !a.divisao.div_pago);
    const itens = pendentes.length > 0 ? pendentes : resumo.acertosTerceiros;
    const total = itens.reduce((s, a) => s + Number(a.divisao.div_valor), 0);

    const linhas = [
      `Resumo da fatura - ${formatarCompetencia(resumo.competencia)}:`,
      "",
      ...itens.map((a) => {
        const parc =
          a.lancamento.lan_parcela_total > 1
            ? ` (${a.lancamento.lan_parcela_atual}/${a.lancamento.lan_parcela_total})`
            : "";
        return `- ${a.lancamento.lan_descricao}${parc}: ${formatarMoeda(
          Number(a.divisao.div_valor)
        )}`;
      }),
      "",
      `Total: ${formatarMoeda(total)}`,
    ];

    navigator.clipboard.writeText(linhas.join("\n"));
    setCopiado(true);
    setTimeout(() => setCopiado(false), 2500);
  }

  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between flex-wrap gap-2">
        <div>
          <h2 className="text-lg font-bold text-slate-900">Reembolsos</h2>
          <p className="text-xs text-slate-500">
            Compras divididas ou de terceiros nos cartões — já descontadas do seu Saldo Livre
          </p>
        </div>
        {resumo.acertosTerceiros.length > 0 && (
          <button
            onClick={copiarResumoWhatsApp}
            className="px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
          >
            {copiado ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
            {copiado ? "Copiado!" : "Copiar p/ WhatsApp"}
          </button>
        )}
      </div>

      <div className="grid grid-cols-2 gap-3">
        <div className="bg-white rounded-2xl p-4 border border-amber-200 bg-amber-50/40">
          <p className="text-xs text-amber-800 font-medium">A receber no mês</p>
          <p className="text-xl font-bold text-amber-700 mt-1">
            {formatarMoeda(resumo.totalAReceberTerceiros)}
          </p>
        </div>
        <div className="bg-white rounded-2xl p-4 border border-slate-100 shadow-sm">
          <p className="text-xs text-slate-500">Já acertado</p>
          <p className="text-xl font-bold text-emerald-600 mt-1">
            {formatarMoeda(resumo.totalRecebidoTerceiros)}
          </p>
        </div>
      </div>

      {resumo.acertosTerceiros.length === 0 ? (
        <div className="bg-white rounded-2xl p-8 text-center border border-dashed border-slate-200">
          <Users className="w-10 h-10 text-slate-300 mx-auto mb-3" />
          <p className="text-sm font-semibold text-slate-700">
            Nenhum reembolso pendente neste mês
          </p>
          <p className="text-xs text-slate-500 mt-1">
            Quando lançar uma compra no botão <strong>+</strong>, ative a opção
            &quot;Dividir / Reembolso&quot; que ela aparece aqui automaticamente.
          </p>
        </div>
      ) : (
        <div className="bg-white rounded-2xl border border-slate-100 shadow-sm divide-y divide-slate-100">
          {resumo.acertosTerceiros.map((item) => (
            <div
              key={item.divisao.div_id}
              className="p-4 flex items-center justify-between gap-3"
            >
              <div className="flex items-center gap-3 min-w-0">
                <button
                  onClick={() =>
                    alternarPago(item.divisao.div_id, item.divisao.div_pago)
                  }
                  className="shrink-0 cursor-pointer"
                  title={
                    item.divisao.div_pago
                      ? "Marcar como pendente"
                      : "Marcar como pago"
                  }
                >
                  {item.divisao.div_pago ? (
                    <CheckCircle2 className="w-6 h-6 text-emerald-500" />
                  ) : (
                    <Circle className="w-6 h-6 text-amber-400 hover:text-emerald-500" />
                  )}
                </button>
                <div className="min-w-0">
                  <p
                    className={`text-sm font-bold truncate ${
                      item.divisao.div_pago
                        ? "text-slate-400 line-through"
                        : "text-slate-900"
                    }`}
                  >
                    {item.lancamento.lan_descricao}
                    {item.lancamento.lan_parcela_total > 1 && (
                      <span className="ml-1.5 px-1.5 py-0.5 text-[10px] font-semibold bg-indigo-50 text-indigo-700 rounded-md">
                        {item.lancamento.lan_parcela_atual}/
                        {item.lancamento.lan_parcela_total}
                      </span>
                    )}
                  </p>
                  <p className="text-[11px] text-slate-400">
                    {item.divisao.div_pessoa} • {formatarDataCurta(item.lancamento.lan_data)}
                    {item.cartao ? ` • ${item.cartao.car_nome}` : ""} • Compra total:{" "}
                    {formatarMoeda(Number(item.lancamento.lan_valor))}
                  </p>
                </div>
              </div>

              <div className="text-right shrink-0">
                <p className="text-sm font-bold text-amber-700">
                  {formatarMoeda(Number(item.divisao.div_valor))}
                </p>
                <p className="text-[10px] text-slate-400">
                  {item.divisao.div_pago ? "Pago" : "A receber"}
                </p>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
