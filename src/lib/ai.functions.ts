import { createServerFn } from "@tanstack/react-start";
import { generateText } from "ai";
import { z } from "zod";
import { requireMember } from "@/lib/require-member";

const Input = z.object({
  letterType: z.string().min(1),
  /** "tulis" = susun dari instruksi, "rapikan" = perbaiki isi yang sudah ada. */
  mode: z.enum(["tulis", "rapikan"]).default("tulis"),
  prompt: z.string().max(15000, "Instruksi terlalu panjang (maksimal 15.000 karakter)"),
  isi: z.string().max(30000, "Isi surat terlalu panjang untuk dirapikan AI").optional(),
  context: z
    .object({
      kepada: z.string().optional(),
      instansi: z.string().optional(),
      hari: z.string().optional(),
      tanggal_acara: z.string().optional(),
      jam: z.string().optional(),
      tempat: z.string().optional(),
    })
    .optional(),
});

export const generateLetterContent = createServerFn({ method: "POST" })
  .middleware([requireMember])
  .inputValidator((data: unknown) => Input.parse(data))
  .handler(async ({ data }) => {
    const key = process.env.LOVABLE_API_KEY;
    if (!key) throw new Error("LOVABLE_API_KEY tidak tersedia");
    const { createLovableAiGatewayProvider } = await import("./ai-gateway.server");
    const gateway = createLovableAiGatewayProvider(key);
    const model = gateway("google/gemini-3-flash-preview");

    const ctx = data.context ?? {};
    const ctxParts = [
      ctx.kepada && `Kepada: ${ctx.kepada}`,
      ctx.instansi && `Instansi: ${ctx.instansi}`,
      ctx.hari && `Hari: ${ctx.hari}`,
      ctx.tanggal_acara && `Tanggal acara: ${ctx.tanggal_acara}`,
      ctx.jam && `Jam: ${ctx.jam}`,
      ctx.tempat && `Tempat: ${ctx.tempat}`,
    ]
      .filter(Boolean)
      .join("\n");

    const system =
      "Anda adalah asisten penulis surat resmi Bahasa Indonesia untuk Yayasan Generasi Cerdas Beraksi (GEN-CB). " +
      "Tulis isi surat yang formal, sopan, jelas, dan langsung pakai. " +
      "Jangan mengarang nama, tanggal, jumlah, atau fakta yang tidak diberikan. " +
      "Jangan sertakan kop, nomor, perihal, alamat tujuan, salam pembuka ('Dengan hormat'), kalimat penutup, atau tanda tangan, karena semuanya sudah ada di template. " +
      "Format yang didukung: pisahkan paragraf dengan satu baris kosong; daftar bernomor diawali '1. '; poin rincian diawali '- '; " +
      "judul bagian (hanya untuk surat panjang) ditulis 'I. JUDUL HURUF KAPITAL'. Jangan gunakan markdown lain. " +
      "Balas HANYA teks isi surat, tanpa penjelasan.";

    const details = ctxParts ? `\n\nDetail:\n${ctxParts}` : "";
    const userPrompt =
      data.mode === "rapikan"
        ? `Jenis surat: ${data.letterType}\nRapikan ejaan, tata bahasa, dan susunan isi surat berikut tanpa mengubah maksud, fakta, atau menghilangkan butir apa pun.` +
          `${data.prompt.trim() ? `\nInstruksi tambahan: ${data.prompt}` : ""}${details}\n\nIsi surat:\n${data.isi ?? ""}`
        : `Jenis surat: ${data.letterType}\nPermintaan: ${data.prompt}${details}\n\nTuliskan isi surat. Sesuaikan panjangnya dengan permintaan; untuk permintaan singkat cukup 2-4 paragraf.`;

    const { text } = await generateText({ model, system, prompt: userPrompt });
    if (!text.trim()) throw new Error("AI tidak menghasilkan teks. Coba lagi.");
    return { text: text.trim() };
  });
