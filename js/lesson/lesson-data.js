/* =====================================================================
 * lesson-data.js  教材設定（データのみ）
 * 教材の内容はすべてここ、または教員用設定画面 / JSON で決まる。
 * 学習画面・判定処理のコードには教材固有の内容を書かない。
 *
 * 文中の $...$ は KaTeX で数式として表示される。
 * 時間の単位はすべて秒。
 * ===================================================================== */
window.KG = window.KG || {};

KG.DEFAULT_LESSON = {
  schema: 1,
  id: "sine-law-01",
  subject: "数学Ⅰ　図形と計量",
  title: "正弦定理の利用",
  video: {
    src: "",            // ページと同じ場所に置いた動画の相対パス（例: video/lesson.mp4）か https:// のURL。空ならデモ映像
    fileName: "",       // 設定画面で読み込んだファイル名（照合用。動画本体は含まない）
    demoDeck: "sine-law", // "sine-law" または "generic"
    demoDuration: 110   // generic のときの長さ
  },
  options: {
    allowForwardSeek: true, // 未視聴部分への早送り（未回答の自己説明ポイントは常に越えられない）
    cumulative: true        // 観点を、同じ問いへの過去の回答も合わせて判定する
  },
  chapters: [
    { id: "ch1", title: "問題の確認", start: 0 },
    { id: "ch2", title: "正弦定理の復習", start: 10 },
    { id: "ch3", title: "STEP1 角Cの大きさ", start: 25 },
    { id: "ch4", title: "STEP2 式を立てる", start: 50 },
    { id: "ch5", title: "STEP3 辺aの計算", start: 74 },
    { id: "ch6", title: "まとめ", start: 96 }
  ],
  points: [
    {
      id: "SE1",
      time: 38,
      question: "辺$a$の長さを求めたいのに、なぜ最初に角$C$の大きさを求めたのでしょうか。",
      subgoal: "正弦定理を使えるように、既知の辺cとその対角Cの組をそろえる",
      modelAnswer: "正弦定理を使うには、向かい合う辺と角の組が必要である。辺cの長さは分かっているので、その対角Cの大きさを求めることで、辺cと角Cの組がそろい、正弦定理を使って辺aを求められるようになるから。",
      maxTurns: 5,
      successReply: "その通りです。辺$c$とその対角$C$の組が分かることで、正弦定理を利用して辺$a$を求めることができます。",
      unsureReply: "正弦定理を利用するために必要な情報をもう一度確認してみましょう。",
      defaultReply: "考えを書いてくれましたね。角$C$の大きさが分かる前と後で、辺$a$を求めるために使えるものがどう変わったかに注目して、もう一度説明してみましょう。",
      review: { label: "正弦定理について確認する", start: 10, end: 25 },
      aspects: [
        {
          id: "sum", label: "角Cの求め方（内角の和）", required: false,
          keywords: "内角、180、足して、引いて、引けば、残りの角",
          hint: "", review: { label: "", start: 0, end: 0 }
        },
        {
          id: "law", label: "正弦定理を利用するという目的", required: true,
          keywords: "正弦定理、サイン定理、sinの定理",
          hint: "角$C$を求めたあと、動画ではどの定理を使えるようになりそうでしょうか。",
          review: { label: "正弦定理について確認する", start: 10, end: 25 }
        },
        {
          id: "pair", label: "既知の辺cとその対角Cの組をそろえる", required: true,
          keywords: "辺c、c、長さ6、既知の辺、分かっている辺、わかっている辺、組、ペア、対になる\nC、対角、向かい、60、対になる\n組、対になる、ペア、セット、対角、向かい、対応、そろ、揃、両方",
          hint: "正弦定理の式で、$c$と一緒に使われているのは、どの角でしょうか。図の中で辺$c$の向かい側を見てみましょう。",
          review: { label: "向かい合う辺と角の組を確認する", start: 14, end: 25 }
        }
      ],
      rules: [
        {
          name: "求め方だけを説明している",
          when: { sum: "yes", law: "no", pair: "no" },
          reply: "角$C$の求め方について説明できていますね。では、角$C$の大きさが分かると、辺$a$を求めるために何ができるようになりますか？",
          offerReview: false
        },
        {
          name: "正弦定理には触れているが、組に触れていない",
          when: { law: "yes", pair: "no" },
          reply: "正弦定理に着目できていますね。角$C$が分かることで、既に分かっている辺$c$との間にどのような組ができますか？",
          offerReview: false
        },
        {
          name: "組には触れているが、目的に触れていない",
          when: { law: "no", pair: "yes" },
          reply: "辺$c$と角$C$の組に着目できていますね。その組がそろうと、辺$a$を求めるためにどの定理が使えるようになりますか？",
          offerReview: false
        }
      ]
    },
    {
      id: "SE2",
      time: 62,
      question: "なぜ、この問題では正弦定理を利用することで辺$a$の長さを求められるのでしょうか。",
      subgoal: "既知の組と、求めたい辺aの対角Aから、未知数がaだけの等式をつくる",
      modelAnswer: "正弦定理では、向かい合う辺と角の正弦の比がどの組でも等しい。この問題では辺cと角Cの組が分かっているので比の値が決まり、求めたい辺aの対角Aも分かっている。そのため、未知数がaだけの等式になり、辺aを求められるから。",
      maxTurns: 5,
      successReply: "その通りです。辺$c$と角$C$の組が分かっていて、辺$a$の対角$A$も分かっているので、分からないものが$a$だけの式になります。だから正弦定理で辺$a$を求めることができます。",
      unsureReply: "正弦定理が、どの辺とどの角の関係を表していたかをもう一度確認してみましょう。",
      defaultReply: "考えを書いてくれましたね。立てた式の中で、すでに分かっているものと、まだ分からないものを分けて、もう一度説明してみましょう。",
      review: { label: "正弦定理について確認する", start: 10, end: 25 },
      aspects: [
        {
          id: "proc", label: "公式・代入への言及", required: false,
          keywords: "公式、代入、当てはめ、あてはめ、計算、正弦定理",
          hint: "", review: { label: "", start: 0, end: 0 }
        },
        {
          id: "known", label: "辺cとその対角Cの組が分かっている", required: true,
          keywords: "辺c、c、長さ6、6/、組、ペア、対になる\nC、60、対角、向かい、対辺",
          hint: "式の右辺には、どの辺とどの角が使われているでしょうか。",
          review: { label: "辺cと角Cの組を確認する", start: 39, end: 50 }
        },
        {
          id: "target", label: "求めたい辺aの対角Aが分かっている", required: true,
          keywords: "a、求めたい辺、求める辺\nA、45",
          hint: "求めたい辺$a$の向かい側にある角は、どの角でしょうか。その大きさは分かっていますか？",
          review: { label: "問題の条件を確認する", start: 0, end: 10 }
        },
        {
          id: "ratio", label: "比が等しく、未知数がaだけになる", required: false,
          keywords: "比、等しい、等式、未知数、方程式、aだけ",
          hint: "", review: { label: "", start: 0, end: 0 }
        }
      ],
      rules: [
        {
          name: "既知の組だけを説明している",
          when: { known: "yes", target: "no" },
          reply: "辺$c$と角$C$の組が分かっていることに着目できていますね。では、求めたい辺$a$については、何が分かっているから式を立てられるのでしょうか？",
          offerReview: false
        },
        {
          name: "辺aと角Aだけを説明している",
          when: { known: "no", target: "yes" },
          reply: "辺$a$とその対角$A$に着目できていますね。その組だけでは辺$a$は求められません。ほかにどの辺と角が分かっている必要がありますか？",
          offerReview: false
        },
        {
          name: "公式を使うことだけを述べている",
          when: { proc: "yes", known: "no", target: "no" },
          reply: "正弦定理の式を使うことに着目できていますね。その式に当てはめられるのは、この問題でどの辺と角が分かっているからでしょうか？",
          offerReview: false
        }
      ]
    }
  ]
};
