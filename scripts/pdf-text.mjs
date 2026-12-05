// Pembaca teks PDF untuk pengujian.
//
// pdf-lib menulis teks sebagai string heksadesimal di dalam content stream yang
// dikompres, sehingga mencari teks pada byte mentah selalu gagal. Helper ini
// meng-inflate tiap stream lalu mengurai operator Tj (hex maupun literal),
// supaya uji bisa memastikan isi laporan benar-benar tercetak — bukan sekadar
// berkasnya valid.
import zlib from "node:zlib";

export function pdfTextOf(buf) {
  const s = Buffer.from(buf).toString("latin1");
  const out = [];
  for (const m of s.matchAll(/stream\r?\n([\s\S]*?)endstream/g)) {
    const raw = Buffer.from(m[1], "latin1");
    let content = "";
    try {
      content = zlib.inflateSync(raw).toString("latin1");
    } catch {
      content = raw.toString("latin1");
    }
    if (!/\bTj\b|\bTJ\b/.test(content)) continue;
    for (const h of content.matchAll(/<([0-9A-Fa-f\s]+)>\s*Tj/g)) {
      out.push(Buffer.from(h[1].replace(/\s+/g, ""), "hex").toString("latin1"));
    }
    for (const lit of content.matchAll(/\(((?:\\.|[^\\()])*)\)\s*Tj/g)) {
      out.push(lit[1].replace(/\\([()\\])/g, "$1"));
    }
  }
  return out.join("\n");
}
