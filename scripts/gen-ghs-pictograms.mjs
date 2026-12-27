// Generates the GHS pictogram SVG pack shipped in public/ghs/.
// Only rect / circle / line / polygon primitives are emitted so the files
// import cleanly through LWLabel's native SVG importer.
import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const outDir = resolve(root, "public/ghs");

const shell = (symbols, label) => `<svg xmlns="http://www.w3.org/2000/svg" width="28mm" height="28mm" viewBox="0 0 100 100" role="img" aria-label="${label}">
  <title>${label}</title>
  <polygon points="50,1 99,50 50,99 1,50" fill="#d0021b"/>
  <polygon points="50,9 91,50 50,91 9,50" fill="#ffffff"/>
${symbols}
</svg>
`;

const S = {
  GHS01: {
    label: "GHS01 Exploding bomb",
    body: `  <circle cx="50" cy="55" r="12" fill="#111111"/>
  <circle cx="67" cy="41" r="5" fill="#111111"/>
  <circle cx="36" cy="38" r="4" fill="#111111"/>
  <circle cx="31" cy="62" r="4" fill="#111111"/>
  <circle cx="64" cy="69" r="4" fill="#111111"/>
  <polygon points="50,24 54,34 48,34" fill="#111111"/>
  <line x1="50" y1="20" x2="50" y2="29" stroke="#111111" stroke-width="4"/>
  <line x1="73" y1="55" x2="82" y2="57" stroke="#111111" stroke-width="4"/>
  <line x1="26" y1="49" x2="18" y2="45" stroke="#111111" stroke-width="4"/>
  <line x1="31" y1="76" x2="25" y2="83" stroke="#111111" stroke-width="4"/>
  <line x1="67" y1="78" x2="73" y2="85" stroke="#111111" stroke-width="4"/>`,
  },
  GHS02: {
    label: "GHS02 Flame",
    body: `  <polygon points="52,16 62,35 71,47 67,66 55,81 40,81 29,68 30,52 37,40 42,49 45,31" fill="#111111"/>
  <polygon points="52,48 59,61 56,72 47,75 41,67 43,58" fill="#ffffff"/>`,
  },
  GHS03: {
    label: "GHS03 Flame over circle",
    body: `  <circle cx="50" cy="67" r="15" fill="none" stroke="#111111" stroke-width="6"/>
  <polygon points="50,14 61,34 66,46 62,55 52,58 42,55 38,45 41,36 46,30" fill="#111111"/>
  <line x1="50" y1="58" x2="50" y2="70" stroke="#111111" stroke-width="5"/>`,
  },
  GHS04: {
    label: "GHS04 Gas cylinder",
    body: `  <rect x="45" y="15" width="10" height="14" rx="2" fill="#111111"/>
  <polygon points="40,30 60,30 68,38 68,75 60,84 40,84 32,75 32,38" fill="#111111"/>
  <rect x="42" y="42" width="16" height="4" fill="#ffffff"/>
  <rect x="42" y="68" width="16" height="4" fill="#ffffff"/>`,
  },
  GHS05: {
    label: "GHS05 Corrosive",
    body: `  <polygon points="18,28 31,22 44,49 31,55" fill="#111111"/>
  <polygon points="45,20 58,20 58,56 45,56" fill="#111111"/>
  <circle cx="35" cy="60" r="3" fill="#111111"/>
  <circle cx="51" cy="64" r="3" fill="#111111"/>
  <rect x="20" y="68" width="50" height="7" fill="#111111"/>
  <polygon points="70,64 82,64 82,82 70,82" fill="#111111"/>
  <rect x="24" y="77" width="17" height="5" fill="#111111"/>`,
  },
  GHS06: {
    label: "GHS06 Skull and crossbones",
    body: `  <circle cx="50" cy="40" r="20" fill="#111111"/>
  <rect x="39" y="53" width="22" height="14" rx="3" fill="#111111"/>
  <circle cx="42" cy="39" r="5.5" fill="#ffffff"/>
  <circle cx="58" cy="39" r="5.5" fill="#ffffff"/>
  <polygon points="50,46 54,53 46,53" fill="#ffffff"/>
  <line x1="29" y1="73" x2="71" y2="86" stroke="#111111" stroke-width="6"/>
  <line x1="71" y1="73" x2="29" y2="86" stroke="#111111" stroke-width="6"/>
  <circle cx="29" cy="73" r="4" fill="#111111"/><circle cx="71" cy="86" r="4" fill="#111111"/>
  <circle cx="71" cy="73" r="4" fill="#111111"/><circle cx="29" cy="86" r="4" fill="#111111"/>`,
  },
  GHS07: {
    label: "GHS07 Exclamation mark",
    body: `  <polygon points="43,18 57,18 54,64 46,64" fill="#111111"/>
  <circle cx="50" cy="78" r="7.5" fill="#111111"/>`,
  },
  GHS08: {
    label: "GHS08 Health hazard",
    body: `  <circle cx="50" cy="20" r="10" fill="#111111"/>
  <polygon points="26,86 26,55 32,40 41,35 46,44 50,36 54,44 59,35 68,40 74,55 74,86" fill="#111111"/>
  <polygon points="50,48 54,57 63,52 58,61 67,66 57,67 60,77 50,71 40,77 43,67 33,66 42,61 37,52 46,57" fill="#ffffff"/>`,
  },
  GHS09: {
    label: "GHS09 Environment",
    body: `  <line x1="16" y1="76" x2="84" y2="76" stroke="#111111" stroke-width="4"/>
  <rect x="27" y="38" width="6" height="38" fill="#111111"/>
  <line x1="30" y1="48" x2="18" y2="38" stroke="#111111" stroke-width="4"/>
  <line x1="30" y1="44" x2="41" y2="34" stroke="#111111" stroke-width="4"/>
  <line x1="30" y1="58" x2="19" y2="50" stroke="#111111" stroke-width="4"/>
  <polygon points="51,58 68,50 82,58 68,66" fill="#111111"/>
  <polygon points="81,58 71,50 71,66" fill="#111111"/>
  <circle cx="60" cy="57" r="2.2" fill="#ffffff"/>`,
  },
};

mkdirSync(outDir, { recursive: true });
for (const [code, { label, body }] of Object.entries(S)) {
  writeFileSync(resolve(outDir, `${code}.svg`), shell(body, label), "utf8");
}
console.log(`Generated ${Object.keys(S).length} GHS pictograms into public/ghs/`);