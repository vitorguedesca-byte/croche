const utc = d => d.toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, "");
const escapar = valor => String(valor || "").replace(/\\/g, "\\\\").replace(/\r\n|\r|\n/g,"\\n").replace(/[,;]/g, m => "\\" + m);
const dobrar = linha => {
  let atual = "", partes = [];
  const encoder = new TextEncoder();
  for (const c of linha) {
    if (encoder.encode(atual + c).length > 75) { partes.push(atual); atual = " "; }
    atual += c;
  }
  return [...partes, atual].join("\r\n");
};

export function eventoAula(b, minutos = 120, agora = new Date()) {
  const inicio = new Date(b.date + "T" + b.time.slice(0,5) + ":00-03:00");
  return ["BEGIN:VCALENDAR","VERSION:2.0","PRODID:-//Fios que Curam//Aulas//PT-BR",
    "BEGIN:VEVENT","UID:aula-" + b.id + "@fiosquecuram.com.br","DTSTAMP:" + utc(agora),
    "DTSTART:" + utc(inicio),"DTEND:" + utc(new Date(+inicio + minutos * 60000)),
    "SUMMARY:Aula de crochê · Fios que Curam","LOCATION:" + escapar(b.unit),
    "DESCRIPTION:Confira alterações e remarcações no portal da aluna.",
    "END:VEVENT","END:VCALENDAR",""].map(dobrar).join("\r\n");
}

export function baixarAula(b, minutos) {
  const link = document.createElement("a");
  link.href = URL.createObjectURL(new Blob([eventoAula(b, minutos || 120)], { type:"text/calendar;charset=utf-8" }));
  link.download = "aula-" + b.date + ".ics";
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(link.href), 60000);
}
