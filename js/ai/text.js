/* =====================================================================
 * text.js  模擬AIのための日本語の下処理
 * 表記揺れをそろえ、文を区切り、否定表現の有無を調べる。
 * ===================================================================== */
window.KG = window.KG || {};
{
  /* 全角・半角、漢数字、よくある言い換えをそろえる */
  const normalize = v => String(v).normalize("NFKC")
    .replace(/\s+/g, "")
    .replace(/(?:△|三角形)+ABC/g, "三角形")
    .replace(/(sin|サイン|正弦)の?(定理|公式|法則)/gi, "正弦定理")
    .replace(/(sin|cos|tan)(?=[A-Za-zθαβγ\d(])/g, "")
    .replace(/∠([a-zA-Z])/g, (_, x) => "角" + x.toUpperCase())
    .replace(/角([a-c])(?![a-z])/g, (_, x) => "角" + x.toUpperCase())
    .replace(/辺([A-C])(?![A-Z])/g, (_, x) => "辺" + x.toLowerCase())
    .replace(/一(?=つ|組|辺|個)/g, "1").replace(/二(?=つ|組|辺|個)/g, "2").replace(/三(?=つ|組|辺|個)/g, "3")
    .replace(/[解判わ]か(?=[るりっれらろ])/g, "分か")
    .replace(/揃/g, "そろ").replace(/向かい?合|向い合|向かい側|向こう側|反対側|向い/g, "向かい")
    .replace(/既に分かっている|すでに分かっている/g, "分かっている");

  /* 前の文を受けて始まる文は、1つの文として扱う */
  const LINK = /^(それで|そうすれば|そうすると|だから|すると|これで|これによ|そのため|つまり|したがって|よって|そこから|なぜなら)/;
  const sentences = original => {
    const out = [];
    for (const part of String(original).split(/[。．！？!?\n；;]+/)) {
      const raw = part.trim(); if (!raw) continue;
      const text = normalize(raw);
      if (out.length && LINK.test(text)) { const p = out[out.length - 1]; p.raw += "。" + raw; p.text += "、" + text; }
      else out.push({ raw, text });
    }
    return out;
  };

  /* 否定の形をしていても、必要性や現状を述べているだけの表現 */
  const HARMLESS = [
    /(ないと(?!思|考|い[うい])|なければ|なくては|なきゃ|ないなら|なかったら|ないから|ないので|ないため|ずに?は)[^。]{0,30}?(ない|ません|だめ|ダメ|無理|困る)/g,
    /(ないと(?!思|考|い[うい])|なければ|なくては|なきゃ|なかったら)/g,
    /(だけ|のみ|まま|今は|最初は|まだ)[^。、]{0,20}?(ない|ません|なかった)/g,
    /(分から|分かってい|知ら|求められてい)ない(?=[辺角値長も部所]|の[がはも])/g,
    /かもしれない|に違いない|しかない|(で|じゃ)はないか|じゃないか|ないかな|少ない|必ず|まず|はず|分からずに?/g
  ];
  const DENY = /(関係|意味)(が|は|も)?(ない|ありません)|必要(は|が|では|じゃ|も)?(ない|ありません)|要らない|いらない|不要|では(ない|ありません)|じゃ(ない|ありません)|でない|違う|違い?ます|違って|間違|使わ(ない|ず)|使いません|用い(ない|ず|ません)|利用し(ない|ません)|利用せず|なくて(も|い)/;
  const OTHER_NEG = /ない|ません|なかった|ずに|できず/;

  /* 文を節に分け、それぞれを affirm（肯定） / deny（否定） / unclear（判断できない否定）に分類する */
  const clauses = text => {
    let mask = text;
    for (const re of HARMLESS) mask = mask.replace(re, m => m.replace(/[^、]/g, "□"));
    const out = [];
    const cut = /ではなくて?|じゃなくて?|でなくて?|、|けれども|けれど|けど|しかし/g;
    let i = 0, m;
    const push = (a, b, denied) => {
      if (b <= a) return;
      const g = mask.slice(a, b);
      out.push({ text: text.slice(a, b), kind: denied || DENY.test(g) ? "deny" : OTHER_NEG.test(g) ? "unclear" : "affirm" });
    };
    while ((m = cut.exec(text))) {
      const neg = /なく/.test(m[0]) && !/^[ても]|^い|^は/.test(text.slice(m.index + m[0].length, m.index + m[0].length + 1));
      if (/なく/.test(m[0]) && !neg) continue;
      push(i, m.index, neg); i = m.index + m[0].length;
    }
    push(i, text.length, false);
    /* 「正弦定理は、使わない」のように、述語だけの否定は前の節にかける */
    out.forEach((c, k) => { if (k && c.kind !== "affirm" && /^(必要|関係|意味|使わ|使え|用い|利用|いら|要ら|不要|違)/.test(c.text) && out[k - 1].kind === "affirm") out[k - 1].kind = c.kind; });
    return out;
  };

  /* キーワードの照合。書き方は lesson-data.js の冒頭を参照。一致した語と位置を返す */
  const parsed = new Map();
  const parse = spec => {
    if (!parsed.has(spec)) parsed.set(spec, String(spec).split(/^\s*(?:または|or)\s*$/m).map(g => {
      const lines = g.split("\n").map(l => l.trim()).filter(Boolean), split = l => l.split(/[、,，]/).map(normalize).filter(Boolean);
      return { need: lines.filter(l => !/^[!！]/.test(l)).map(split).filter(l => l.length), not: lines.filter(l => /^[!！]/.test(l)).flatMap(l => split(l.slice(1))) };
    }).filter(g => g.need.length));
    return parsed.get(spec);
  };
  const find = (spec, text) => {
    for (const g of parse(spec)) {
      if (g.not.some(k => text.includes(k))) continue;
      const hits = g.need.map(l => l.find(k => text.includes(k)));
      if (hits.every(Boolean)) {
        const at = hits.map(h => text.indexOf(h));
        return { hits: [...new Set(hits)], start: Math.min(...at), end: Math.max(...at.map((a, i) => a + hits[i].length)) };
      }
    }
    return null;
  };
  const anyOf = (words, text) => String(words).split(/[、,，\n]/).map(w => w.trim()).filter(Boolean).some(w => text.includes(w));

  KG.text = { normalize, sentences, clauses, find, anyOf };
}
