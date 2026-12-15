import asyncio, json, base64, sys, os
from playwright.async_api import async_playwright
EXE="/opt/pw-browsers/chromium_headless_shell-1243/chrome-headless-shell-linux64/chrome-headless-shell"
INIT="""
window.requestAnimationFrame=()=>0;
(()=>{let s=0x1F5A3C;Math.random=function(){s|=0;s=s+0x6D2B79F5|0;let t=Math.imul(s^s>>>15,1|s);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296}})();
"""
OUT="/home/claude/work/out"; os.makedirs(OUT+"/sheets",exist_ok=True); os.makedirs(OUT+"/manifests",exist_ok=True)
want=sys.argv[1:]
async def main():
    async with async_playwright() as p:
        b=await p.chromium.launch(executable_path=EXE,args=["--no-sandbox"])
        pg=await b.new_page(viewport={'width':1280,'height':800})
        errs=[]
        pg.on("pageerror",lambda e:errs.append(str(e)))
        await pg.route("**/*",lambda r: r.continue_() if r.request.url.startswith("file:") else r.abort())
        await pg.add_init_script(INIT)
        await pg.goto("file:///home/claude/work/fw_instrumented.html"); await pg.wait_for_timeout(2500)
        await pg.add_script_tag(path="/home/claude/work/extract.js")
        names=await pg.evaluate("window.__fwNames")
        for n in (want or names):
            try:
                r=await pg.evaluate("n=>window.__fwBuild(n)",n)
            except Exception as e:
                print("FAIL",n,str(e)[:300]); continue
            m=r['manifest']; fn=m['sheet']
            open(f"{OUT}/sheets/{fn}.png","wb").write(base64.b64decode(r['png'].split(",",1)[1]))
            json.dump(m,open(f"{OUT}/manifests/{fn}.json","w"),indent=1)
            print(f"{n:18s} {fn:36s} {m['width']}x{m['height']}  sprites={len(m['sprites'])}  {r['ms']}ms  errors={len(r['errors'])}", r['errors'][:3])
        print("pageerrors:",errs[:5])
        await b.close()
asyncio.run(main())
