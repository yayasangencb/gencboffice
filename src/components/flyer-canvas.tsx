import {
  useLayoutEffect,
  useRef,
  type CSSProperties,
  type KeyboardEvent,
  type ReactNode,
} from "react";
import { Facebook, Instagram, MessageCircle, Youtube } from "lucide-react";
import markWhite from "@/assets/mark-white.png";
import { LOGO_URL, dayName, formatIdDate } from "@/lib/brand";
import { waNumber } from "@/lib/whatsapp";
import {
  BookScene,
  Brush,
  MeetingTable,
  MosqueScene,
  QrMark,
  VideoCall,
} from "@/components/poster-scenes";

export const FLYER_FONTS =
  "https://fonts.googleapis.com/css2?family=Archivo:wght@800&family=Barlow+Condensed:wght@600;700;800&family=Barlow:wght@500;600;700&display=swap";

export const FLYER_SIZES = {
  feed: { label: "Feed 4:5", width: 1080, height: 1350 },
  story: { label: "Story / Status WA 9:16", width: 1080, height: 1920 },
  // Perbandingan sisi kertas A (1 : √2), jadi pas untuk A4 maupun A3.
  poster: { label: "Poster cetak A3/A4", width: 1080, height: 1527 },
} as const;

export const FLYER_TEMPLATES = {
  meja: "Rapat offline",
  online: "Rapat online",
  islami: "Poster Islami",
  edukasi: "Poster edukasi",
  tanggal: "Tanggal besar",
  agenda: "Daftar agenda",
  foto: "Dengan foto",
} as const;

/** Poster rapat, tatap muka atau lewat panggilan video. */
export const isMeeting = (t: Flyer["template"]) => t === "meja" || t === "online";

/** Desain poster kegiatan: punya tema serta kontak dengan QR. */
export const isPoster = (t: Flyer["template"]) => t === "islami" || t === "edukasi";

export type Flyer = {
  template: keyof typeof FLYER_TEMPLATES;
  size: keyof typeof FLYER_SIZES;
  category: string;
  title: string;
  date: string;
  time: string;
  place: string;
  /** Satu butir per baris. */
  agenda: string;
  note: string;
  theme: string;
  contact: string;
  phone: string;
  /** Link pendaftaran atau link rapat online. Di poster kegiatan, bila kosong, QR membuka WhatsApp narahubung. */
  link: string;
  instagram: string;
  youtube: string;
  facebook: string;
  photo: string;
  /** Posisi vertikal foto, 0 (atas) sampai 100 (bawah). */
  photoY: number;
};

type TextKey = "category" | "title" | "time" | "place" | "note" | "theme";
type Props = {
  flyer: Flyer;
  /** Tidak diisi = versi bersih untuk diunduh, tanpa penanda edit. */
  onEdit?: (key: TextKey, value: string) => void;
  /** Bagian yang diedit lewat panel, bukan langsung di flayer. */
  onPick?: (key: "date" | "agenda" | "photo") => void;
};

const BLUE = "#002F7A";
const ORANGE = "#FF7A00";
const PAD = 72;
const display: CSSProperties = {
  fontFamily: "'Barlow Condensed', 'Arial Narrow', sans-serif",
  fontWeight: 800,
  textTransform: "uppercase",
  lineHeight: 0.94,
};
const body: CSSProperties = { fontFamily: "'Barlow', Arial, sans-serif", fontWeight: 600 };

export function FlyerCanvas(props: Props) {
  const { width, height } = FLYER_SIZES[props.flyer.size];
  const Template = {
    meja: MeetingTemplate,
    online: MeetingTemplate,
    islami: PosterTemplate,
    edukasi: PosterTemplate,
    tanggal: DateTemplate,
    agenda: AgendaTemplate,
    foto: PhotoTemplate,
  }[props.flyer.template];
  return (
    <div
      style={{
        position: "relative",
        width,
        height,
        overflow: "hidden",
        display: "flex",
        flexDirection: "column",
        backgroundColor: "#ffffff",
        color: BLUE,
        ...body,
      }}
    >
      <Template {...props} />
    </div>
  );
}

/** Poster rapat: meja rapat atau laptop, keterangan dalam kotak, media sosial di bilah bawah. */
function MeetingTemplate({ flyer, onEdit, onPick }: Props) {
  const online = flyer.template === "online";
  const joinUrl = online && flyer.link.trim() ? posterQr(flyer) : null;
  const Scene = online ? VideoCall : MeetingTable;
  const story = flyer.size === "story";
  const feed = flyer.size === "feed";
  const label: CSSProperties = { fontSize: 30, fontWeight: 500, marginBottom: 12 };
  const box: CSSProperties = {
    width: "fit-content",
    maxWidth: "100%",
    padding: "12px 20px",
    borderRadius: 10,
    border: "2px solid rgba(255,255,255,0.55)",
    backgroundColor: "rgba(0,27,74,0.55)",
    fontSize: 36,
    lineHeight: 1.2,
    fontWeight: 700,
  };
  const socials = [
    { Icon: Instagram, text: flyer.instagram.trim() },
    { Icon: Youtube, text: flyer.youtube.trim() },
    { Icon: Facebook, text: flyer.facebook.trim() },
    { Icon: MessageCircle, text: localPhone(flyer.phone) },
  ].filter((x) => x.text);
  return (
    <div
      style={{
        position: "relative",
        flex: 1,
        display: "flex",
        flexDirection: "column",
        padding: `${feed ? 176 : story ? 260 : 206}px ${PAD}px 52px`,
        color: "#ffffff",
        backgroundColor: "#00245E",
        backgroundImage:
          "radial-gradient(circle at 0% 28%, #4C8DFF 0%, #0B4BB3 32%, rgba(0,47,122,0) 72%), linear-gradient(180deg, #003A96 0%, #002F7A 55%, #00153D 100%)",
      }}
    >
      <Brush
        seed={7}
        width={620}
        color={ORANGE}
        style={{ right: -330, top: 10, transform: "rotate(-52deg)" }}
      />
      <Brush
        seed={23}
        width={560}
        color={ORANGE}
        style={{ left: -390, bottom: feed ? 300 : story ? 480 : 380, transform: "rotate(-16deg)" }}
      />
      <Brush
        seed={91}
        width={480}
        color={ORANGE}
        style={{ right: -270, bottom: -20, transform: "rotate(-38deg)" }}
      />
      <Scene
        style={{
          right: 0,
          width: story ? (online ? 600 : 660) : 555,
          bottom: (feed ? 112 : story ? 140 : 116) + (online ? (story ? 200 : 40) : 0),
        }}
      />

      <div
        style={{
          position: "absolute",
          left: 300,
          width: 480,
          top: 0,
          padding: "22px 0",
          display: "flex",
          justifyContent: "center",
          borderRadius: "0 0 24px 24px",
          backgroundColor: "#001B4A",
        }}
      >
        <Org />
      </div>

      <Text
        k="title"
        fit={{ max: story ? 150 : 128, height: story ? 470 : feed ? 250 : 380 }}
        {...{ flyer, onEdit }}
        style={{
          position: "relative",
          fontFamily: "'Archivo', Arial, sans-serif",
          fontWeight: 800,
          textTransform: "uppercase",
          lineHeight: 0.98,
          letterSpacing: "-0.02em",
          // Baris pertama putih, sisanya krem; 0.98em = tinggi satu baris.
          backgroundImage: "linear-gradient(180deg, #ffffff 0.98em, #FFDDB5 0.98em)",
          WebkitBackgroundClip: "text",
          backgroundClip: "text",
          WebkitTextFillColor: "transparent",
          caretColor: "#ffffff",
          textWrap: "balance",
        }}
      />
      <Text
        k="category"
        {...{ flyer, onEdit }}
        style={{ position: "relative", fontSize: 36, lineHeight: 1.2, marginTop: 18 }}
      />

      <div style={{ position: "relative", width: 500, marginTop: feed ? 36 : story ? 60 : 44 }}>
        <div style={label}>Hari/Tanggal:</div>
        <Pick onPick={onPick} field="date" style={box}>
          {dayName(flyer.date)}, {formatIdDate(flyer.date)}
        </Pick>
        {(onEdit || flyer.time.trim()) && (
          <Text
            k="time"
            {...{ flyer, onEdit }}
            style={{
              ...box,
              border: 0,
              padding: "12px 22px",
              marginTop: 12,
              color: BLUE,
              backgroundColor: "#FFE9D1",
            }}
          />
        )}
        {(onEdit || flyer.place.trim()) && (
          <>
            <div style={{ ...label, marginTop: feed ? 24 : 36 }}>
              {online ? "Platform:" : "Lokasi:"}
            </div>
            <Text k="place" {...{ flyer, onEdit }} style={box} />
          </>
        )}
        {joinUrl && (
          <div style={{ position: "absolute", right: 500 - (1080 - 2 * PAD), top: -30 }}>
            <div style={{ width: 200, marginLeft: "auto", borderRadius: 14, overflow: "hidden" }}>
              <QrMark value={joinUrl} size={200} />
            </div>
            <div style={{ marginTop: 10, fontSize: 26, lineHeight: 1.2, whiteSpace: "nowrap" }}>
              Pindai untuk bergabung
            </div>
          </div>
        )}
      </div>

      <div style={{ position: "relative", marginTop: "auto", width: feed || online ? 440 : 470 }}>
        {(onEdit || flyer.note.trim()) && (
          <>
            <div style={{ fontSize: 38, fontWeight: 700, color: "#FFB56B" }}>Ketentuan</div>
            <Text
              k="note"
              {...{ flyer, onEdit }}
              style={{ fontSize: 32, lineHeight: 1.28, marginTop: 10 }}
            />
          </>
        )}
      </div>
      {socials.length > 0 && (
        <div
          style={{
            position: "relative",
            marginTop: 36,
            padding: "14px 24px",
            display: "flex",
            flexWrap: "wrap",
            justifyContent: "center",
            gap: "8px 32px",
            borderRadius: 14,
            border: "2px solid rgba(255,255,255,0.6)",
            backgroundColor: "#001B4A",
            fontSize: 28,
          }}
        >
          {socials.map(({ Icon, text }, i) => (
            <div key={i} style={{ display: "flex", alignItems: "center" }}>
              <Icon size={32} style={{ marginRight: 10, flex: "none" }} />
              {text}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

/** Poster kegiatan: gambar besar di atas, seluruh keterangan di satu panel di bawahnya. */
function PosterTemplate({ flyer, onEdit, onPick }: Props) {
  const islami = flyer.template === "islami";
  const story = flyer.size === "story";
  const feed = flyer.size === "feed";
  const ink = islami ? "#ffffff" : BLUE;
  const target = posterQr(flyer);
  return (
    <>
      <div style={{ position: "relative", flex: 1, minHeight: 0, overflow: "hidden" }}>
        {islami ? <MosqueScene /> : <BookScene />}
        <div
          style={{
            position: "absolute",
            left: PAD,
            top: 0,
            padding: "34px 24px 24px",
            backgroundColor: "#ffffff",
          }}
        >
          <img src={LOGO_URL} alt="GEN-CB" style={{ width: 132, height: 132 }} />
        </div>
        <Text
          k="category"
          {...{ flyer, onEdit }}
          style={{
            position: "absolute",
            right: PAD,
            top: 52,
            maxWidth: 620,
            fontSize: 40,
            lineHeight: 1.15,
            fontWeight: 700,
            textAlign: "right",
            color: islami ? BLUE : "#ffffff",
          }}
        />
      </div>
      <div
        style={{
          backgroundColor: islami ? BLUE : "#ffffff",
          color: ink,
          padding: `${islami ? 8 : 48}px ${PAD}px 56px`,
        }}
      >
        <Text
          k="title"
          fit={{ max: story ? 176 : 148, height: story ? 500 : feed ? 270 : 400 }}
          {...{ flyer, onEdit }}
          style={{ ...display, color: ink, textWrap: "balance" }}
        />
        {(onEdit || flyer.theme.trim()) && (
          <Text
            k="theme"
            {...{ flyer, onEdit }}
            style={{ fontSize: feed ? 34 : 38, lineHeight: 1.28, marginTop: 24, maxWidth: 900 }}
          />
        )}
        <div style={{ display: "flex", alignItems: "flex-end", marginTop: feed ? 30 : 44 }}>
          <div style={{ flex: 1, minWidth: 0, paddingRight: target ? 36 : 0 }}>
            <Pick
              onPick={onPick}
              field="date"
              style={{
                ...display,
                fontSize: feed ? 72 : 88,
                color: islami ? "#FF9633" : "#C85400",
                marginBottom: 22,
              }}
            >
              <div>{dayName(flyer.date)}</div>
              <div>{formatIdDate(flyer.date)}</div>
            </Pick>
            {(["time", "place"] as const).map(
              (k) =>
                (onEdit || flyer[k].trim()) && (
                  <Text
                    key={k}
                    k={k}
                    {...{ flyer, onEdit }}
                    style={{ fontSize: 42, lineHeight: 1.25, fontWeight: 700 }}
                  />
                ),
            )}
            {(onEdit || flyer.note.trim()) && (
              <Text
                k="note"
                {...{ flyer, onEdit }}
                style={{ fontSize: 30, lineHeight: 1.3, marginTop: 18 }}
              />
            )}
          </div>
          {target && (
            <div style={{ width: 280 }}>
              {/* Di atas putih, tepi kosong QR tidak terlihat: geser supaya lurus dengan teksnya. */}
              <div style={{ marginLeft: islami ? 0 : -24 }}>
                <QrMark value={target} size={feed ? 190 : 216} />
              </div>
              <div style={{ fontSize: 28, lineHeight: 1.25, marginTop: 14, fontWeight: 700 }}>
                {flyer.link.trim() ? "Pindai untuk daftar" : "Pindai untuk chat WA"}
              </div>
              {waNumber(flyer.phone) && (
                <div style={{ fontSize: 28, lineHeight: 1.25 }}>
                  {flyer.contact.trim() && <div>{flyer.contact.trim()}</div>}
                  <div>{localPhone(flyer.phone)}</div>
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </>
  );
}

/** Tujuan QR di poster: link pendaftaran, atau chat WhatsApp narahubung. */
export function posterQr(f: Pick<Flyer, "link" | "phone">): string | null {
  const link = f.link.trim();
  if (link) return /^https?:\/\//i.test(link) ? link : `https://${link}`;
  const wa = waNumber(f.phone);
  return wa && `https://wa.me/${wa}`;
}

/** 0857-7220-2454: berkelompok empat supaya mudah disalin dari poster. */
const localPhone = (raw: string) =>
  (waNumber(raw) ?? "").replace(/^62/, "0").replace(/(\d{4})(?=\d)/g, "$1-");

/** Tanggal sebagai gambar utama: yang paling dicari orang saat flayer lewat di grup. */
function DateTemplate({ flyer, onEdit, onPick }: Props) {
  const { day, month, year } = dateParts(flyer.date);
  const story = flyer.size === "story";
  const number = story ? 780 : 620;
  // "September" lebih lebar dari sisa ruang di samping tanggal dua angka.
  const side = month.length > 8 && day.length > 1 ? 84 : 96;
  return (
    <>
      <div style={{ padding: `56px ${PAD}px 0`, ...between }}>
        <img src={LOGO_URL} alt="GEN-CB" style={{ width: 168, height: 168 }} />
        <Text
          k="category"
          {...{ flyer, onEdit }}
          style={{ fontSize: 38, textAlign: "right", maxWidth: 560 }}
        />
      </div>
      <Pick
        onPick={onPick}
        field="date"
        style={{
          flex: 1,
          padding: `0 ${PAD - 8}px`,
          ...between,
          ...(story && {
            flexDirection: "column",
            alignItems: "flex-start",
            justifyContent: "center",
          }),
        }}
      >
        <div style={{ ...display, fontSize: number, lineHeight: 0.8, color: ORANGE }}>{day}</div>
        {story ? (
          <div style={{ ...display, fontWeight: 700, fontSize: 112, lineHeight: 1, marginTop: 20 }}>
            <div style={{ color: ORANGE }}>{dayName(flyer.date)}</div>
            <div>
              {month} {year}
            </div>
          </div>
        ) : (
          <div
            style={{
              ...display,
              fontWeight: 700,
              fontSize: side,
              lineHeight: 1,
              textAlign: "right",
            }}
          >
            <div style={{ color: ORANGE }}>{dayName(flyer.date)}</div>
            <div>{month}</div>
            <div>{year}</div>
          </div>
        )}
      </Pick>
      <BluePanel minHeight={story ? 780 : 600}>
        <Text
          k="title"
          fit={{ max: story ? 190 : 150, height: story ? 400 : 290 }}
          {...{ flyer, onEdit }}
          style={{ ...display, color: "#ffffff" }}
        />
        <Facts {...{ flyer, onEdit }} />
      </BluePanel>
    </>
  );
}

function AgendaTemplate({ flyer, onEdit, onPick }: Props) {
  const story = flyer.size === "story";
  const items = agendaItems(flyer.agenda);
  const size = items.length > 6 ? 34 : items.length > 4 ? 40 : 48;
  return (
    <>
      <div style={{ position: "relative", backgroundColor: BLUE, color: "#ffffff", padding: PAD }}>
        <div style={{ ...between, marginBottom: story ? 90 : 48 }}>
          <Org />
          <Text k="category" {...{ flyer, onEdit }} style={{ fontSize: 34, textAlign: "right" }} />
        </div>
        <Text
          k="title"
          fit={{ max: story ? 180 : 140, height: story ? 380 : 270 }}
          {...{ flyer, onEdit }}
          style={display}
        />
        <Pick
          onPick={onPick}
          field="date"
          style={{ ...display, fontSize: 64, color: ORANGE, marginTop: 28, lineHeight: 1.05 }}
        >
          {dayName(flyer.date)}, {formatIdDate(flyer.date)}
        </Pick>
      </div>
      <Pick
        onPick={onPick}
        field="agenda"
        style={{ flex: 1, minHeight: 0, overflow: "hidden", padding: `44px ${PAD}px 0` }}
      >
        <div style={{ ...display, fontSize: 48, color: ORANGE, marginBottom: 12 }}>Agenda</div>
        {items.map((item, i) => (
          <div
            key={i}
            style={{
              display: "flex",
              fontSize: size,
              lineHeight: 1.2,
              padding: `${size * 0.34}px 0`,
              borderTop: i ? "2px solid #D5DDEA" : "none",
            }}
          >
            <span style={{ ...display, fontSize: size * 1.1, lineHeight: 1.09, width: 72 }}>
              {i + 1}
            </span>
            <span style={{ flex: 1 }}>{item}</span>
          </div>
        ))}
        {!items.length && onEdit && (
          <div style={{ fontSize: 40, opacity: 0.45 }}>Isi agenda di panel</div>
        )}
      </Pick>
      <div style={{ padding: `0 ${PAD}px ${PAD - 12}px` }}>
        <Facts {...{ flyer, onEdit }} />
      </div>
    </>
  );
}

function PhotoTemplate({ flyer, onEdit, onPick }: Props) {
  const { day, month } = dateParts(flyer.date);
  const story = flyer.size === "story";
  return (
    <>
      <Pick
        onPick={onPick}
        field="photo"
        style={{
          position: "relative",
          flex: 1,
          backgroundColor: "#0B4BB3",
          backgroundImage: flyer.photo ? `url("${flyer.photo}")` : undefined,
          backgroundSize: "cover",
          backgroundPosition: `50% ${flyer.photoY}%`,
        }}
      >
        {!flyer.photo && (
          <img
            src={markWhite}
            alt=""
            style={{
              position: "absolute",
              left: 300,
              top: story ? 300 : 120,
              width: 480,
              opacity: 0.3,
            }}
          />
        )}
        <div
          style={{
            position: "absolute",
            left: PAD,
            top: 0,
            width: 200,
            padding: "36px 0 26px",
            backgroundColor: "#ffffff",
            textAlign: "center",
          }}
        >
          <img src={LOGO_URL} alt="GEN-CB" style={{ width: 148, height: 148, margin: "0 auto" }} />
        </div>
      </Pick>
      <BluePanel minHeight={story ? 860 : 650}>
        <Pick
          onPick={onPick}
          field="date"
          style={{
            position: "absolute",
            right: PAD,
            top: -150,
            width: 230,
            padding: "18px 0 22px",
            backgroundColor: ORANGE,
            color: "#ffffff",
            textAlign: "center",
            ...display,
          }}
        >
          <div style={{ fontSize: 38, fontWeight: 700 }}>{dayName(flyer.date)}</div>
          <div style={{ fontSize: 170, lineHeight: 0.9 }}>{day}</div>
          <div style={{ fontSize: 44, fontWeight: 700 }}>{month}</div>
        </Pick>
        <Text
          k="category"
          {...{ flyer, onEdit }}
          style={{ fontSize: 36, color: "#ffffff", maxWidth: 640, marginBottom: 56 }}
        />
        <Text
          k="title"
          fit={{ max: story ? 180 : 140, height: story ? 380 : 270 }}
          {...{ flyer, onEdit }}
          style={{ ...display, color: "#ffffff" }}
        />
        <Facts {...{ flyer, onEdit }} />
      </BluePanel>
    </>
  );
}

const between: CSSProperties = {
  display: "flex",
  alignItems: "center",
  justifyContent: "space-between",
};

function BluePanel({ minHeight, children }: { minHeight: number; children: ReactNode }) {
  return (
    <div
      style={{
        position: "relative",
        minHeight,
        backgroundColor: BLUE,
        color: "#ffffff",
        padding: `${PAD - 8}px ${PAD}px ${PAD - 12}px`,
        display: "flex",
        flexDirection: "column",
      }}
    >
      {children}
    </div>
  );
}

function Org() {
  return (
    <div style={{ display: "flex", alignItems: "center" }}>
      <img src={markWhite} alt="" style={{ width: 92, height: 94, marginRight: 22 }} />
      <div style={{ fontSize: 30, lineHeight: 1.15, fontWeight: 700 }}>
        <div>Yayasan Generasi</div>
        <div>Cerdas Beraksi</div>
      </div>
    </div>
  );
}

/** Waktu, tempat, dan catatan; selalu menempel di bawah. */
function Facts({ flyer, onEdit }: Pick<Props, "flyer" | "onEdit">) {
  const fact = (label: string, k: "time" | "place") =>
    (onEdit || flyer[k].trim()) && (
      <div style={{ flex: k === "place" ? 1.35 : 1, paddingRight: 32 }}>
        <div style={{ fontSize: 28, color: ORANGE, marginBottom: 6 }}>{label}</div>
        <Text
          k={k}
          {...{ flyer, onEdit }}
          style={{ fontSize: 42, lineHeight: 1.15, fontWeight: 700 }}
        />
      </div>
    );
  return (
    <div style={{ marginTop: "auto", paddingTop: 36 }}>
      <div style={{ display: "flex" }}>
        {fact("Pukul", "time")}
        {fact("Tempat", "place")}
      </div>
      {(onEdit || flyer.note.trim()) && (
        <Text
          k="note"
          {...{ flyer, onEdit }}
          style={{ fontSize: 30, lineHeight: 1.3, marginTop: 28 }}
        />
      )}
    </div>
  );
}

const PLACEHOLDER: Record<TextKey, string> = {
  category: "Jenis acara",
  title: "Judul acara",
  time: "Waktu",
  place: "Tempat",
  note: "Catatan (opsional)",
  theme: "Tema kegiatan (opsional)",
};

/** Teks yang bisa diketik langsung di atas flayer. `fit` mengecilkan huruf sampai muat. */
function Text({
  k,
  flyer,
  onEdit,
  style,
  fit,
}: {
  k: TextKey;
  flyer: Flyer;
  onEdit?: Props["onEdit"];
  style?: CSSProperties;
  fit?: { max: number; height: number };
}) {
  const ref = useRef<HTMLDivElement>(null);
  const value = flyer[k];

  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    // Jangan menimpa teks yang sedang diketik, supaya kursor tidak melompat.
    if ((el.textContent ?? "").trimEnd() !== value.trimEnd()) el.textContent = value;
    if (!fit) return;
    const shrink = () => {
      let size = fit.max;
      el.style.fontSize = `${size}px`;
      while (size > 40 && (el.scrollHeight > fit.height || el.scrollWidth > el.clientWidth)) {
        size -= 4;
        el.style.fontSize = `${size}px`;
      }
    };
    shrink();
    let live = true;
    // Ukuran berubah setelah huruf Barlow selesai diunduh.
    document.fonts?.ready.then(() => live && shrink());
    return () => {
      live = false;
    };
  }, [value, fit?.max, fit?.height, flyer.template, fit]);

  const common: CSSProperties = {
    whiteSpace: "pre-wrap",
    // Kotak yang bisa diedit memotong kata panjang; judul harus mengecil, sama seperti di unduhan.
    ...(fit && { overflowWrap: "normal" }),
    ...style,
  };
  if (!onEdit) return <div ref={ref} style={common} />;
  return (
    <div
      ref={ref}
      role="textbox"
      aria-label={PLACEHOLDER[k]}
      data-placeholder={PLACEHOLDER[k]}
      className="flyer-edit"
      contentEditable="plaintext-only"
      suppressContentEditableWarning
      spellCheck={false}
      onInput={(e) => onEdit(k, (e.currentTarget.textContent ?? "").replace(/\n$/, ""))}
      onKeyDown={(e: KeyboardEvent<HTMLDivElement>) => {
        if (e.key === "Escape") e.currentTarget.blur();
      }}
      style={common}
    />
  );
}

function Pick({
  onPick,
  field,
  style,
  children,
}: {
  onPick?: Props["onPick"];
  field: "date" | "agenda" | "photo";
  style?: CSSProperties;
  children?: ReactNode;
}) {
  // Panel di samping sudah bisa dipakai lewat keyboard; klik di sini hanya jalan pintas.
  return (
    <div className={onPick && "flyer-pick"} onClick={onPick && (() => onPick(field))} style={style}>
      {children}
    </div>
  );
}

function dateParts(iso: string) {
  const [day = "", month = "", year = ""] = formatIdDate(iso ? `${iso}T00:00:00` : "").split(" ");
  return { day, month, year };
}

export const agendaItems = (text: string) =>
  text
    .split(/\r?\n/)
    .map((l) => l.replace(/^\s*(?:\d+[.)]|[-•*])\s*/, "").trim())
    .filter(Boolean);
