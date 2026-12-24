"""Build the portable viewer, including any adjacent 5 km blocks."""
import json,base64,shutil,sys,zipfile
from pathlib import Path
root=Path(__file__).parent
def images(folder):
    files=sorted(folder.glob('[0-4][0-4].png'))
    assert len(files)==25, folder
    files.append(folder/'spill.png')
    return files
blocks={'0,0':images(root/'tiles')}
for path in sorted((root/'tiles').glob('*,*')):
    blocks[path.name]=images(path)
html=(root/'page.html').read_text().replace('/*NAV*/',(root/'navigation.js').read_text()).replace('/*POOLS*/',(root/'retention.js').read_text())
html=html.replace('/*TERRAIN*/',(root/'terrain.js').read_text())
for script in ('changes','gpu'):
    html=html.replace('/*'+script.upper()+'*/',(root/(script+'.js')).read_text())
html=html.replace('/*TIDES*/',(root/'tides.js').read_text()).replace('/*HARMONICS*/',(root/'harmonics.json').read_text())
def viewer(url):
    sources={key:[url(f) for f in files] for key,files in blocks.items()}
    return html.replace('TILES',json.dumps(sources))

portable=root/'index.html'
portable.write_text(viewer(lambda f:'data:image/png;base64,'+base64.b64encode(f.read_bytes()).decode()))
if '--publish' in sys.argv:
    site=root/'site'
    for files in blocks.values():
        for f in files:
            dest=site/f.relative_to(root)
            dest.parent.mkdir(exist_ok=True,parents=True)
            shutil.copyfile(f,dest)
    online=viewer(lambda f:f.relative_to(root).as_posix())
    download='<p><a href="https://github.com/GaetanLDL/Tidalmap/releases/latest/download/Tregastel-partage.zip">Télécharger la carte hors ligne (ZIP)</a> · <a href="https://github.com/GaetanLDL/Tidalmap">Code et données</a></p>'
    (site/'index.html').write_text(online.replace('</main>',download+'</main>'))
    with zipfile.ZipFile(root/'Tregastel-partage.zip','w',zipfile.ZIP_DEFLATED) as archive:
        archive.write(portable,'Tregastel.html')
