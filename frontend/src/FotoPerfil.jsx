import { useEffect, useState } from "react";
import { api } from "./api.js";
import "./foto-perfil.css";

export const enderecoFotoAluna = portalKey => `/api/portal/${encodeURIComponent(portalKey)}/perfil/foto`;
export const enderecoFotoEquipe = "/api/admin/perfil/foto";
const coresCroche = ["salvia", "argila", "areia", "azeitona", "rose", "musgo"];

const tamanhoMaximoEnvio = 2 * 1024 * 1024;
const ladoMaximo = 1024;

async function prepararFoto(arquivo) {
  if (arquivo.size > 25 * 1024 * 1024) throw new Error("Escolha uma foto de até 25 MB.");
  const formato = arquivo.type.toLowerCase();
  const compativel = ["image/jpeg", "image/png", "image/webp"].includes(formato);
  const erroFormato = "Não foi possível abrir essa foto. Tente uma imagem em JPEG, PNG ou WebP.";
  if (!compativel && !["image/heic", "image/heif"].includes(formato) &&
      (formato || !/\.(jpe?g|png|webp|heic|heif)$/i.test(arquivo.name))) throw new Error(erroFormato);

  const imagem = new Image();
  const origem = URL.createObjectURL(arquivo);
  try {
    imagem.src = origem;
    await imagem.decode().catch(() => { throw new Error(erroFormato); });
    const { naturalWidth: largura, naturalHeight: altura } = imagem;
    if (!largura || !altura) throw new Error(erroFormato);
    const escala = Math.min(1, ladoMaximo / Math.max(largura, altura));
    if (compativel && escala === 1 && arquivo.size < tamanhoMaximoEnvio) return arquivo;

    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(largura * escala));
    canvas.height = Math.max(1, Math.round(altura * escala));
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("Não foi possível preparar a foto. Tente uma imagem menor.");
    ctx.fillStyle = "#fff";
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(imagem, 0, 0, canvas.width, canvas.height);
    const foto = await new Promise(resolve => canvas.toBlob(resolve, "image/jpeg", 0.86));
    if (!foto || foto.size >= tamanhoMaximoEnvio) throw new Error("Não foi possível reduzir a foto. Tente uma imagem menor.");
    return new File([foto], "perfil.jpg", { type: foto.type });
  } finally {
    URL.revokeObjectURL(origem);
  }
}

export function useFotoPerfil(url) {
  const [imagem, setImagem] = useState(null);
  const [revisao, setRevisao] = useState(0);
  useEffect(() => {
    if (!url) return;
    const controller = new AbortController();
    let local;
    api.operacao("GET", url, null, { raw: true, signal: controller.signal }).then(res => res.blob()).then(blob => {
      if (controller.signal.aborted) return;
      local = URL.createObjectURL(blob);
      setImagem({ url, revisao, src: local });
    }).catch(() => {});
    return () => { controller.abort(); if (local) URL.revokeObjectURL(local); };
  }, [url, revisao]);
  return {
    foto: imagem && imagem.url === url && imagem.revisao === revisao ? imagem.src : null,
    recarregarFoto: () => setRevisao(n => n + 1),
  };
}

export function AvatarPerfil({ nome, foto, grande = false }) {
  const nomeExibido = (nome || "").trim().normalize("NFC");
  const inicial = nomeExibido.match(/\p{L}/u)?.[0]?.toLocaleUpperCase("pt-BR") || "F";
  const nomeNormalizado = nomeExibido.normalize("NFKD").replace(/\p{M}/gu, "").replace(/\s+/g, " ").toLocaleLowerCase("pt-BR");
  const indice = Array.from(nomeNormalizado).reduce((total, letra) => (total * 31 + letra.codePointAt(0)) >>> 0, 0) % coresCroche.length;
  return <span className={`avatar-perfil${grande ? " avatar-perfil-grande" : ""}`} data-cor={coresCroche[indice]} aria-hidden="true">
    <span>{inicial}</span>
    {foto && <img key={foto} src={foto} alt="" onError={event => { event.currentTarget.hidden = true; }} />}
  </span>;
}

export function AtalhoPerfil({ nome, foto, onAbrir }) {
  return <button className="atalho-foto-perfil" type="button" aria-label="Abrir meu perfil" onClick={onAbrir}>
    <AvatarPerfil nome={nome} foto={foto} />
  </button>;
}

export function EditarFotoPerfil({ url, foto, onMudou }) {
  const [busy, setBusy] = useState(false);
  const [mensagem, setMensagem] = useState("");

  const alterar = async arquivo => {
    setBusy(true);
    setMensagem(arquivo ? "Preparando foto…" : "Removendo foto…");
    try {
      if (arquivo) {
        const dados = new FormData();
        dados.set("foto", await prepararFoto(arquivo));
        setMensagem("Salvando foto…");
        await api.operacao("PUT", url, dados);
      } else {
        await api.operacao("DELETE", url);
      }
      onMudou();
      setMensagem(arquivo ? "Foto do perfil atualizada." : "Foto do perfil removida.");
    } catch (error) {
      setMensagem(error.message);
    } finally {
      setBusy(false);
    }
  };

  return <div className="editar-foto-perfil">
    <div className="editar-foto-acoes">
      <label className="btn sec editar-foto-entrada">
        {foto ? "Trocar foto" : "Adicionar foto"}
        <input type="file" accept="image/png,image/jpeg,image/webp,image/heic,image/heif,.heic,.heif" disabled={busy} onChange={event => {
          const arquivo = event.currentTarget.files?.[0];
          event.currentTarget.value = "";
          if (arquivo) alterar(arquivo);
        }} />
      </label>
      {foto && <button type="button" className="btn ghost" disabled={busy} onClick={() => alterar(null)}>Remover foto</button>}
    </div>
    {mensagem && <p role="status">{mensagem}</p>}
  </div>;
}
