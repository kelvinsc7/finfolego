"use client";

import { useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { Users, Home, Loader2, ArrowRight, LogOut } from "lucide-react";

interface OnboardingProps {
  onConcluido: () => void;
}

export function OnboardingFamilia({ onConcluido }: OnboardingProps) {
  const supabase = createClient();
  const [aba, setAba] = useState<"criar" | "entrar">("criar");
  const [nomeUsuario, setNomeUsuario] = useState("");
  const [nomeFamilia, setNomeFamilia] = useState("Nossa Casa");
  const [diaPagamento, setDiaPagamento] = useState(30);
  const [salarioPrevisto, setSalarioPrevisto] = useState("");
  const [codigoConvite, setCodigoConvite] = useState("");
  const [carregando, setCarregando] = useState(false);
  const [erro, setErro] = useState<string | null>(null);

  async function handleCriar(e: React.FormEvent) {
    e.preventDefault();
    setErro(null);
    setCarregando(true);
    try {
      const salarioNum = Number(salarioPrevisto.replace(/\./g, "").replace(",", ".")) || 0;
      const { error } = await supabase.rpc("fn_criar_familia_e_perfil", {
        p_nome_familia: nomeFamilia.trim() || "Nossa Casa",
        p_nome_usuario: nomeUsuario.trim(),
        p_dia_pagamento: diaPagamento,
        p_salario_previsto: salarioNum,
      });
      if (error) throw error;
      onConcluido();
    } catch (err: unknown) {
      setErro(err instanceof Error ? err.message : "Erro ao criar família.");
    } finally {
      setCarregando(false);
    }
  }

  async function handleEntrar(e: React.FormEvent) {
    e.preventDefault();
    setErro(null);
    setCarregando(true);
    try {
      const { error } = await supabase.rpc("fn_entrar_familia", {
        p_codigo_convite: codigoConvite.trim(),
        p_nome_usuario: nomeUsuario.trim(),
      });
      if (error) throw error;
      onConcluido();
    } catch (err: unknown) {
      setErro(
        err instanceof Error
          ? err.message
          : "Não foi possível entrar. Verifique o código de convite."
      );
    } finally {
      setCarregando(false);
    }
  }

  async function sair() {
    await supabase.auth.signOut();
    window.location.href = "/login";
  }

  return (
    <main className="min-h-screen flex flex-col justify-center items-center px-4 py-8 bg-slate-50">
      <div className="w-full max-w-md bg-white rounded-3xl p-6 sm:p-8 shadow-xl border border-slate-100">
        <div className="flex items-center justify-between mb-6">
          <div>
            <h1 className="text-xl font-bold text-slate-900">Bem-vindo!</h1>
            <p className="text-sm text-slate-500">
              Configure sua casa ou entre com o código do casal.
            </p>
          </div>
          <button
            onClick={sair}
            title="Sair"
            className="p-2 rounded-xl text-slate-400 hover:text-slate-700 hover:bg-slate-100 cursor-pointer"
          >
            <LogOut className="w-5 h-5" />
          </button>
        </div>

        <div className="grid grid-cols-2 gap-2 p-1 bg-slate-100 rounded-xl mb-6">
          <button
            type="button"
            onClick={() => {
              setAba("criar");
              setErro(null);
            }}
            className={`py-2.5 px-3 text-xs sm:text-sm font-semibold rounded-lg flex items-center justify-center gap-1.5 transition cursor-pointer ${
              aba === "criar"
                ? "bg-white text-slate-900 shadow-sm"
                : "text-slate-500 hover:text-slate-700"
            }`}
          >
            <Home className="w-4 h-4" />
            Criar Família
          </button>
          <button
            type="button"
            onClick={() => {
              setAba("entrar");
              setErro(null);
            }}
            className={`py-2.5 px-3 text-xs sm:text-sm font-semibold rounded-lg flex items-center justify-center gap-1.5 transition cursor-pointer ${
              aba === "entrar"
                ? "bg-white text-slate-900 shadow-sm"
                : "text-slate-500 hover:text-slate-700"
            }`}
          >
            <Users className="w-4 h-4" />
            Tenho Código
          </button>
        </div>

        {aba === "criar" ? (
          <form onSubmit={handleCriar} className="space-y-4">
            <div>
              <label className="block text-xs font-semibold uppercase text-slate-500 mb-1">
                Seu nome
              </label>
              <input
                type="text"
                required
                value={nomeUsuario}
                onChange={(e) => setNomeUsuario(e.target.value)}
                placeholder="Ex: Kelvin"
                className="w-full px-4 py-3 rounded-xl border border-slate-200 bg-slate-50 focus:bg-white focus:outline-none focus:ring-2 focus:ring-emerald-500 text-sm"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold uppercase text-slate-500 mb-1">
                Nome da família / casa
              </label>
              <input
                type="text"
                required
                value={nomeFamilia}
                onChange={(e) => setNomeFamilia(e.target.value)}
                placeholder="Ex: Família Kelvin"
                className="w-full px-4 py-3 rounded-xl border border-slate-200 bg-slate-50 focus:bg-white focus:outline-none focus:ring-2 focus:ring-emerald-500 text-sm"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold uppercase text-slate-500 mb-1">
                  Dia do salário
                </label>
                <input
                  type="number"
                  min={1}
                  max={31}
                  value={diaPagamento}
                  onChange={(e) => setDiaPagamento(Number(e.target.value))}
                  className="w-full px-4 py-3 rounded-xl border border-slate-200 bg-slate-50 focus:bg-white focus:outline-none focus:ring-2 focus:ring-emerald-500 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold uppercase text-slate-500 mb-1">
                  Salário base (R$)
                </label>
                <input
                  type="text"
                  inputMode="decimal"
                  value={salarioPrevisto}
                  onChange={(e) => setSalarioPrevisto(e.target.value)}
                  placeholder="Ex: 3500,00"
                  className="w-full px-4 py-3 rounded-xl border border-slate-200 bg-slate-50 focus:bg-white focus:outline-none focus:ring-2 focus:ring-emerald-500 text-sm"
                />
              </div>
            </div>

            {erro && (
              <div className="p-3 rounded-xl bg-rose-50 text-rose-700 text-xs font-medium">
                {erro}
              </div>
            )}

            <button
              type="submit"
              disabled={carregando}
              className="w-full py-3.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-semibold text-sm flex items-center justify-center gap-2 transition disabled:opacity-60 cursor-pointer"
            >
              {carregando ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <>
                  Começar agora
                  <ArrowRight className="w-4 h-4" />
                </>
              )}
            </button>
            <p className="text-xs text-slate-400 text-center">
              Já criamos sua conta Mercado Pago, Caixinha de Reserva e categorias padrão.
            </p>
          </form>
        ) : (
          <form onSubmit={handleEntrar} className="space-y-4">
            <div>
              <label className="block text-xs font-semibold uppercase text-slate-500 mb-1">
                Seu nome
              </label>
              <input
                type="text"
                required
                value={nomeUsuario}
                onChange={(e) => setNomeUsuario(e.target.value)}
                placeholder="Ex: Esposa"
                className="w-full px-4 py-3 rounded-xl border border-slate-200 bg-slate-50 focus:bg-white focus:outline-none focus:ring-2 focus:ring-emerald-500 text-sm"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold uppercase text-slate-500 mb-1">
                Código de convite da família
              </label>
              <input
                type="text"
                required
                value={codigoConvite}
                onChange={(e) => setCodigoConvite(e.target.value.toUpperCase())}
                placeholder="Ex: FIN-8K2P9A"
                className="w-full px-4 py-3 rounded-xl border border-slate-200 bg-slate-50 focus:bg-white focus:outline-none focus:ring-2 focus:ring-emerald-500 text-sm font-mono uppercase tracking-wider"
              />
            </div>

            {erro && (
              <div className="p-3 rounded-xl bg-rose-50 text-rose-700 text-xs font-medium">
                {erro}
              </div>
            )}

            <button
              type="submit"
              disabled={carregando}
              className="w-full py-3.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-semibold text-sm flex items-center justify-center gap-2 transition disabled:opacity-60 cursor-pointer"
            >
              {carregando ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <>
                  Entrar na família
                  <ArrowRight className="w-4 h-4" />
                </>
              )}
            </button>
          </form>
        )}
      </div>
    </main>
  );
}
