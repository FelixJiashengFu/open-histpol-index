import json, sys, urllib.request, time
URLS = [l.strip() for l in open("urls.txt") if l.strip() and not l.startswith("#")]
for u in URLS:
    t=time.time()
    try:
        req = urllib.request.Request(u, headers={"User-Agent":"sci-software-index-bot/1.0 (research software catalog crawler)","Accept":"application/json, text/html;q=0.9, */*;q=0.8"})
        with urllib.request.urlopen(req, timeout=40) as r:
            body = r.read(400000).decode("utf-8","replace")
            print(f"=== {r.status} {len(body)}B {time.time()-t:.1f}s {u}")
    except Exception as e:
        body = getattr(e, "read", lambda: b"")()
        body = body.decode("utf-8","replace") if isinstance(body, bytes) else str(body)
        print(f"=== ERR {type(e).__name__} {e} {u}")
    print(body[:1500].replace("\n"," "))
    print()
