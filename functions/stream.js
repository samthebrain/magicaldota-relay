const UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36";
const ALLOW = /(^|\.)(kick\.com|live-video\.net|amazonaws\.com|cloudfront\.net|ttvnw\.net)$/i;
const CORS = {
  "access-control-allow-origin": "*",
  "access-control-allow-headers": "content-type, range",
  "access-control-expose-headers": "content-length, content-range, accept-ranges"
};

exports.handler = async (event) => {
  if (event.httpMethod === "OPTIONS") return { statusCode: 204, headers: CORS, body: "" };
  const target = String((event.queryStringParameters || {}).url || "");
  let tu;
  try { tu = new URL(target); } catch (e) {
    return { statusCode: 400, headers: { ...CORS, "content-type": "application/json" }, body: JSON.stringify({ ok: false, error: "bad url" }) };
  }
  if (tu.protocol !== "https:" || !ALLOW.test(tu.hostname)) {
    return { statusCode: 403, headers: { ...CORS, "content-type": "application/json" }, body: JSON.stringify({ ok: false, error: "host not allowed" }) };
  }
  try {
    const headers = { "user-agent": UA, "referer": "https://kick.com/", "origin": "https://kick.com", "accept": "*/*" };
    const range = event.headers && (event.headers.range || event.headers.Range);
    if (range) headers.range = range;
    const up = await fetch(tu.toString(), { headers, redirect: "follow" });
    if (!up.ok) {
      return { statusCode: up.status, headers: { ...CORS, "content-type": "application/json" }, body: JSON.stringify({ ok: false, error: "upstream " + up.status }) };
    }
    const ct = up.headers.get("content-type") || "";
    const isM3u8 = /mpegurl/i.test(ct) || tu.pathname.endsWith(".m3u8");
    if (!isM3u8) {
      const buf = Buffer.from(await up.arrayBuffer());
      return {
        statusCode: 200,
        isBase64Encoded: true,
        headers: { ...CORS, "content-type": ct || "application/octet-stream", "cache-control": "public, max-age=60" },
        body: buf.toString("base64")
      };
    }
    const base = up.url || tu.toString();
    const host = (event.headers && (event.headers.host || event.headers.Host)) || "";
    const prefix = "https://" + host + "/api/stream?url=";
    const proxify = abs => prefix + encodeURIComponent(abs);
    const text = await up.text();
    const lines = text.split("\n").map(line => {
      const t = line.trim();
      if (!t) return line;
      if (t.startsWith("#")) {
        return line.replace(/URI="([^"]+)"/g, (m, uri) => {
          try { return 'URI="' + proxify(new URL(uri, base).toString()) + '"'; }
          catch (e) { return m; }
        });
      }
      try { return proxify(new URL(t, base).toString()); } catch (e) { return line; }
    });
    return {
      statusCode: 200,
      headers: { ...CORS, "content-type": "application/vnd.apple.mpegurl; charset=utf-8", "cache-control": "no-store" },
      body: lines.join("\n")
    };
  } catch (e) {
    return { statusCode: 502, headers: { ...CORS, "content-type": "application/json" }, body: JSON.stringify({ ok: false, error: "upstream failed" }) };
  }
};
