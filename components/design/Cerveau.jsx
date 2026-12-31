// Cerveau vu de profil : contour, sillons, cervelet et tronc, avec des influx animés.
const CORTEX = "M28 96C12 86 14 62 30 54C28 36 48 22 66 28C74 12 102 10 114 22C132 12 160 22 162 40C180 42 192 62 182 78C194 92 184 112 166 114C160 126 142 130 128 122C116 134 94 134 86 122C70 130 46 122 46 108C38 108 30 104 28 96Z";
const CERVELET = "M126 126C138 112 170 112 176 126C174 144 144 150 128 140Z";
const TRONC = "M112 128C116 144 120 154 128 166L144 162C136 152 132 142 132 132";
const SILLONS = [
  "M48 106C66 92 90 100 108 86C122 76 136 82 150 70",
  "M104 19C94 34 112 44 100 58C90 68 104 76 94 92",
  "M66 29C62 42 80 46 74 58C68 68 82 74 74 84",
  "M31 55C44 56 42 70 56 70C66 70 66 82 56 86",
  "M29 95C38 88 50 92 54 82",
  "M138 22C128 34 146 40 136 52C128 62 140 66 132 78",
  "M162 41C152 46 160 58 148 60",
  "M182 78C170 74 166 86 154 84C144 84 142 96 130 96",
  "M166 113C158 104 148 108 144 100",
  "M86 121C84 110 98 110 100 102C104 94 116 100 122 92",
  "M84 42C92 46 86 58 96 62",
  "M116 34C122 46 112 52 122 62C128 70 118 74 124 84",
];
const STRIES = ["M132 126C146 120 162 120 172 126", "M130 133C144 130 160 131 172 134", "M136 141C146 140 156 140 164 140"];

export default function Cerveau({ className = "" }) {
  return (
    <svg className={`cerveau ${className}`} viewBox="8 6 190 168" aria-hidden="true">
      <path d={CORTEX} className="cerveau__masse" />
      <path d={CERVELET} className="cerveau__masse" />
      <g className="cerveau__trait">
        <path d={CORTEX} strokeWidth="3.2" />
        <path d={CERVELET} strokeWidth="2.6" />
        <path d={TRONC} strokeWidth="2.6" />
        {SILLONS.map((d) => <path key={d} d={d} strokeWidth="2.2" />)}
        {STRIES.map((d) => <path key={d} d={d} strokeWidth="1.6" />)}
      </g>
      <g className="cerveau__influx">
        {SILLONS.slice(0, 8).map((d, i) => <path key={d} d={d} pathLength="100" style={{ animationDelay: `${-i * 0.45}s` }} />)}
      </g>
    </svg>
  );
}
