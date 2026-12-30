import { Categoria, Lancamento } from "@/types/financeiro";

export interface LinhaImportada {
  idTemp: string;
  data: string; // YYYY-MM-DD
  descricao: string;
  valor: number; // sempre positivo
  tipo: "entrada" | "saida";
  categoriaId: string | null;
  duplicada: boolean;
  selecionada: boolean;
}

const REGRAS_CATEGORIA: { termos: string[]; categoriaAlvo: string }[] = [
  { termos: ["mercado", "supermercado", "atacad", "assai", "carrefour", "extra", "hortifruti", "acougue", "padaria"], categoriaAlvo: "mercado" },
  { termos: ["ifood", "rappi", "burger", "pizza", "restaurante", "lanchonete", "cafe", "mc donald", "bk ", "outback"], categoriaAlvo: "alimentação" },
  { termos: ["farmacia", "drogaria", "drogasil", "raia", "pague menos", "hospital", "clinica", "medico", "exame", "laboratorio"], categoriaAlvo: "saúde" },
  { termos: ["fralda", "bebe", "maternidade", "pediatra", "enxoval", "ri happy", "chicco"], categoriaAlvo: "bebê" },
  { termos: ["uber", "99", "posto", "combustivel", "gasolina", "etanol", "estacionamento", "pedagio", "bilhete", "metro", "onibus"], categoriaAlvo: "transporte" },
  { termos: ["aluguel", "condominio", "energia", "enel", "cpfl", "cemig", "agua", "sabesp", "sanepar", "internet", "vivo", "claro", "tim", "net ", "gas"], categoriaAlvo: "moradia" },
  { termos: ["netflix", "spotify", "disney", "prime", "cinema", "steam", "playstation", "xbox", "lazer", "bar "], categoriaAlvo: "lazer" },
  { termos: ["mercadolivre", "mercado livre", "amazon", "shopee", "shein", "magalu", "casas bahia", "renner", "riachuelo", "cea"], categoriaAlvo: "compras" },
  { termos: ["salario", "pagamento", "folha", "provento", "remuneracao"], categoriaAlvo: "salário" },
];

export function sugerirCategoriaId(
  descricao: string,
  tipo: "entrada" | "saida",
  categorias: Categoria[]
): string | null {
  const norm = descricao
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "");

  const catsDoTipo = categorias.filter((c) => c.cat_ativa && c.cat_tipo === tipo);
  if (catsDoTipo.length === 0) return null;

  for (const regra of REGRAS_CATEGORIA) {
    if (regra.termos.some((t) => norm.includes(t))) {
      const alvoNorm = regra.categoriaAlvo
        .normalize("NFD")
        .replace(/[\u0300-\u036f]/g, "");
      const achou = catsDoTipo.find((c) =>
        c.cat_nome
          .toLowerCase()
          .normalize("NFD")
          .replace(/[\u0300-\u036f]/g, "")
          .includes(alvoNorm)
      );
      if (achou) return achou.cat_id;
    }
  }

  const outros = catsDoTipo.find((c) => c.cat_nome.toLowerCase().includes("outro"));
  return outros?.cat_id ?? catsDoTipo[0].cat_id;
}

function normalizarData(raw: string): string {
  const limpo = raw.trim().replace(/['"]/g, "");
  // OFX YYYYMMDD...
  if (/^\d{8}/.test(limpo)) {
    return `${limpo.slice(0, 4)}-${limpo.slice(4, 6)}-${limpo.slice(6, 8)}`;
  }
  // ISO YYYY-MM-DD
  if (/^\d{4}-\d{2}-\d{2}/.test(limpo)) {
    return limpo.slice(0, 10);
  }
  // BR DD/MM/YYYY ou DD-MM-YYYY
  const br = limpo.match(/^(\d{1,2})[/-](\d{1,2})[/-](\d{2,4})/);
  if (br) {
    const dia = br[1].padStart(2, "0");
    const mes = br[2].padStart(2, "0");
    const ano = br[3].length === 2 ? `20${br[3]}` : br[3];
    return `${ano}-${mes}-${dia}`;
  }
  return new Date().toISOString().slice(0, 10);
}

function normalizarValor(raw: string): number {
  let limpo = raw.trim().replace(/['"R$\s]/g, "");
  if (!limpo) return 0;

  // Se tem vírgula e ponto: decide qual é decimal pela última ocorrência
  const ultimaVirgula = limpo.lastIndexOf(",");
  const ultimoPonto = limpo.lastIndexOf(".");

  if (ultimaVirgula > ultimoPonto) {
    // Formato BR: 1.234,56
    limpo = limpo.replace(/\./g, "").replace(",", ".");
  } else if (ultimoPonto > ultimaVirgula) {
    // Formato US: 1,234.56
    limpo = limpo.replace(/,/g, "");
  } else if (ultimaVirgula !== -1) {
    limpo = limpo.replace(",", ".");
  }

  const num = Number(limpo);
  return Number.isFinite(num) ? num : 0;
}

function ehDuplicada(
  data: string,
  valor: number,
  descricao: string,
  existentes: Lancamento[]
): boolean {
  const descNorm = descricao.trim().toLowerCase().slice(0, 18);
  return existentes.some((l) => {
    const mesmoValor = Math.abs(Number(l.lan_valor) - valor) < 0.02;
    const mesmaData = l.lan_data.slice(0, 10) === data;
    if (!mesmoValor || !mesmaData) return false;
    const lDesc = l.lan_descricao.trim().toLowerCase();
    return lDesc.includes(descNorm) || descNorm.includes(lDesc.slice(0, 12));
  });
}

export function parsearOFX(
  conteudo: string,
  modoFaturaCartao: boolean,
  categorias: Categoria[],
  existentes: Lancamento[]
): LinhaImportada[] {
  const blocos = conteudo.match(/<STMTTRN>[\s\S]*?<\/STMTTRN>/gi) ?? [];
  const resultados: LinhaImportada[] = [];

  for (let i = 0; i < blocos.length; i++) {
    const b = blocos[i];
    const extrair = (tag: string) => {
      const m = b.match(new RegExp(`<${tag}>([^<\\r\\n]+)`, "i"));
      return m ? m[1].trim() : "";
    };

    const rawData = extrair("DTPOSTED");
    const rawValor = extrair("TRNAMT");
    const memo = extrair("MEMO") || extrair("NAME") || "Transação importada";
    const num = normalizarValor(rawValor);
    if (num === 0) continue;

    // Em fatura de cartão, valores negativos ou positivos costumam ser despesas (exceto estornos/pagamentos)
    const tipo: "entrada" | "saida" = modoFaturaCartao
      ? num > 0 && memo.toLowerCase().includes("pagamento")
        ? "entrada"
        : "saida"
      : num < 0
      ? "saida"
      : "entrada";

    const valorAbs = Math.abs(num);
    const data = normalizarData(rawData);
    const dup = ehDuplicada(data, valorAbs, memo, existentes);

    resultados.push({
      idTemp: `ofx-${i}-${crypto.randomUUID().slice(0, 6)}`,
      data,
      descricao: memo,
      valor: valorAbs,
      tipo,
      categoriaId: sugerirCategoriaId(memo, tipo, categorias),
      duplicada: dup,
      selecionada: !dup,
    });
  }

  return resultados;
}

function splitLinhaCSV(linha: string, sep: string): string[] {
  const cols: string[] = [];
  let atual = "";
  let emAspas = false;

  for (let i = 0; i < linha.length; i++) {
    const ch = linha[i];
    if (ch === '"') {
      emAspas = !emAspas;
    } else if (ch === sep && !emAspas) {
      cols.push(atual.trim());
      atual = "";
    } else {
      atual += ch;
    }
  }
  cols.push(atual.trim());
  return cols;
}

export function parsearCSV(
  conteudo: string,
  modoFaturaCartao: boolean,
  categorias: Categoria[],
  existentes: Lancamento[]
): LinhaImportada[] {
  const linhas = conteudo
    .replace(/^\uFEFF/, "")
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l.length > 0);

  if (linhas.length < 2) return [];

  // Detectar separador (ponto-e-vírgula ou vírgula)
  const primeira = linhas[0];
  const sep =
    (primeira.match(/;/g)?.length ?? 0) >= (primeira.match(/,/g)?.length ?? 0)
      ? ";"
      : ",";

  const cabecalhos = splitLinhaCSV(primeira, sep).map((h) =>
    h
      .toLowerCase()
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
  );

  const idxData = cabecalhos.findIndex((h) =>
    ["data", "date", "dt", "vencimento", "dia"].some((k) => h.includes(k))
  );
  const idxDesc = cabecalhos.findIndex((h) =>
    ["desc", "title", "titulo", "estabelecimento", "historico", "lancamento", "nome", "memo"].some((k) =>
      h.includes(k)
    )
  );
  const idxValor = cabecalhos.findIndex((h) =>
    ["valor", "amount", "quantia", "total", "preco"].some((k) => h.includes(k))
  );

  const colData = idxData >= 0 ? idxData : 0;
  const colDesc = idxDesc >= 0 ? idxDesc : 1;
  const colValor = idxValor >= 0 ? idxValor : cabecalhos.length - 1;

  const resultados: LinhaImportada[] = [];

  for (let i = 1; i < linhas.length; i++) {
    const cols = splitLinhaCSV(linhas[i], sep);
    if (cols.length < 2) continue;

    const rawData = cols[colData] ?? "";
    const rawDesc = (cols[colDesc] ?? "Lançamento CSV").replace(/^"|"$/g, "");
    const rawValor = cols[colValor] ?? "0";

    const num = normalizarValor(rawValor);
    if (num === 0) continue;

    const tipo: "entrada" | "saida" = modoFaturaCartao
      ? num < 0 && rawDesc.toLowerCase().includes("pagamento")
        ? "entrada"
        : "saida"
      : num < 0
      ? "saida"
      : "entrada";

    const valorAbs = Math.abs(num);
    const data = normalizarData(rawData);
    const dup = ehDuplicada(data, valorAbs, rawDesc, existentes);

    resultados.push({
      idTemp: `csv-${i}-${crypto.randomUUID().slice(0, 6)}`,
      data,
      descricao: rawDesc,
      valor: valorAbs,
      tipo,
      categoriaId: sugerirCategoriaId(rawDesc, tipo, categorias),
      duplicada: dup,
      selecionada: !dup,
    });
  }

  return resultados;
}

export function exportarLancamentosCSV(
  lancamentos: Lancamento[],
  categoriasMap: Map<string, string>,
  membrosMap: Map<string, string>,
  contasMap: Map<string, string>,
  cartoesMap: Map<string, string>,
  nomeArquivo: string
) {
  const cabecalho = [
    "Data",
    "Competência",
    "Tipo",
    "Descrição",
    "Categoria",
    "Forma Pagamento",
    "Conta / Cartão",
    "Parcela",
    "Quem Lançou",
    "Valor (R$)",
  ];

  const linhas = lancamentos.map((l) => {
    const origemConta = l.lan_car_id
      ? cartoesMap.get(l.lan_car_id) ?? ""
      : l.lan_con_id
      ? contasMap.get(l.lan_con_id) ?? ""
      : "";
    const valorFormatado = Number(l.lan_valor).toFixed(2).replace(".", ",");
    const sinal = l.lan_tipo === "saida" ? `-${valorFormatado}` : valorFormatado;

    return [
      l.lan_data,
      l.lan_competencia,
      l.lan_tipo,
      `"${l.lan_descricao.replace(/"/g, '""')}"`,
      l.lan_cat_id ? categoriasMap.get(l.lan_cat_id) ?? "" : "",
      l.lan_forma_pagamento,
      origemConta,
      l.lan_parcela_total > 1 ? `${l.lan_parcela_atual}/${l.lan_parcela_total}` : "1/1",
      l.lan_usu_id ? membrosMap.get(l.lan_usu_id) ?? "" : "",
      sinal,
    ].join(";");
  });

  // BOM UTF-8 para abrir corretamente com acentos no Excel em PT-BR
  const csv = "\uFEFF" + [cabecalho.join(";"), ...linhas].join("\r\n");
  const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = nomeArquivo;
  a.click();
  URL.revokeObjectURL(url);
}
