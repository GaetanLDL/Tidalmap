"""Run a synthetic 12 h 30 tide on the whole coast using Playwright Firefox."""
import os
import sys
from playwright.sync_api import sync_playwright

url = sys.argv[1] if len(sys.argv)>1 else 'http://127.0.0.1:8298/?dalle=littoral'
with sync_playwright() as pw:
    browser = pw.firefox.launch(executable_path=os.getenv('FIREFOX_BIN'),
        firefox_user_prefs={'webgl.force-enabled':True,'gfx.webrender.all':True})
    for spatial in (False, True):
        page = browser.new_page(viewport={'width':1920,'height':1010})
        page.goto(url, wait_until='domcontentloaded')
        page.wait_for_function('typeof ready!=="undefined"&&ready&&count>0&&!activeLoads&&!!riverData&&!!field',timeout=90000)
        page.wait_for_timeout(2500)
        print('Spatial' if spatial else 'Uniform', flush=True)
        print(page.evaluate("""async spatial=>{
          stop();draw=()=>{};manualMode=!spatial;previous=6;
          const start=Date.parse('2026-12-27T06:00Z'), period=45000000, steps=450;
          const original=updateField;
          let reference;
          // Shift the local field by a common amount to prescribe the central height.
          if(spatial)updateField=(...args)=>{
            original(...args);
            const offset=100*(level-reference);
            field.maximum+=offset;
            for(const id of field.ids){
              field.z[id]+=offset;field.cap[id]=field.high[id]=1400
            }
          };
          async function frameAt(i){
            const angle=2*Math.PI*i/steps;
            if(spatial){
              await update(start+period*i/steps);
              reference=level
            }
            show(-6*Math.cos(angle),'Test',600*2*Math.PI/12.5*Math.sin(angle));
            render()
          }
          await frameAt(0);
          const stats=[];
          for(let block=0;block<10;block++){
            let t=performance.now(),last=t,max=0;
            for(let j=1;j<=45;j++){
              await new Promise(requestAnimationFrame);
              await frameAt(block*45+j);
              const now=performance.now();max=Math.max(max,now-last);last=now
            }
            stats.push([+level.toFixed(2),Math.round(45000/(last-t)),max])
          }
          return [engine,width,height,metres,stats]
        }""",spatial),flush=True)
        page.close()
    browser.close()
