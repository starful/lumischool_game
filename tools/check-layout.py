"""레이드 화면 배치 검사. Python playwright와 Chromium이 필요합니다.
실행: python3 tools/check-layout.py
Chrome 경로는 CHROME_PATH 환경 변수로 지정할 수 있습니다.
"""
import os
from pathlib import Path
import threading, http.server, functools
from playwright.sync_api import sync_playwright
root=str(Path(__file__).resolve().parents[1])
class Quiet(http.server.SimpleHTTPRequestHandler):
 def log_message(self,*args): pass
server=http.server.ThreadingHTTPServer(('127.0.0.1',0),functools.partial(Quiet,directory=root))
threading.Thread(target=server.serve_forever,daemon=True).start()
url='http://127.0.0.1:'+str(server.server_port)
with sync_playwright() as p:
 browser=p.chromium.launch(executable_path=os.environ.get('CHROME_PATH', '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'),headless=True,args=['--no-sandbox'])
 for w,h in [(1200,900),(1440,800),(800,600),(390,844)]:
  page=browser.new_page(viewport={'width':w,'height':h})
  errors=[]
  page.on('pageerror',lambda e: errors.append(str(e)))
  def box(sel):
   el=page.locator(sel).first
   return el.bounding_box() if el.is_visible() else None
  def inside(a,b):
   return bool(a and b and a['x']>=b['x']-2 and a['y']>=b['y']-2 and a['x']+a['width']<=b['x']+b['width']+2 and a['y']+a['height']<=b['y']+b['height']+2)
  for name in ['dust-cloud','fog-bird','eraser-boss']:
   page.goto(url+'/raids/'+name+'.html')
   if name=='dust-cloud':
    page.locator('#start').click()
    page.wait_for_timeout(150)
    arena=box('#arena'); stage=box('#battle .stage'); dock=box('.battleDock')
    print(w,name,'arena',arena,'stage inside',inside(stage,arena),'dock inside',inside(dock,arena))
    assert inside(stage,arena) and inside(dock,arena)
    for f in page.locator('#party .fighter, #enemies .fighter').all():
     assert inside(f.bounding_box(),arena), ('fighter clipped',w,f.bounding_box(),arena)
   elif name=='fog-bird':
    page.locator('#start').click()
    canvas=box('#game')
    print(w,name,'canvas',canvas)
    assert canvas and canvas['width']<=min(w,920)+2
   else:
    stage=box('#stage')
    print(w,name,'stage',stage)
    assert stage and stage['width']<=min(w,920)+2 and stage['height']<=h+2
   assert not errors, errors
  page.close()
 browser.close()
server.shutdown()
