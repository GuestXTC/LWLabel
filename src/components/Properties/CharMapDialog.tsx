import { useMemo, useState } from 'react';
import { DialogShell } from '../ui/DialogShell';
import { useLabelStore } from '../../store/labelStore';
import { textToolsStrings } from '../../locales/textToolsStrings';

/** Unicode symbol tables. Each string is split into code points at render
 *  time so astral-plane characters (if any are added later) stay intact. */
const CATEGORIES: { key: keyof ReturnType<typeof textToolsStrings>; chars: string }[] = [
  {
    key: 'catCommon',
    chars: '±°℃℉Ωμµ×÷≤≥≠≈∞√∑∏‰№§©®™¶†‡•…—–‘’“”«»←→↑↓✓✗★☆●○■□▲△◆◇',
  },
  {
    key: 'catUnits',
    chars: '㎜㎝㎞㎡㎥㎏㎎㎖㎗㎘㎐㎒㎓㎕㎙㎚㎛㎟㎠㎢㎣㎤㎦㎧㎨㎩㎪㎫㎬㎭㎮㎯㎰㎱㎲㎳㎴㎵㎶㎷㎸㎹㎺㎻㎼㎽㎾㎿㏃㏄㏅㏆㏇㏈㏉㏊㏋㏌㏍㏎㏏㏐㏑㏒㏓㏔㏕㏖㏗㏘㏙㏚㏛㏜㏝㏞㏟',
  },
  {
    key: 'catMath',
    chars: '+−±∓×÷=≠≈≡≢<>≤≥≪≫∞∝√∛∜∑∏∫∬∭∮∂∆∇∈∉∋∌⊂⊃⊆⊇⊄⊅∪∩∧∨¬∀∃∄∅∠⊥∥⦟⦞⌈⌉⌊⌋‖⋆∘∴∵∷',
  },
  {
    key: 'catCurrency',
    chars: '$¢£¤¥€₠₡₢₣₤₥₦₧₨₩₪₫₭₮₯₰₱₲₳₴₵₶₷₸₹₺₻₼₽₾₿￥￦￠￡',
  },
  {
    key: 'catGreek',
    chars: 'ΑΒΓΔΕΖΗΘΙΚΛΜΝΞΟΠΡΣΤΥΦΧΨΩαβγδεζηθικλμνξοπρστυφχψωϑϒϖϵ',
  },
  {
    key: 'catArrows',
    chars: '←↑→↓↔↕↖↗↘↙⇐⇑⇒⇓⇔⇕↵↶↷↩↪⇄⇅⇆⇇⇈⇉⇊⇋⇌⇍⇎⇏➔➜➝➞➟➠➡➢➣➤➥➦➧➨➩➪➫➬➭➮➯',
  },
  {
    key: 'catPunct',
    chars: '，。、；：？！“”‘’（）【】《》〈〉「」『』〔〕·…～—–―‐‑‒„‟†‡§¶•‣⁃⁄⁅⁆',
  },
  {
    key: 'catBox',
    chars: '─│┌┐└┘├┤┬┴┼━┃┏┓┗┛┣┫┳┻╋═║╔╗╚╝╠╣╦╩╬╭╮╯╰╱╲╳▀▄█░▒▓▔▁▂▃▄▅▆▇█',
  },
  {
    key: 'catGeometric',
    chars: '■□▲△▶▷►▼▽◀◁◄◆◇◈●○◎◉◌◍◐◑◒◓◔◕◖◗◘◙✦✧✩✪✫✬✭✮✯✰❖❤❥✅❌⬛⬜⬤◼◻',
  },
  {
    key: 'catCircled',
    chars: '①②③④⑤⑥⑦⑧⑨⑩⑪⑫⑬⑭⑮⑯⑰⑱⑲⑳⑴⑵⑶⑷⑸⑹⑺⑻⑼⑽⒈⒉⒊⒋⒌⒍⒎⒏⒐⒑⓪⓫⓬⓭⓮⓯⓰⓱⓲⓳⓴',
  },
  {
    key: 'catHazard',
    chars: '⚠☠☣☢☤⚡♻♺⛔☒✖✘⛌☜☞☝☟☼☀☁☂☃',
  },
  {
    key: 'catFullwidth',
    chars: '！＂＃￥％＆＇（）＊＋，－．／０１２３４５６７８９：；＜＝＞？＠ＡＢＣＤＥＦＧＨＩＪＫＬＭＮＯＰＱＲＳＴＵＶＷＸＹＺ［＼］＾＿｀ａｂｃｄｅｆｇｈｉｊｋｌｍｎｏｐｑｒｓｔｕｖｗｘｙｚ｛｜｝～',
  },
];

interface Props {
  /** Called with the clicked symbol; the dialog stays open for multi-pick. */
  onPick: (symbol: string) => void;
  onClose: () => void;
}

/** Character map (#76): palette of label-friendly symbols grouped by category. */
export function CharMapDialog({ onPick, onClose }: Props) {
  const locale = useLabelStore((s) => s.locale);
  const t = useMemo(() => textToolsStrings(locale), [locale]);
  const [cat, setCat] = useState(0);
  const [last, setLast] = useState<string>('');
  const glyphs = useMemo(() => Array.from(CATEGORIES[cat]?.chars ?? ''), [cat]);

  return (
    <DialogShell
      onClose={onClose}
      labelledBy="charmap-title"
      describedBy="charmap-hint"
      portal
      boxClassName="flex w-[560px] max-w-[96vw] max-h-[86vh] flex-col gap-2 rounded border border-border bg-surface p-3 text-text shadow-lg"
    >
      <div className="flex items-center justify-between gap-2">
        <h2 id="charmap-title" className="text-sm font-semibold">
          {t.charMapTitle}
        </h2>
        <button type="button" className="rounded border border-border bg-surface-2 px-2 py-0.5 text-[11px]" onClick={onClose}>
          {t.charMapClose}
        </button>
      </div>
      <p id="charmap-hint" className="text-[11px] leading-snug text-muted">
        {t.charMapHint}
      </p>
      <div className="flex flex-wrap gap-1">
        {CATEGORIES.map((c, i) => (
          <button
            key={c.key}
            type="button"
            aria-pressed={i === cat}
            onClick={() => setCat(i)}
            className={`rounded px-2 py-0.5 text-[11px] ${
              i === cat ? 'bg-accent text-bg' : 'border border-border bg-surface-2 text-text'
            }`}
          >
            {t[c.key]}
          </button>
        ))}
      </div>
      <div className="grid max-h-[48vh] grid-cols-12 gap-1 overflow-y-auto rounded border border-border bg-surface-2 p-1.5">
        {glyphs.map((g, i) => (
          <button
            key={`${g}-${i}`}
            type="button"
            title={`U+${(g.codePointAt(0) ?? 0).toString(16).toUpperCase().padStart(4, '0')}`}
            onClick={() => {
              setLast(g);
              onPick(g);
            }}
            className="flex h-8 items-center justify-center rounded border border-border bg-surface text-base leading-none hover:border-accent hover:bg-accent/10"
          >
            {g}
          </button>
        ))}
      </div>
      <div className="flex items-center justify-between text-[11px] text-muted">
        <span>
          {last ? (
            <>
              {last} · U+{(last.codePointAt(0) ?? 0).toString(16).toUpperCase().padStart(4, '0')}
            </>
          ) : (
            '\u00a0'
          )}
        </span>
        <span>{glyphs.length}</span>
      </div>
    </DialogShell>
  );
}