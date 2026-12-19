import "./acompanhamento.css";
import { useState } from "react";
import { api } from "./api.js";
import { fmtDate, money } from "./helpers.js";

function Documento({ url, nome, children }) {
  const [erro, avisar] = useState("");
  const [busy, aguardar] = useState(false);
  async function baixar() {
    aguardar(true);
    avisar("");
    try {
      const res = await api.operacao("GET", url, null, { raw: true });
      const pdf = await res.blob();
      if (!pdf.type.startsWith("application/pdf") || !pdf.size) throw new Error("Não foi possível baixar o PDF.");
      const link = document.createElement("a");
      link.href = URL.createObjectURL(pdf);
      link.download = nome + ".pdf";
      document.body.append(link);
      link.click();
      link.remove();
      setTimeout(() => URL.revokeObjectURL(link.href), 60000);
    } catch (e) { avisar(e.message); }
    finally { aguardar(false); }
  }
  return <div className="doc-pdf">
    <button type="button" disabled={busy} onClick={baixar}>
      <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeLinecap="round" strokeWidth="2" aria-hidden="true"><path d="M12 3v12m-5-5 5 5 5-5M4 15v5h16v-5"/></svg>
      {busy ? "Gerando PDF…" : children}
    </button>
    {erro && <small role="alert">{erro}</small>}
  </div>;
}

export function Recibo({ fatura, portalKey }) {
  if (fatura.status !== "pago" || fatura.amountCents <= 0) return null;
  const base = portalKey ? "/api/portal/" + encodeURIComponent(portalKey) + "/mensalidades" : "/api/invoices";
  return <Documento url={base + "/" + fatura.id + "/recibo"} nome={"recibo-" + fatura.competencia + "-" + fatura.id}>Recibo PDF</Documento>;
}

export function Comprovantes({ fechamento }) {
  return fechamento.pagamentos?.map(p => <Documento key={p.id} url={"/api/aulas-ministradas/pagamentos/" + p.id + "/comprovante"} nome={"pagamento-" + p.dia + "-" + p.id}>
    Comprovante PDF · {fmtDate(p.dia)} · {money(-p.centavos / 100)}
  </Documento>);
}
