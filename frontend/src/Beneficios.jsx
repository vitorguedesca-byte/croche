import { useCallback, useEffect, useId, useRef, useState } from "react";
import { HistoricoUsos, RegistrarUso } from "./HistoricoUsos.jsx";
import { api } from "./api.js";
import { Campo, campos, useDadosOperacao, useOperacao } from "./operacao.jsx";

const root = "/api/beneficios";
const tituloCartao = "Cartão de Benefícios";
const agoraFmt = value => new Date(value).toLocaleString("pt-BR", { timeZone: "America/Sao_Paulo" });
const tiposImagem = "image/png,image/jpeg,image/webp";

function Arte({ url, titulo, versao, className = "op-arte", silenciosa = false }) {
  const [data, setData] = useState(null);
  const [erro, setErro] = useState(false);
  useEffect(() => {
    setErro(false);
    setData(null);
    if (!url) return;
    const controller = new AbortController();
    let objectUrl;
    api.operacao("GET", url, null, { raw: true, signal: controller.signal }).then(res => res.blob()).then(blob => {
      if (controller.signal.aborted) return;
      objectUrl = URL.createObjectURL(blob);
      setData(objectUrl);
    }).catch(() => { if (!controller.signal.aborted) setErro(true); });
    return () => { controller.abort(); if (objectUrl) URL.revokeObjectURL(objectUrl); };
  }, [url, versao]);
  if (erro) return silenciosa ? null : <p role="status">Não foi possível mostrar a imagem do cartão.</p>;
  return data ? <img className={className} alt={titulo} src={data} onError={() => setErro(true)} /> : null;
}

function LogoParceiro({ parceiro, url, versao }) {
  const iniciais = parceiro.nome.trim().split(/\s+/).slice(0, 2).map(palavra => palavra[0]).join("").toUpperCase();
  return <span className="op-logo-parceiro" aria-hidden="true">
    <span>{iniciais}</span>
    {parceiro.logoMime && <Arte url={`${url}/parceiros/${parceiro.id}/logo`} titulo="" className="op-logo-parceiro-imagem" versao={versao} silenciosa />}
  </span>;
}

function FormParceiro({ parceiro, busy, salvar }) {
  return <form className="op-form" onSubmit={event => salvar(event, parceiro?.id)}>
    <Campo label="Nome do parceiro" name="nome" defaultValue={parceiro?.nome} maxLength={90} required />
    <Campo label="Logo do parceiro (PNG, JPEG ou WebP, até 2 MB)" name="logo" type="file" accept={tiposImagem} />
    {parceiro?.logoMime && <label className="op-check op-wide"><input type="checkbox" name="removerLogo" value="true" /> Remover logo atual</label>}
    <label className="op-wide">Desconto ou benefício<textarea name="beneficio" defaultValue={parceiro?.beneficio} maxLength={250} required /></label>
    <label className="op-wide">Condições de uso<textarea name="regras" defaultValue={parceiro?.regras} maxLength={500} /></label>
    <Campo label="Instagram (link)" name="instagram" type="url" defaultValue={parceiro?.instagram} maxLength={120} />
    <Campo label="Site" name="site" type="url" defaultValue={parceiro?.site} maxLength={250} />
    <Campo label="WhatsApp com código do país e DDD" name="whatsapp" type="tel" defaultValue={parceiro?.whatsapp} maxLength={25} />
    <label className="op-check"><input type="checkbox" name="ativo" defaultChecked={parceiro?.ativo ?? true} /> Disponível para alunas</label>
    <button className="btn" disabled={busy}>{parceiro ? "Salvar alterações" : "Cadastrar parceiro"}</button>
  </form>;
}

export function AdministrarBeneficios() {
  const { data, erro, carregando, recarregar } = useDadosOperacao(root);
  const { busy, executar, mensagem } = useOperacao(recarregar);
  const [versao, setVersao] = useState(0);
  const [versoesLogos, setVersoesLogos] = useState({});
  const salvar = async (event, id) => {
    const form = event.currentTarget;
    const dados = new FormData(form);
    dados.set("ativo", String(dados.get("ativo") === "on"));
    if (!dados.get("logo")?.size) dados.delete("logo");
    const ok = await executar(event, () => api.operacao(id ? "PUT" : "POST", `${root}/parceiros${id ? `/${id}` : ""}`, dados), "Parceiro salvo.");
    if (!ok) return;
    if (!id) { form.reset(); return; }
    if (dados.has("logo") || dados.has("removerLogo")) {
      setVersoesLogos(atuais => ({ ...atuais, [id]: (atuais[id] || 0) + 1 }));
      form.elements.logo.value = "";
      if (form.elements.removerLogo) form.elements.removerLogo.checked = false;
    }
  };
  return <div className="op-page">
    {mensagem}
    {erro && <p className="op-message" role="alert">{erro} <button className="btn btn-outline" onClick={recarregar}>Tentar novamente</button></p>}
    {carregando && !data && <p role="status">Carregando cartão e parceiros…</p>}
    {data && <>
      <section className="op-panel">
        <h2>{tituloCartao}</h2>
        {data.clube?.mime && <Arte url={`${root}/arte`} titulo="Arte cadastrada" versao={versao} />}
        <form className="op-form" onSubmit={async event => {
          const files = new FormData(event.currentTarget);
          if (await executar(event, () => api.operacao("POST", `${root}/arte`, files), "Arte salva.")) setVersao(n => n + 1);
        }}>
          <Campo label="Arte do cartão (PNG, JPEG ou WebP, até 2 MB)" name="arte" type="file" accept={tiposImagem} required />
          <p className="op-wide">O portal adiciona o nome de cada aluna ao cartão.</p>
          <button className="btn btn-outline" disabled={busy}>Enviar arte</button>
        </form>
        <form className="op-form" onSubmit={event => {
          const dados = campos(event);
          executar(event, () => api.operacao("PUT", root, { titulo: dados.titulo, ativo: dados.ativo === "on" }), "Cartão atualizado.");
        }}>
          <Campo label="Título do cartão" name="titulo" defaultValue={data.clube?.titulo || tituloCartao} required maxLength={90} />
          <label className="op-check"><input type="checkbox" name="ativo" defaultChecked={data.clube?.ativo} /> Liberar no portal das alunas</label>
          <button className="btn" disabled={busy}>Salvar cartão</button>
        </form>
      </section>
      <section className="op-panel">
        <h2>Parceiros e benefícios</h2>
        <details><summary>Cadastrar parceiro</summary><FormParceiro busy={busy} salvar={salvar} /></details>
        {!data.parceiros.length && <p>Nenhum parceiro cadastrado.</p>}
        <ul className="op-list">{data.parceiros.map(parceiro => <li key={parceiro.id} className="op-row op-parceiro">
          <div className="op-parceiro-cabecalho">
            <LogoParceiro parceiro={parceiro} url={root} versao={versoesLogos[parceiro.id]} />
            <div><strong>{parceiro.nome}</strong><p className="op-parceiro-texto">{parceiro.beneficio}</p></div>
          </div>
          <span className="op-parceiro-status">{parceiro.ativo ? "Ativo" : "Pausado"}</span>
          <details className="op-extra">
            <summary aria-label={`Editar ${parceiro.nome}`}>Editar parceiro</summary>
            <FormParceiro parceiro={parceiro} busy={busy} salvar={salvar} />
          </details>
        </li>)}</ul>
      </section>
      <HistoricoUsos url={root} admin />
    </>}
  </div>;
}

function NomeTitular({ nome, id }) {
  return <span className="pt-fidelity-owner" id={id}>
    <span>Titular</span>
    <strong>{nome}</strong>
  </span>;
}

/* Mensalidade vencida: o cartão continua na tela, apagado e sem abrir, com o
   motivo e o caminho para regularizar. */
function CartaoBloqueado({ url, titular, onRegularizar }) {
  return <section className="pt-fidelity pt-fidelity-bloqueado" aria-label={tituloCartao}>
    <div className="pt-fidelity-trigger">
      <span className="pt-fidelity-cover">
        <span className="pt-fidelity-peek">
          <span className="pt-fidelity-brand">Fios que Curam</span>
          <strong>{tituloCartao}</strong>
        </span>
        <Arte url={url + "/arte"} titulo="" className="pt-fidelity-preview-art" silenciosa />
        {titular && <NomeTitular nome={titular} />}
        <strong className="pt-fidelity-faixa">Cartão bloqueado por atraso na mensalidade</strong>
      </span>
    </div>
    <div className="pt-fidelity-regularizar">
      <p>Assim que o pagamento for confirmado, o cartão volta a valer.</p>
      <button type="button" className="btn" onClick={onRegularizar}>Regularizar mensalidade</button>
    </div>
  </section>;
}

export function CartaoBeneficios({ portalKey, titular, bloqueado = false, onRegularizar }) {
  const url = "/api/portal/" + encodeURIComponent(portalKey) + "/beneficios";
  const [aberto, setAberto] = useState(false);
  const painelId = useId();
  const tituloId = useId();
  const titularId = useId();
  const janela = useRef(null);

  function abrir() {
    if (!janela.current?.open) {
      janela.current?.showModal();
      setAberto(true);
    }
  }

  const fechar = useCallback(() => {
    janela.current?.close();
    setAberto(false);
  }, []);

  useEffect(() => {
    const ocultar = () => { if (document.hidden) fechar(); };
    const retornou = event => { if (event.persisted) fechar(); };
    document.addEventListener("visibilitychange", ocultar);
    window.addEventListener("pageshow", retornou);
    return () => {
      document.removeEventListener("visibilitychange", ocultar);
      window.removeEventListener("pageshow", retornou);
    };
  }, [fechar]);

  if (bloqueado) return <CartaoBloqueado url={url} titular={titular} onRegularizar={onRegularizar} />;
  return <section className="pt-fidelity" aria-label={tituloCartao}>
    <button className="pt-fidelity-trigger" type="button" aria-label="Abrir cartão de benefícios" aria-describedby={titular ? titularId : undefined} aria-haspopup="dialog" aria-expanded={aberto} aria-controls={painelId} onClick={abrir}>
      <span className="pt-fidelity-cover">
        <span className="pt-fidelity-peek">
          <span className="pt-fidelity-brand">Fios que Curam</span>
          <strong>{tituloCartao}</strong>
        </span>
        <Arte url={url + "/arte"} titulo="" className="pt-fidelity-preview-art" silenciosa />
        <span className="pt-fidelity-expand" aria-hidden="true" />
        {titular && <NomeTitular nome={titular} id={titularId} />}
      </span>
    </button>
    <dialog ref={janela} id={painelId} className="pt-fidelity-dialog" aria-labelledby={tituloId} onClose={() => { if (!janela.current?.open) setAberto(false); }}>
      <header className="pt-fidelity-bar">
        <h2 id={tituloId}>{tituloCartao}</h2>
        <button type="button" className="btn sec" onClick={fechar}>Fechar</button>
      </header>
      {aberto && <div className="pt-fidelity-panel"><CartaoAoVivo url={url} /></div>}
    </dialog>
  </section>;
}

function CartaoAoVivo({ url }) {
  const { data, erro, recarregar, carregando } = useDadosOperacao(url);
  const [revisao, registrar] = useState(0);
  const [expiradas, setExpiradas] = useState("");
  useEffect(() => {
    if (!data?.ativo) return;
    const timer = setTimeout(() => setExpiradas(data.conferidoEm), data.validadeEmSegundos * 1000);
    return () => clearTimeout(timer);
  }, [data]);
  const valido = data?.ativo && !carregando && !erro && expiradas !== data.conferidoEm;
  const validade = valido ? new Date(data.validade + "-15T12:00:00Z").toLocaleDateString("pt-BR", { month: "long", year: "numeric", timeZone: "America/Sao_Paulo" }) : "";
  return <>
    {carregando && <p role="status">Consultando matrícula…</p>}
    {!carregando && erro && <p role="alert">Não foi possível confirmar a matrícula. Tente atualizar novamente.</p>}
    {!carregando && !erro && data?.bloqueado && <p role="alert"><strong>Cartão bloqueado por atraso na mensalidade.</strong> Regularize a mensalidade para voltar a usar.</p>}
    {!carregando && !erro && !data?.ativo && !data?.bloqueado && <p role="status">Cartão indisponível para esta matrícula.</p>}
    {!carregando && data?.ativo && !valido && <p role="status">Consulta vencida. Atualize a validade para apresentar o cartão.</p>}
    {valido && <div className="op-cartao-ao-vivo">
      <div className="pt-fidelity-pass">
        <div className="pt-fidelity-face">
          {data.clube.mime ? <Arte url={url + "/arte"} titulo={data.clube.titulo} /> : <h3>{data.clube.titulo}</h3>}
          <NomeTitular nome={data.titular} />
        </div>
        <div className="pt-fidelity-status" aria-live="polite">
          <p className="op-validade"><strong>Válido em {validade}</strong></p>
          <small>Consulta em {agoraFmt(data.conferidoEm)}</small>
        </div>
      </div>
      <p className="op-muted">Apresente o cartão aberto no portal.</p>
    </div>}
    <div className="pt-fidelity-actions">
      <button type="button" className="btn" disabled={carregando} onClick={recarregar}>Atualizar validade</button>
    </div>
    {valido && !!data.parceiros.length && <section className="pt-fidelity-partners" aria-label="Benefícios dos parceiros">
      <h3>Onde usar</h3>
      <ul className="op-list">{data.parceiros.map(parceiro => <li className="op-row op-parceiro" key={parceiro.id}>
        <div className="op-parceiro-cabecalho">
          <LogoParceiro parceiro={parceiro} url={url} />
          <div>
            <h4>{parceiro.nome}</h4>
            <p className="op-parceiro-beneficio op-parceiro-texto">{parceiro.beneficio}</p>
          </div>
        </div>
        {parceiro.regras && <div className="op-extra op-parceiro-condicoes">
          <strong>Condições de uso</strong>
          <p className="op-parceiro-texto">{parceiro.regras}</p>
        </div>}
        {(parceiro.instagram || parceiro.site || parceiro.whatsapp) && <div className="op-extra op-actions">
          {parceiro.instagram && <a className="op-link" href={parceiro.instagram} target="_blank" rel="noreferrer">Instagram</a>}
          {parceiro.site && <a className="op-link" href={parceiro.site} target="_blank" rel="noreferrer">Site</a>}
          {parceiro.whatsapp && <a className="op-link" href={"https://wa.me/" + parceiro.whatsapp} target="_blank" rel="noreferrer">WhatsApp</a>}
        </div>}
        <RegistrarUso key={parceiro.consulta} url={url} parceiro={parceiro} conferidoEm={data.conferidoEm} aoRegistrar={() => registrar(n => n + 1)} />
      </li>)}</ul>
    </section>}
    {data && <HistoricoUsos url={url} revisao={revisao} />}
  </>;
}
