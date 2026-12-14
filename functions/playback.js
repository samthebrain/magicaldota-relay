const UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36";
const CORS = {
  "access-control-allow-origin": "*",
  "access-control-allow-headers": "content-type",
  "content-type": "application/json; charset=utf-8"
};

exports.handler = async (event) => {
  if (event.httpMethod === "OPTIONS") return { statusCode: 204, headers: CORS, body: "" };
  const id = String((event.queryStringParameters || {}).id || "");
  if (!/^[0-9a-f-]{36}$/i.test(id)) {
    return { statusCode: 400, headers: CORS, body: JSON.stringify({ ok: false, error: "bad id" }) };
  }
  try {
    const r = await fetch("https://web.kick.com/api/v1/stream/" + id + "/playback", {
      method: "POST",
      headers: {
        "content-type": "application/json",
        "accept": "application/json",
        "user-agent": UA,
        "referer": "https://kick.com/",
        "origin": "https://kick.com"
      },
      body: JSON.stringify({
        video_player: { player: {} },
        video_session: {},
        user_session: { non_personalised_ads: true }
      })
    });
    if (!r.ok) return { statusCode: 502, headers: CORS, body: JSON.stringify({ ok: false, error: "kick " + r.status }) };
    const d = await r.json();
    const src = d && d.playback_url && d.playback_url.vod;
    if (!src) return { statusCode: 502, headers: CORS, body: JSON.stringify({ ok: false, error: "no vod url" }) };
    return { statusCode: 200, headers: CORS, body: JSON.stringify({ ok: true, url: src }) };
  } catch (e) {
    return { statusCode: 502, headers: CORS, body: JSON.stringify({ ok: false, error: "fetch failed" }) };
  }
};
