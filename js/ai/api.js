/* =====================================================================
 * api.js  生成AIを使う判定（自前のサーバーを経由する）
 * config.js の ai.provider を "api" にすると使われる。
 * request をJSONでPOSTし、result をJSONで受け取るだけ。形式は README を参照。
 * APIキーはサーバー側に置く。学習者IDは送らない。
 * ===================================================================== */
window.KG = window.KG || {};
KG.aiProviders = KG.aiProviders || {};

KG.aiProviders.api = {
  speaker: "AI",
  notice: "AIの応答は誤ることがあります",
  async evaluate(request) {
    const { endpoint, timeoutMs } = KG.config.ai, ctl = new AbortController();
    const timer = setTimeout(() => ctl.abort(), timeoutMs || 30000);
    try {
      const res = await fetch(endpoint, {
        method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(request), signal: ctl.signal
      });
      if (!res.ok) throw new Error("サーバーの応答: " + res.status);
      return { source: "api", ...(await res.json()) };
    } finally { clearTimeout(timer); }
  }
};
