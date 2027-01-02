export interface Familia {
  fam_id: string;
  fam_nome: string;
  fam_dia_pagamento: number;
  fam_salario_previsto: number;
  fam_competencia_inicio: string;
  fam_codigo_convite: string;
  fam_criado_em: string;
}

export interface Usuario {
  usu_id: string;
  usu_fam_id: string;
  usu_nome: string;
  usu_email: string;
  usu_papel: "admin" | "membro";
  usu_avatar_cor: string;
  usu_criado_em: string;
}

export interface Conta {
  con_id: string;
  con_fam_id: string;
  con_usu_id: string | null;
  con_pai_id: string | null;
  con_nome: string;
  con_tipo: "corrente" | "caixinha" | "dinheiro";
  con_saldo_inicial: number;
  con_meta_valor: number | null;
  con_cor: string;
  con_ativa: boolean;
  con_criado_em: string;
}

export interface Cartao {
  car_id: string;
  car_fam_id: string;
  car_usu_id: string | null;
  car_nome: string;
  car_bandeira: string;
  car_ultimos_digitos: string | null;
  car_dia_fechamento: number;
  car_dia_vencimento: number;
  car_limite_total: number;
  car_teto_mensal: number;
  car_principal: boolean;
  car_cor: string;
  car_ativo: boolean;
  car_criado_em: string;
}

export interface Categoria {
  cat_id: string;
  cat_fam_id: string;
  cat_nome: string;
  cat_tipo: "entrada" | "saida";
  cat_icone: string;
  cat_cor: string;
  cat_orcamento_mensal: number | null;
  cat_ativa: boolean;
  cat_criado_em: string;
}

export interface ContaFixa {
  fix_id: string;
  fix_fam_id: string;
  fix_cat_id: string | null;
  fix_con_id: string | null;
  fix_nome: string;
  fix_valor_previsto: number;
  fix_dia_vencimento: number;
  fix_valor_variavel: boolean;
  fix_competencia_inicio: string | null;
  fix_total_parcelas: number | null;
  fix_parcela_inicial: number;
  fix_ativa: boolean;
  fix_criado_em: string;
}

export interface Divisao {
  div_id: string;
  div_fam_id: string;
  div_lan_id: string;
  div_pessoa: string;
  div_valor: number;
  div_pago: boolean;
  div_pago_em: string | null;
  div_observacao: string | null;
  div_criado_em: string;
}

export interface Lancamento {
  lan_id: string;
  lan_fam_id: string;
  lan_usu_id: string | null;
  lan_cat_id: string | null;
  lan_con_id: string | null;
  lan_con_destino_id: string | null;
  lan_car_id: string | null;
  lan_fix_id: string | null;
  lan_cad_id: string | null;
  lan_tipo: "entrada" | "saida" | "transferencia";
  lan_forma_pagamento: "pix" | "debito" | "credito" | "dinheiro" | "boleto" | "transferencia" | "fiado";
  lan_descricao: string;
  lan_valor: number;
  lan_data: string;
  lan_competencia: string;
  lan_parcela_grupo_id: string | null;
  lan_parcela_atual: number;
  lan_parcela_total: number;
  lan_status: "pago" | "pendente";
  lan_origem: "manual" | "importacao" | "audio_ia" | "jarvis";
  lan_observacao: string | null;
  lan_criado_em: string;
  divisoes?: Divisao[];
}

export interface ReajusteFixo {
  rea_id: string;
  rea_fam_id: string;
  rea_fix_id: string;
  rea_valor_anterior: number;
  rea_valor_novo: number;
  rea_competencia_inicio: string;
  rea_motivo: string | null;
  rea_criado_em: string;
}

export interface Caderneta {
  cad_id: string;
  cad_fam_id: string;
  cad_nome: string;
  cad_dia_acerto: number;
  cad_cor: string;
  cad_ativa: boolean;
  cad_criado_em: string;
}

export interface PagamentoCaderneta {
  pca_id: string;
  pca_fam_id: string;
  pca_cad_id: string;
  pca_con_id: string | null;
  pca_usu_id: string | null;
  pca_forma_pagamento: "pix" | "debito" | "dinheiro";
  pca_valor: number;
  pca_data: string;
  pca_competencia: string;
  pca_observacao: string | null;
  pca_criado_em: string;
}

export interface ReajusteSalario {
  rsa_id: string;
  rsa_fam_id: string;
  rsa_valor_anterior: number;
  rsa_valor_novo: number;
  rsa_competencia_inicio: string;
  rsa_motivo: string | null;
  rsa_criado_em: string;
}

export interface PagamentoFatura {
  pfa_id: string;
  pfa_fam_id: string;
  pfa_car_id: string;
  pfa_con_id: string | null;
  pfa_usu_id: string | null;
  pfa_competencia: string;
  pfa_valor: number;
  pfa_data: string;
  pfa_observacao: string | null;
  pfa_criado_em: string;
}

export interface ContextoFinanceiro {
  usuario: Usuario;
  familia: Familia;
  membros: Usuario[];
  contas: Conta[];
  cartoes: Cartao[];
  categorias: Categoria[];
  contasFixas: ContaFixa[];
  reajustesFixos: ReajusteFixo[];
  reajustesSalario: ReajusteSalario[];
  cadernetas: Caderneta[];
  pagamentosCaderneta: PagamentoCaderneta[];
  pagamentosFatura: PagamentoFatura[];
  lancamentos: Lancamento[];
  divisoes: Divisao[];
}
