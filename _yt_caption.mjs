import https from "https";
import fs from "fs";

function request(url, { method = "GET", headers = {}, body } = {}) {
  return new Promise((resolve, reject) => {
    const u = new URL(url);
    const req = https.request(
      {
        hostname: u.hostname,
        path: u.pathname + u.search,
        method,
        headers,
      },
      (res) => {
        const chunks = [];
        res.on("data", (c) => chunks.push(c));
        res.on("end", () =>
          resolve({
            status: res.statusCode,
            headers: res.headers,
            body: Buffer.concat(chunks),
          })
        );
      }
    );
    req.on("error", reject);
    req.setTimeout(20000, () => {
      req.destroy(new Error("timeout " + url));
    });
    if (body) req.write(body);
    req.end();
  });
}

const hosts = [
  "https://inv.nadeko.net",
  "https://invidious.fdn.fr",
  "https://yewtu.be",
  "https://invidious.privacyredirect.com",
  "https://vid.puffyan.us",
];

for (const host of hosts) {
  const url = `${host}/api/v1/captions/8zEcqwyJByE`;
  try {
    const res = await request(url, {
      headers: { "User-Agent": "Mozilla/5.0", Accept: "application/json" },
    });
    const text = res.body.toString("utf8");
    console.log(host, res.status, text.slice(0, 180).replace(/\s+/g, " "));
    if (res.status === 200 && text.includes("label")) {
      fs.writeFileSync("_yt_caps_list.json", text);
      const list = JSON.parse(text);
      const captions = list.captions || list;
      console.log("caption count", Array.isArray(captions) ? captions.length : typeof captions);
      const first = Array.isArray(captions) ? captions[0] : null;
      console.log("first keys", first && Object.keys(first));
      if (first?.url) {
        const capUrl = first.url.startsWith("http") ? first.url : host + first.url;
        const cap = await request(capUrl, { headers: { "User-Agent": "Mozilla/5.0" } });
        fs.writeFileSync("_yt_text.txt", cap.body);
        console.log("saved", cap.status, cap.body.length);
      }
      break;
    }
  } catch (err) {
    console.log(host, "ERR", err.message);
  }
}
