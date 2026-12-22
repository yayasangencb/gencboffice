import { FLYER_FONTS } from "@/components/flyer-canvas";

const RESET =
  "*{box-sizing:border-box;margin:0;padding:0}img{display:block;max-width:100%}div,span{border:0 solid}";

async function toDataUrl(url: string): Promise<string> {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`berkas ${res.status}`);
  const blob = await res.blob();
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result as string);
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(blob);
  });
}

let fontCss: Promise<string> | undefined;

/** Huruf ditanam ke gambar, karena SVG tidak bisa mengambil berkas dari luar. */
function embeddedFonts(): Promise<string> {
  fontCss ??= (async () => {
    const res = await fetch(FLYER_FONTS);
    if (!res.ok) throw new Error("huruf tidak bisa diunduh");
    // Google memecah huruf per aksara; bahasa Indonesia hanya butuh "latin".
    const latin = (await res.text()).split("/* ").filter((part) => part.startsWith("latin */"));
    const faces = await Promise.all(
      latin.map(async (part) => {
        const css = part.slice(part.indexOf("@font-face"));
        const url = /url\(([^)]+)\)/.exec(css)?.[1];
        return url ? css.replace(url, await toDataUrl(url)) : "";
      }),
    );
    return faces.join("\n");
  })().catch((e) => {
    fontCss = undefined;
    throw e;
  });
  return fontCss;
}

/**
 * Menggambar flayer lewat perender browser sendiri (SVG foreignObject), sehingga hasilnya sama
 * dengan pratinjau. html2canvas menghitung ulang letak huruf dan meleset untuk huruf ini.
 * Syarat: semua gaya di dalam `el` ditulis inline.
 */
export async function flyerToCanvas(
  el: HTMLElement,
  { width, height, scale = 2 }: { width: number; height: number; scale?: number },
): Promise<HTMLCanvasElement> {
  const clone = el.cloneNode(true) as HTMLElement;
  const [fonts] = await Promise.all([
    embeddedFonts(),
    ...[...clone.querySelectorAll("img")].map(async (img) => {
      img.setAttribute("src", await toDataUrl(img.src));
    }),
  ]);
  const html = new XMLSerializer().serializeToString(clone);
  const svg =
    `<svg xmlns="http://www.w3.org/2000/svg" width="${width * scale}" height="${height * scale}" viewBox="0 0 ${width} ${height}">` +
    `<foreignObject width="${width}" height="${height}"><div xmlns="http://www.w3.org/1999/xhtml">` +
    `<style>${RESET}${fonts}</style>${html}</div></foreignObject></svg>`;

  const image = new Image();
  image.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
  await image.decode();
  const canvas = document.createElement("canvas");
  canvas.width = width * scale;
  canvas.height = height * scale;
  const ctx = canvas.getContext("2d")!;
  // Safari baru memuat huruf dan foto tertanam setelah gambar pertama.
  ctx.drawImage(image, 0, 0);
  await new Promise((r) => setTimeout(r, 150));
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  ctx.drawImage(image, 0, 0);
  return canvas;
}
