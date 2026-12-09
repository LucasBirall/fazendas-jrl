/*
 * Correção de valores da planilha semanal de pagamentos.
 * A coluna "VALOR" (índice 6 do CSV) é a fonte oficial do valor pago.
 * Nunca usar quantidade × $ UN como substituto automático.
 */
(function () {
  "use strict";

  function texto(v) {
    return String(v == null ? "" : v).replace(/\u00a0/g, " ").trim();
  }

  function numeroBR(v) {
    if (typeof v === "number") return Number.isFinite(v) ? v : 0;
    let s = texto(v).replace(/R\$/gi, "").replace(/\s/g, "");
    if (!s || s === "-" || s === "–") return 0;
    const negativo = s.includes("(") || s.includes("-");
    s = s.replace(/[()\-]/g, "");
    if (s.includes(",")) s = s.replace(/\./g, "").replace(/,/g, ".");
    const n = parseFloat(s);
    return Number.isFinite(n) ? (negativo ? -n : n) : 0;
  }

  function normalizarData(v) {
    const s = texto(v);
    const br = s.match(/^(\d{1,2})[\/-](\d{1,2})[\/-](\d{4})$/);
    if (br) return br[1].padStart(2, "0") + "/" + br[2].padStart(2, "0") + "/" + br[3];
    const iso = s.match(/^(\d{4})[\/-](\d{1,2})[\/-](\d{1,2})$/);
    if (iso) return iso[3].padStart(2, "0") + "/" + iso[2].padStart(2, "0") + "/" + iso[1];
    return "";
  }

  window.extrairPagamentosDeLinhasCorrigido = function (rows) {
    if (!Array.isArray(rows)) return [];

    const resultado = [];
    const vistos = new Set();

    for (const r of rows) {
      if (!Array.isArray(r) || r.length < 7) continue;

      const data = normalizarData(r[0]);
      if (!data) continue;

      const fazenda = texto(r[1]);
      if (!fazenda) continue;

      const qtd = numeroBR(r[3]) || 1;
      const tipoTexto = texto(r[4]);
      const atividade = texto(r[5]);

      // Índice 6 = coluna VALOR da planilha exportada.
      const valorPago = numeroBR(r[6]);
      if (!valorPago) continue;

      const colaborador = texto(r[7]) || texto(r[12]) || atividade || "Sem nome informado";
      const unitario = numeroBR(r[10]);

      let tipo = tipoTexto;
      if (/^1/.test(tipoTexto) || /DIARIA/i.test(tipoTexto)) tipo = "1 - DIÁRIA";
      else if (/^2/.test(tipoTexto) || /HORA/i.test(tipoTexto)) tipo = "2 - HORA EXTRA";
      else if (/^3/.test(tipoTexto) || /PRODU/i.test(tipoTexto) || /PES/i.test(tipoTexto) || /HECT/i.test(tipoTexto) || /CARREIR/i.test(tipoTexto)) tipo = "3 - PRODUÇÃO / EMP.";
      else if (/^4/.test(tipoTexto) || /DESCONT/i.test(tipoTexto)) tipo = "4 - DESCONTO";

      const talhao = texto(r[2]) || "-";
      const chave = [data, colaborador, fazenda, talhao, tipo, qtd, valorPago].join("|");
      if (vistos.has(chave)) continue;
      vistos.add(chave);

      resultado.push({
        data,
        fazenda,
        talhao,
        qtd,
        tipo,
        atividade,
        colaborador,
        unitario,
        valor: tipo.startsWith("4") ? -Math.abs(valorPago) : valorPago,
        valorColaborador: numeroBR(r[8]),
        cultivo: texto(r[11]) || "-",
        obs: texto(r[11]) || "",
        categoria: texto(r[12]) || "",
        codigo: texto(r[13]) || ""
      });
    }

    return resultado;
  };

  window.aplicarCorrecaoPagamentoAtual = function () {
    if (!window.DB || !Array.isArray(DB.pagamentosIndividuais)) return;

    const titulo = document.getElementById("dia-selecionado-titulo")?.textContent || "";
    const dataSelecionada = /^\d{2}\/\d{2}\/\d{4}$/.test(titulo) ? titulo : null;

    let linhas = DB.pagamentosIndividuais;
    if (dataSelecionada) linhas = linhas.filter(p => p.data === dataSelecionada);

    const total = linhas.reduce((s, p) => s + (p.tipo && p.tipo.startsWith("4") ? -Math.abs(p.valor || 0) : (p.valor || 0)), 0);

    const caixa = document.getElementById("dia-kpi-caixa");
    if (caixa) caixa.textContent = total.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });

    const qtd = document.getElementById("dia-kpi-regs");
    if (qtd) qtd.textContent = linhas.length.toLocaleString("pt-BR");

    document.querySelectorAll("#calendario-grid button").forEach(btn => {
      const data = (btn.textContent || "").match(/\d{2}\/\d{2}\/\d{4}/)?.[0];
      if (!data) return;

      const soma = DB.pagamentosIndividuais
        .filter(p => p.data === data)
        .reduce((s, p) => s + (p.tipo && p.tipo.startsWith("4") ? -Math.abs(p.valor || 0) : (p.valor || 0)), 0);

      const elementos = Array.from(btn.querySelectorAll("div"));
      const elementoValor = elementos.find(el => /^R\$/i.test(el.textContent.trim()));
      if (elementoValor) {
        elementoValor.textContent = soma.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
      }
    });
  };

  window.addEventListener("DOMContentLoaded", () => {
    setTimeout(window.aplicarCorrecaoPagamentoAtual, 1200);
    setTimeout(window.aplicarCorrecaoPagamentoAtual, 4000);

    const alvo = document.getElementById("tab-financeiro") || document.body;
    let timer = null;
    const observer = new MutationObserver(() => {
      clearTimeout(timer);
      timer = setTimeout(window.aplicarCorrecaoPagamentoAtual, 150);
    });
    observer.observe(alvo, { childList: true, subtree: true, characterData: true });
  });
})();
