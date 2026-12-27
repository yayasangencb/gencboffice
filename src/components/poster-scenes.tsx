import type { CSSProperties } from "react";
import { Mic, PhoneOff, Video } from "lucide-react";
import QRCode from "qrcode";

// Digambar dengan bentuk SVG biasa supaya tetap tajam saat dicetak A3 dan ikut terunduh.
const BLUE = "#002F7A";

// Gambar utuh menempel di bawah; langit dan tanah meluber keluar viewBox sampai ke tepi.
const fill: CSSProperties = {
  position: "absolute",
  inset: 0,
  width: "100%",
  height: "100%",
  overflow: "visible",
};

/** Kubah bawang dengan bulan sabit di puncaknya. */
function Dome({ x, y, r }: { x: number; y: number; r: number }) {
  const top = y - r * 1.55;
  const m = r * 0.13;
  return (
    <>
      <path
        d={`M${x - r * 0.92} ${y}C${x - r * 1.35} ${y - r * 0.75} ${x - r * 0.4} ${y - r * 1.1} ${x} ${top}C${x + r * 0.4} ${y - r * 1.1} ${x + r * 1.35} ${y - r * 0.75} ${x + r * 0.92} ${y}Z`}
      />
      <rect x={x - r * 0.025} y={top - r * 0.24} width={r * 0.05} height={r * 0.3} />
      <path
        d={`M${x + m * 0.6} ${top - r * 0.24 - m * 1.7}A${m} ${m} 0 1 0 ${x + m * 0.95} ${top - r * 0.24 - m * 0.35}A${m * 0.85} ${m * 0.85} 0 1 1 ${x + m * 0.6} ${top - r * 0.24 - m * 1.7}Z`}
      />
    </>
  );
}

function Minaret({ x, top, w }: { x: number; top: number; w: number }) {
  const h = w / 2;
  return (
    <>
      <path d={`M${x - h} ${top}L${x} ${top - w * 1.9}L${x + h} ${top}Z`} />
      <rect x={x - h * 0.75} y={top} width={w * 0.75} height={w * 1.3} />
      <rect x={x - w * 0.8} y={top + w * 1.3} width={w * 1.6} height={w * 0.22} />
      <rect x={x - h} y={top + w * 1.5} width={w} height={1000} />
    </>
  );
}

/** Pintu dan jendela lengkung runcing. */
const arch = (x: number, y: number, w: number, h: number) =>
  `M${x - w / 2} ${y}V${y - h * 0.6}Q${x - w / 2} ${y - h * 0.82} ${x} ${y - h}Q${x + w / 2} ${y - h * 0.82} ${x + w / 2} ${y - h * 0.6}V${y}Z`;

/** Bintang segi delapan: dua persegi yang diputar 45 derajat. */
function Star({ x, y, r }: { x: number; y: number; r: number }) {
  const s = r * Math.SQRT1_2;
  return (
    <g transform={`translate(${x} ${y})`}>
      <rect x={-s} y={-s} width={2 * s} height={2 * s} />
      <rect x={-s} y={-s} width={2 * s} height={2 * s} transform="rotate(45)" />
    </g>
  );
}

/** Masjid saat matahari terbit; bangunan terdepan menyatu dengan panel biru di bawahnya. */
export function MosqueScene() {
  const stars: [number, number][] = [];
  for (let row = 0; row < 12; row++) {
    for (let col = 0; col < 19; col++) stars.push([col * 126 - 594, row * 126 - 420]);
  }
  return (
    <svg viewBox="0 60 1080 750" preserveAspectRatio="xMidYMax meet" style={fill}>
      <defs>
        <linearGradient id="poster-sky" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#FF7A00" />
          <stop offset="1" stopColor="#FFC57F" />
        </linearGradient>
      </defs>
      <rect x={-700} y={-900} width={2480} height={901} fill="#FF7A00" />
      <rect x={-700} width={2480} height={900} fill="url(#poster-sky)" />
      <g fill="none" stroke="#FFFFFF" strokeWidth={2.5} opacity={0.26}>
        {stars.map(([x, y]) => (
          <Star key={`${x},${y}`} x={x} y={y} r={63} />
        ))}
      </g>
      <circle cx={540} cy={520} r={330} fill="#FFE2BD" />

      <g fill="#F58A2C">
        <Dome x={120} y={690} r={78} />
        <Dome x={960} y={690} r={78} />
        <Minaret x={26} top={560} w={30} />
        <Minaret x={1054} top={560} w={30} />
        <Dome x={-250} y={690} r={104} />
        <Dome x={1330} y={690} r={104} />
        <Minaret x={-110} top={500} w={34} />
        <Minaret x={1190} top={500} w={34} />
        <rect x={-700} y={688} width={2480} height={300} />
      </g>
      <g fill="#2A62BF">
        <Minaret x={232} top={345} w={44} />
        <Minaret x={848} top={345} w={44} />
        <Dome x={348} y={650} r={72} />
        <Dome x={732} y={650} r={72} />
        <rect x={262} y={648} width={556} height={300} />
      </g>
      <g fill={BLUE}>
        <Dome x={540} y={590} r={172} />
        <rect x={394} y={588} width={292} height={36} />
        <rect x={356} y={622} width={368} height={300} />
        <Minaret x={104} top={500} w={52} />
        <Minaret x={976} top={500} w={52} />
        <rect x={-700} y={776} width={2480} height={130} />
      </g>
      <g fill="#FFB866">
        <path d={arch(540, 776, 84, 122)} />
        <path d={arch(436, 758, 44, 78)} />
        <path d={arch(644, 758, 44, 78)} />
      </g>
      <g fill={BLUE}>
        <rect x={538} y={650} width={4} height={130} />
      </g>
    </svg>
  );
}

/** Buku terbuka dengan matahari terbit dari lipatannya. */
export function BookScene() {
  const rays = Array.from({ length: 13 }, (_, i) => {
    const a = Math.PI + ((i + 0.25) * Math.PI) / 13;
    const b = Math.PI + ((i + 0.75) * Math.PI) / 13;
    const p = (t: number) => `${540 + 1900 * Math.cos(t)} ${690 + 1900 * Math.sin(t)}`;
    return `M540 690L${p(a)}L${p(b)}Z`;
  });
  const page = (dy: number) =>
    `M540 ${650 + dy}C450 ${560 + dy} 250 ${540 + dy} 90 ${590 + dy}V${790 + dy}C250 ${742 + dy} 450 ${760 + dy} 540 ${850 + dy}Z`;
  const line = (i: number) => {
    const y = 622 + i * 38;
    return `M160 ${y}C280 ${y - 22} 400 ${y - 8} 476 ${y + 36}`;
  };
  const half = (
    <>
      <path d={page(34)} fill={BLUE} />
      <path d={page(18)} fill="#B9CBEA" />
      <path d={page(9)} fill="#DCE6F6" />
      <path d={page(0)} fill="#FFFFFF" />
      <g fill="none" stroke="#9DB6DF" strokeWidth={9} strokeLinecap="round">
        {[0, 1, 2, 3].map((i) => (
          <path key={i} d={line(i)} />
        ))}
      </g>
    </>
  );
  return (
    <svg viewBox="0 200 1080 720" preserveAspectRatio="xMidYMax meet" style={fill}>
      <rect x={-700} y={-900} width={2480} height={1900} fill="#0B4BB3" />
      <g fill="#1C5DC9">
        {rays.map((d) => (
          <path key={d} d={d} />
        ))}
      </g>
      <circle cx={540} cy={600} r={300} fill="#FF7A00" />
      <circle cx={540} cy={600} r={222} fill="#FF9633" />
      <circle cx={540} cy={600} r={144} fill="#FFBE7A" />
      <ellipse cx={540} cy={1160} rx={1700} ry={400} fill="#083A8C" />
      <ellipse cx={540} cy={858} rx={500} ry={34} fill="#062E72" />
      {half}
      <g transform="translate(1080 0) scale(-1 1)">
        {half}
        <path d={page(0)} fill={BLUE} opacity={0.07} />
      </g>
    </svg>
  );
}

/** QR sebagai satu bentuk SVG, tanpa menunggu gambar dibuat. null bila isinya terlalu panjang. */
export function QrMark({ value, size }: { value: string; size: number }) {
  let qr;
  try {
    qr = QRCode.create(value, { errorCorrectionLevel: "M" }).modules;
  } catch {
    return null;
  }
  const n = qr.size;
  let d = "";
  for (let y = 0; y < n; y++) {
    for (let x = 0; x < n; x++) if (qr.data[y * n + x]) d += `M${x} ${y}h1v1h-1z`;
  }
  // Tepi putih 4 kotak adalah syarat QR agar mudah dipindai.
  return (
    <svg
      viewBox={`-4 -4 ${n + 8} ${n + 8}`}
      width={size}
      height={size}
      shapeRendering="crispEdges"
      style={{ display: "block", flex: "none", backgroundColor: "#ffffff" }}
    >
      <path d={d} fill="#000000" />
    </svg>
  );
}

/** Kursi kantor dari atas, menghadap ke bawah (ke arah meja). Titik 0,0 di tepi depan dudukan. */
function Chair({ x, y, turn = 0 }: { x: number; y: number; turn?: number }) {
  return (
    <g transform={`translate(${x} ${y}) rotate(${turn})`}>
      <g fill="#B8C3D6">
        <rect x={-88} y={-104} width={10} height={96} rx={5} />
        <rect x={78} y={-104} width={10} height={96} rx={5} />
      </g>
      <rect x={-96} y={-92} width={22} height={74} rx={11} fill="#0A101C" />
      <rect x={74} y={-92} width={22} height={74} rx={11} fill="#0A101C" />
      <rect x={-68} y={-122} width={136} height={140} rx={20} fill="url(#meet-seat)" />
      <path d="M-44 -96C-46 -60 -46 -30 -42 6M44 -96C46 -60 46 -30 42 6" {...seam} />
      <path
        d="M-84 -112C-88 -146 -76 -164 -52 -168C-18 -174 18 -174 52 -168C76 -164 88 -146 84 -112C52 -124 -52 -124 -84 -112Z"
        fill="url(#meet-back)"
      />
      <path d="M-66 -152C-24 -162 24 -162 66 -152" {...seam} stroke="#7C8AA3" />
    </g>
  );
}

const seam = { fill: "none", stroke: "#46536A", strokeWidth: 3, strokeLinecap: "round" } as const;

function Paper({ x, y, w, h }: { x: number; y: number; w: number; h: number }) {
  return (
    <>
      <rect x={x + 6} y={y + 8} width={w} height={h} fill="#000814" opacity={0.45} />
      <rect x={x} y={y} width={w} height={h} fill="url(#meet-paper)" />
    </>
  );
}

type Look = "peci" | "hijab" | "rambut" | "headset";

/** Peserta di layar, dari dada ke atas. Titik 0,0 di dagu. */
function Person({
  look,
  skin,
  wear,
  accent,
}: Record<"skin" | "wear" | "accent", string> & { look: Look }) {
  const hijab = look === "hijab";
  return (
    <>
      <path d="M-66 74C-64 30 -44 18 -16 14H16C44 18 64 30 66 74Z" fill={wear} />
      {hijab ? (
        <path
          d="M0 -68C-34 -68 -42 -42 -40 -16C-39 6 -46 22 -50 34C-26 50 26 50 50 34C46 22 39 6 40 -16C42 -42 34 -68 0 -68Z"
          fill={accent}
        />
      ) : (
        <path d="M-13 -10H13V16C8 26 -8 26 -13 16Z" fill={skin} />
      )}
      <ellipse cx={0} cy={-24} rx={26} ry={hijab ? 29 : 31} fill={skin} />
      {look === "peci" && (
        <path
          d="M-28 -32L-24 -64C-10 -69 10 -69 24 -64L28 -32C12 -39 -12 -39 -28 -32Z"
          fill={accent}
        />
      )}
      {(look === "rambut" || look === "headset") && (
        <path
          d="M-28 -22C-32 -54 -16 -63 2 -62C22 -62 32 -48 28 -22C24 -34 20 -40 12 -43C-2 -38 -18 -40 -22 -36C-26 -32 -26 -28 -28 -22Z"
          fill={accent}
        />
      )}
      {look === "headset" && (
        <>
          <path d="M-31 -22C-34 -80 34 -80 31 -22" fill="none" stroke="#FF7A00" strokeWidth={6} />
          <rect x={-37} y={-30} width={12} height={24} rx={6} fill="#FF7A00" />
          <rect x={25} y={-30} width={12} height={24} rx={6} fill="#FF7A00" />
        </>
      )}
    </>
  );
}

const CALLERS: { look: Look; bg: string; skin: string; wear: string; accent: string }[] = [
  { look: "peci", bg: "#FFDDB5", skin: "#C98A5E", wear: "#0B4BB3", accent: "#101A2E" },
  { look: "hijab", bg: "#2A62BF", skin: "#E3AF86", wear: "#FFB866", accent: "#FFE9D1" },
  { look: "headset", bg: "#C9D8F2", skin: "#D79B6E", wear: "#002F7A", accent: "#2B1D16" },
  { look: "hijab", bg: "#FFB866", skin: "#D79B6E", wear: "#083A8C", accent: "#0B4BB3" },
  { look: "rambut", bg: "#DCE6F6", skin: "#B97A50", wear: "#FF7A00", accent: "#1D1512" },
  { look: "peci", bg: "#4C7FD6", skin: "#E3AF86", wear: "#FFFFFF", accent: "#101A2E" },
];

/** Laptop dengan panggilan video; sisi kanannya terpotong tepi poster. */
export function VideoCall({ style }: { style?: CSSProperties }) {
  return (
    <svg viewBox="0 0 555 440" style={{ position: "absolute", overflow: "hidden", ...style }}>
      <defs>
        <linearGradient id="call-base" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#CBD5E6" />
          <stop offset="1" stopColor="#7C8AA3" />
        </linearGradient>
        <clipPath id="call-tile">
          <rect width={170} height={142} rx={12} />
        </clipPath>
      </defs>
      <rect x={48} y={6} width={582} height={398} rx={24} fill="#7C8AA3" />
      <rect x={51} y={9} width={576} height={398} rx={22} fill="#0A101C" />
      <rect x={64} y={24} width={550} height={366} rx={8} fill="#142036" />
      {CALLERS.map(({ bg, ...person }, i) => (
        <g key={i} transform={`translate(${74 + (i % 3) * 180} ${34 + Math.floor(i / 3) * 152})`}>
          <g clipPath="url(#call-tile)">
            <rect width={170} height={142} fill={bg} />
            <g transform="translate(85 88)">
              <Person {...person} />
            </g>
          </g>
          {/* Bingkai jingga: peserta yang sedang berbicara. */}
          {i === 1 && (
            <rect
              x={-1}
              y={-1}
              width={172}
              height={144}
              rx={13}
              fill="none"
              stroke="#FF7A00"
              strokeWidth={6}
            />
          )}
        </g>
      ))}
      {[Mic, Video, PhoneOff].map((Icon, i) => (
        <g key={i} transform={`translate(${285 + i * 54} 362)`}>
          <circle r={20} fill={i === 2 ? "#E5383B" : "#33425E"} />
          <Icon x={-11} y={-11} size={22} color="#ffffff" />
        </g>
      ))}
      <path
        d="M4 406H674V414C674 428 664 434 650 434H28C14 434 4 428 4 414Z"
        fill="url(#call-base)"
      />
      <path d="M284 406H394C394 414 388 418 380 418H298C290 418 284 414 284 406Z" fill="#5F6D87" />
    </svg>
  );
}

/** Meja rapat dari atas; sisi kanannya terpotong tepi poster. */
export function MeetingTable({ style }: { style?: CSSProperties }) {
  const grain = Array.from({ length: 15 }, (_, i) => {
    const y = 214 + i * 22;
    const bend = ((i * 37) % 17) - 8;
    return `M170 ${y}C320 ${y + bend} 460 ${y - bend} 700 ${y + bend / 2}`;
  });
  return (
    <svg viewBox="0 0 700 750" style={{ position: "absolute", ...style }}>
      <defs>
        <linearGradient id="meet-seat" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#3A465B" />
          <stop offset="1" stopColor="#111827" />
        </linearGradient>
        <linearGradient id="meet-back" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#46536B" />
          <stop offset="1" stopColor="#0B111D" />
        </linearGradient>
        <linearGradient id="meet-wood" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#5A6780" />
          <stop offset="1" stopColor="#252E3F" />
        </linearGradient>
        <linearGradient id="meet-paper" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#FFFFFF" />
          <stop offset="1" stopColor="#C9D3E3" />
        </linearGradient>
      </defs>
      <g fill="#000B24" opacity={0.35}>
        <rect x={184} y={214} width={700} height={362} />
        <rect x={234} y={30} width={190} height={190} rx={40} />
        <rect x={502} y={30} width={190} height={190} rx={40} />
        <rect x={234} y={580} width={190} height={190} rx={40} />
        <rect x={502} y={580} width={190} height={190} rx={40} />
        <rect x={14} y={312} width={180} height={190} rx={40} />
      </g>
      <Chair x={316} y={200} />
      <Chair x={584} y={200} />
      <Chair x={316} y={550} turn={180} />
      <Chair x={584} y={550} turn={180} />
      <Chair x={180} y={375} turn={-90} />
      <rect x={168} y={538} width={700} height={16} fill="#121927" />
      <rect x={168} y={196} width={700} height={344} fill="url(#meet-wood)" />
      <g fill="none" stroke="#1B2433" strokeWidth={2} opacity={0.5}>
        {grain.map((d) => (
          <path key={d} d={d} />
        ))}
      </g>
      <path d="M168 197H868" stroke="#8D9AB3" strokeWidth={3} />
      <Paper x={276} y={212} w={80} h={106} />
      <Paper x={544} y={212} w={80} h={106} />
      <Paper x={276} y={420} w={80} h={106} />
      <Paper x={544} y={420} w={80} h={106} />
      <Paper x={186} y={332} w={106} h={80} />
      <Paper x={640} y={332} w={106} h={80} />
      <path d="M372 236L384 304" stroke="#FF7A00" strokeWidth={7} strokeLinecap="round" />
      <path d="M640 440L652 506" stroke="#FF7A00" strokeWidth={7} strokeLinecap="round" />
    </svg>
  );
}

/** Sapuan kuas kering: banyak goresan sejajar yang ujungnya tidak rata. */
export function Brush({
  seed,
  width,
  color,
  style,
}: {
  seed: number;
  width: number;
  color: string;
  style: CSSProperties;
}) {
  // Acak yang tetap, supaya pratinjau dan hasil unduhan sama persis.
  let n = seed;
  const rnd = () => (n = (n * 16807) % 2147483647) / 2147483647;
  const strokes = Array.from({ length: 46 }, (_, i) => {
    const y = 14 + i * 6 + rnd() * 5;
    const mid = 1 - Math.abs(i - 23) / 30;
    const from = 300 - 290 * mid * (0.45 + rnd() * 0.55);
    const to = 330 + 360 * mid * (0.35 + rnd() * 0.65);
    const h = 3 + rnd() * 15 * mid;
    return `M${from} ${y}Q${(from + to) / 2} ${y - h} ${to} ${y + 1}Q${(from + to) / 2} ${y + h} ${from} ${y}Z`;
  });
  return (
    <svg
      viewBox="0 0 700 300"
      width={width}
      style={{ position: "absolute", overflow: "visible", ...style }}
    >
      <path d={strokes.join("")} fill={color} />
    </svg>
  );
}
