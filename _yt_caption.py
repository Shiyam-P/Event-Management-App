import json
import re
import urllib.request

url = "https://www.youtube.com/watch?v=8zEcqwyJByE"
req = urllib.request.Request(url, headers={"User-Agent": "Mozilla/5.0"})
html = urllib.request.urlopen(req, timeout=30).read().decode("utf-8", "ignore")
idx = html.find("captionTracks")
print("idx", idx)
if idx == -1:
    print(html[:500])
    raise SystemExit(1)
snippet = html[idx: idx + 4000]
# extract baseUrl of first caption track
m = re.search(r'"baseUrl":"(https:[^"]+)"', snippet)
if not m:
    print(snippet[:1500])
    raise SystemExit(2)
base = m.group(1).encode().decode("unicode_escape").replace("\\u0026", "&")
print("BASE", base[:200])
xml = urllib.request.urlopen(urllib.request.Request(base, headers={"User-Agent": "Mozilla/5.0"}), timeout=30).read().decode("utf-8", "ignore")
text = re.sub(r"<[^>]+>", " ", xml)
text = re.sub(r"\s+", " ", text)
print(text)
