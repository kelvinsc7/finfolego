"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { ContextoFinanceiro } from "@/types/financeiro";
import {
  adicionarMesesCompetencia,
  competenciaAtual,
  formatarCompetencia,
} from "@/lib/format";
import { calcularResumoMes } from "@/lib/calculos";
import { OnboardingFamilia } from "./OnboardingFamilia";
import { AbaDashboard } from "./AbaDashboard";
import { AbaCartoes } from "./AbaCartoes";
import { AbaContasFixas } from "./AbaContasFixas";
import { AbaCaderneta } from "./AbaCaderneta";
import { AbaAcertoCunhada } from "./AbaAcertoCunhada";
import { AbaCaixinhas } from "./AbaCaixinhas";
import { AbaRelatorios } from "./AbaRelatorios";
import { ModalLancamentoRapido } from "./ModalLancamentoRapido";
import { ModalImportacao } from "./ModalImportacao";
import {
  LayoutDashboard,
  CreditCard,
  CalendarCheck2,
  BookOpen,
  Users,
  Landmark,
  BarChart3,
  Plus,
  ChevronLeft,
  ChevronRight,
  LogOut,
  Loader2,
  Wallet,
} from "lucide-react";

type Aba =
  | "inicio"
  | "cartoes"
  | "fixas"
  | "caderneta"
  | "acerto"
  | "caixinhas"
  | "relatorios";

export function AppFinanceiro() {
  const supabase = createClient();
  const [carregando, setCarregando] = useState(true);
  const [precisaOnboarding, setPrecisaOnboarding] = useState(false);
  const [ctx, setCtx] = useState<ContextoFinanceiro | null>(null);
  const [aba, setAba] = useState<Aba>("inicio");
  const [competencia, setCompetencia] = useState(() => competenciaAtual(30));
  const [modalLancamento, setModalLancamento] = useState(false);
  const [tipoLancamentoInicial, setTipoLancamentoInicial] = useState<"saida" | "entrada">("saida");
  const [modalImportacao, setModalImportacao] = useState(false);

  function abrirLancamento(tipo: "saida" | "entrada" = "saida") {
    setTipoLancamentoInicial(tipo);
    setModalLancamento(true);
  }

  const carregarDados = useCallback(async () => {
    // 1 única chamada RPC ao Postgres em vez de 14 requisições separadas!
    const { data: payload, error } = await supabase.rpc("fn_carregar_contexto");

    if (!error && payload) {
      if (!payload.autenticado) {
        window.location.href = "/login";
        return;
      }
      if (payload.precisaOnboarding) {
        setPrecisaOnboarding(true);
        setCarregando(false);
        return;
      }
      setPrecisaOnboarding(false);
      if (payload.familia) {
        const inicio = payload.familia.fam_competencia_inicio || "2027-01";
        setCompetencia((atual) => (atual < inicio ? inicio : atual));
        setCtx({
          usuario: payload.usuario,
          familia: payload.familia,
          membros: payload.membros ?? [],
          contas: payload.contas ?? [],
          cartoes: payload.cartoes ?? [],
          categorias: payload.categorias ?? [],
          contasFixas: payload.contasFixas ?? [],
          reajustesFixos: payload.reajustesFixos ?? [],
          reajustesSalario: payload.reajustesSalario ?? [],
          cadernetas: payload.cadernetas ?? [],
          pagamentosCaderneta: payload.pagamentosCaderneta ?? [],
          pagamentosFatura: payload.pagamentosFatura ?? [],
          lancamentos: payload.lancamentos ?? [],
          divisoes: payload.divisoes ?? [],
        });
      }
      setCarregando(false);
      return;
    }

    // Fallback caso a RPC não responda
    const {
      data: { session },
    } = await supabase.auth.getSession();

    if (!session?.user) {
      window.location.href = "/login";
      return;
    }

    const { data: usuario } = await supabase
      .from("tb_usuarios")
      .select("*")
      .eq("usu_id", session.user.id)
      .maybeSingle();

    if (!usuario) {
      setPrecisaOnboarding(true);
      setCarregando(false);
      return;
    }

    setPrecisaOnboarding(false);

    const [
      { data: familia },
      { data: membros },
      { data: contas },
      { data: cartoes },
      { data: categorias },
      { data: contasFixas },
      { data: reajustesFixos },
      { data: reajustesSalario },
      { data: cadernetas },
      { data: pagamentosCaderneta },
      { data: pagamentosFatura },
      { data: lancamentos },
      { data: divisoes },
    ] = await Promise.all([
      supabase.from("tb_familias").select("*").eq("fam_id", usuario.usu_fam_id).single(),
      supabase.from("tb_usuarios").select("*").eq("usu_fam_id", usuario.usu_fam_id),
      supabase.from("tb_contas").select("*").eq("con_fam_id", usuario.usu_fam_id),
      supabase.from("tb_cartoes").select("*").eq("car_fam_id", usuario.usu_fam_id),
      supabase.from("tb_categorias").select("*").eq("cat_fam_id", usuario.usu_fam_id),
      supabase.from("tb_contas_fixas").select("*").eq("fix_fam_id", usuario.usu_fam_id),
      supabase.from("tb_reajustes_fixos").select("*").eq("rea_fam_id", usuario.usu_fam_id),
      supabase.from("tb_reajustes_salario").select("*").eq("rsa_fam_id", usuario.usu_fam_id),
      supabase.from("tb_cadernetas").select("*").eq("cad_fam_id", usuario.usu_fam_id),
      supabase.from("tb_pagamentos_caderneta").select("*").eq("pca_fam_id", usuario.usu_fam_id),
      supabase.from("tb_pagamentos_fatura").select("*").eq("pfa_fam_id", usuario.usu_fam_id),
      supabase.from("tb_lancamentos").select("*").eq("lan_fam_id", usuario.usu_fam_id),
      supabase.from("tb_divisoes").select("*").eq("div_fam_id", usuario.usu_fam_id),
    ]);

    if (familia) {
      const inicio = familia.fam_competencia_inicio || "2027-01";
      setCompetencia((atual) => (atual < inicio ? inicio : atual));
      setCtx({
        usuario,
        familia,
        membros: membros ?? [],
        contas: contas ?? [],
        cartoes: cartoes ?? [],
        categorias: categorias ?? [],
        contasFixas: contasFixas ?? [],
        reajustesFixos: reajustesFixos ?? [],
        reajustesSalario: reajustesSalario ?? [],
        cadernetas: cadernetas ?? [],
        pagamentosCaderneta: pagamentosCaderneta ?? [],
        pagamentosFatura: pagamentosFatura ?? [],
        lancamentos: lancamentos ?? [],
        divisoes: divisoes ?? [],
      });
    }
    setCarregando(false);
  }, [supabase]);

  useEffect(() => {
    carregarDados();
  }, [carregarDados]);

  const resumo = useMemo(() => {
    if (!ctx) return null;
    return calcularResumoMes(ctx, competencia);
  }, [ctx, competencia]);

  async function sair() {
    await supabase.auth.signOut();
    window.location.href = "/login";
  }

  if (carregando) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center bg-slate-50 gap-3">
        <Loader2 className="w-8 h-8 text-emerald-600 animate-spin" />
        <p className="text-xs font-medium text-slate-500">Carregando suas finanças...</p>
      </div>
    );
  }

  if (precisaOnboarding) {
    return <OnboardingFamilia onConcluido={carregarDados} />;
  }

  if (!ctx || !resumo) return null;

  const navItens: { id: Aba; label: string; icon: typeof LayoutDashboard }[] = [
    { id: "inicio", label: "Início", icon: LayoutDashboard },
    { id: "cartoes", label: "Cartões", icon: CreditCard },
    { id: "fixas", label: "Fixas", icon: CalendarCheck2 },
    { id: "caderneta", label: "Caderneta", icon: BookOpen },
    { id: "acerto", label: "Reembolso", icon: Users },
    { id: "caixinhas", label: "Contas", icon: Landmark },
    { id: "relatorios", label: "Relatórios", icon: BarChart3 },
  ];

  const navMobile = navItens.slice(0, 6);

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col md:flex-row">
      {/* Sidebar Desktop */}
      <aside className="hidden md:flex md:flex-col md:w-64 bg-slate-900 text-white p-5 shrink-0 sticky top-0 h-screen">
        <div className="flex items-center gap-2.5 mb-8">
          <div className="w-9 h-9 rounded-xl bg-emerald-500/20 border border-emerald-400/30 flex items-center justify-center">
            <Wallet className="w-5 h-5 text-emerald-400" />
          </div>
          <div className="min-w-0">
            <p className="text-sm font-bold truncate">{ctx.familia.fam_nome}</p>
            <p className="text-[11px] text-slate-400 truncate">{ctx.usuario.usu_nome}</p>
          </div>
        </div>

        <button
          onClick={() => abrirLancamento("saida")}
          className="w-full py-3 px-4 rounded-xl bg-emerald-500 hover:bg-emerald-600 text-slate-950 font-bold text-sm flex items-center justify-center gap-2 mb-6 transition cursor-pointer shadow-lg shadow-emerald-500/20"
        >
          <Plus className="w-4 h-4 stroke-[2.5]" />
          Novo Lançamento
        </button>

        <nav className="space-y-1 flex-1">
          {navItens.map((item) => {
            const Icon = item.icon;
            const ativo = aba === item.id;
            return (
              <button
                key={item.id}
                onClick={() => setAba(item.id)}
                className={`w-full px-3.5 py-2.5 rounded-xl text-sm font-medium flex items-center gap-3 transition cursor-pointer ${
                  ativo
                    ? "bg-white/10 text-white font-semibold"
                    : "text-slate-400 hover:text-white hover:bg-white/5"
                }`}
              >
                <Icon className="w-4 h-4" />
                {item.label}
              </button>
            );
          })}
        </nav>

        <button
          onClick={sair}
          className="mt-auto px-3.5 py-2.5 rounded-xl text-xs font-medium text-slate-400 hover:text-white hover:bg-white/5 flex items-center gap-2 cursor-pointer"
        >
          <LogOut className="w-4 h-4" />
          Sair da conta
        </button>
      </aside>

      {/* Conteúdo Principal */}
      <div className="flex-1 flex flex-col min-w-0 pb-24 md:pb-8">
        <header className="sticky top-0 z-30 bg-white/90 backdrop-blur-md border-b border-slate-100 px-4 py-3">
          <div className="max-w-4xl mx-auto flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 md:hidden">
              <div
                className="w-8 h-8 rounded-full flex items-center justify-center text-white text-xs font-bold"
                style={{ backgroundColor: ctx.usuario.usu_avatar_cor }}
              >
                {ctx.usuario.usu_nome.slice(0, 1).toUpperCase()}
              </div>
              <span className="text-xs font-bold text-slate-800 truncate max-w-[100px]">
                {ctx.usuario.usu_nome}
              </span>
            </div>

            <div className="flex items-center gap-1 sm:gap-2 mx-auto md:mx-0">
              <button
                onClick={() =>
                  setCompetencia((c) => adicionarMesesCompetencia(c, -1))
                }
                className="p-1.5 rounded-lg hover:bg-slate-100 text-slate-600 cursor-pointer"
              >
                <ChevronLeft className="w-5 h-5" />
              </button>
              <span className="text-sm font-bold text-slate-900 min-w-[130px] text-center">
                {formatarCompetencia(competencia)}
              </span>
              <button
                onClick={() =>
                  setCompetencia((c) => adicionarMesesCompetencia(c, 1))
                }
                className="p-1.5 rounded-lg hover:bg-slate-100 text-slate-600 cursor-pointer"
              >
                <ChevronRight className="w-5 h-5" />
              </button>
            </div>

            <div className="flex items-center gap-1 md:hidden">
              <button
                onClick={() => setAba("relatorios")}
                className={`p-2 rounded-lg cursor-pointer ${
                  aba === "relatorios"
                    ? "bg-emerald-50 text-emerald-600"
                    : "text-slate-500 hover:text-slate-800"
                }`}
                title="Relatórios & Importação"
              >
                <BarChart3 className="w-4 h-4" />
              </button>
              <button
                onClick={sair}
                className="p-2 rounded-lg text-slate-400 hover:text-slate-700 cursor-pointer"
                title="Sair"
              >
                <LogOut className="w-4 h-4" />
              </button>
            </div>
          </div>
        </header>

        <main className="flex-1 px-4 py-5 max-w-4xl w-full mx-auto">
          {aba === "inicio" && (
            <AbaDashboard
              ctx={ctx}
              resumo={resumo}
              onMudarAba={setAba}
              onLancarEntrada={() => abrirLancamento("entrada")}
              onAtualizar={carregarDados}
            />
          )}
          {aba === "cartoes" && (
            <AbaCartoes ctx={ctx} resumo={resumo} onAtualizar={carregarDados} />
          )}
          {aba === "fixas" && (
            <AbaContasFixas
              ctx={ctx}
              resumo={resumo}
              onAtualizar={carregarDados}
            />
          )}
          {aba === "caderneta" && (
            <AbaCaderneta
              ctx={ctx}
              resumo={resumo}
              onAtualizar={carregarDados}
            />
          )}
          {aba === "acerto" && (
            <AbaAcertoCunhada resumo={resumo} onAtualizar={carregarDados} />
          )}
          {aba === "caixinhas" && (
            <AbaCaixinhas ctx={ctx} resumo={resumo} onAtualizar={carregarDados} />
          )}
          {aba === "relatorios" && (
            <AbaRelatorios
              ctx={ctx}
              resumo={resumo}
              onAbrirImportacao={() => setModalImportacao(true)}
            />
          )}
        </main>
      </div>

      {/* Botão Flutuante Mobile (+) */}
      <button
        onClick={() => abrirLancamento("saida")}
        aria-label="Novo lançamento"
        className="md:hidden fixed right-4 bottom-20 z-40 w-14 h-14 rounded-full bg-emerald-600 hover:bg-emerald-700 active:scale-95 text-white shadow-xl shadow-emerald-600/30 flex items-center justify-center cursor-pointer"
      >
        <Plus className="w-7 h-7 stroke-[2.5]" />
      </button>

      {/* Navegação Inferior Mobile (6 abas principais) */}
      <nav className="md:hidden fixed bottom-0 inset-x-0 z-30 bg-white border-t border-slate-200 safe-bottom">
        <div className="grid grid-cols-6 px-0.5 pt-1.5">
          {navMobile.map((item) => {
            const Icon = item.icon;
            const ativo = aba === item.id;
            return (
              <button
                key={item.id}
                onClick={() => setAba(item.id)}
                className={`flex flex-col items-center justify-center py-1 gap-0.5 cursor-pointer ${
                  ativo ? "text-emerald-600" : "text-slate-400"
                }`}
              >
                <Icon className="w-4 h-4" />
                <span className="text-[9px] font-semibold truncate max-w-full">
                  {item.label}
                </span>
              </button>
            );
          })}
        </div>
      </nav>

      {/* Modal Lançamento Rápido */}
      <ModalLancamentoRapido
        aberto={modalLancamento}
        onFechar={() => setModalLancamento(false)}
        ctx={ctx}
        competenciaPadrao={competencia}
        tipoInicial={tipoLancamentoInicial}
        onSalvo={carregarDados}
      />

      {/* Modal Importação CSV / OFX */}
      <ModalImportacao
        aberto={modalImportacao}
        onFechar={() => setModalImportacao(false)}
        ctx={ctx}
        competenciaPadrao={competencia}
        onImportado={carregarDados}
      />
    </div>
  );
}
