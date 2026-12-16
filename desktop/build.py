"""Build from the compiled web client, with a restricted list of local assets."""
from pathlib import Path
from PIL import Image
import json, os, plistlib, shutil, struct, subprocess, zipfile

root = Path(__file__).resolve().parent
os.chdir(root)
site = Path('site')
out = Path('out')
release = json.loads(Path('../dist/version.json').read_text(encoding='utf8'))
win_version = release['version'] + '.' + str(release['buildNumber'])
assets = ['compartir.svg','badges.css','administrar.html','administrar.js','administrar.css','version.json','privado.js','privado.html','privado.css','app.js','channels.json','hls-LICENSE.txt','hls.min.js','icon.png','index.html',
          'listas.css','listas.html','listas.js','manual.html','manrope-LICENSE.txt',
          'manrope.woff2','mark.svg','santiago.jpg','style.css']

def prepare():
    if site.exists():
        shutil.rmtree(site)
    site.mkdir()
    out.mkdir(exist_ok=True)
    for filename in assets:
        shutil.copyfile(Path('../dist')/filename,site/filename)
    for filename in ('inicio.html','inicio.css','desktop.js','desktop.css'):
        shutil.copyfile(filename, site/filename)
    page = site / 'inicio.html'
    page.write_text(page.read_text(encoding='utf8').replace('{{serial}}', release['serial']).replace('{{version}}', release['version']), encoding='utf8')
    for filename in ['index.html','listas.html','manual.html','privado.html','administrar.html']:
        page = site/filename
        html = page.read_text(encoding='utf8')
        html = html.replace('</head>','<link rel="stylesheet" href="desktop.css"></head>')
        html = html.replace('</body>','<script src="desktop.js"></script></body>')
        page.write_text(html,encoding='utf8')
    goroot = subprocess.check_output(['go','env','GOROOT'],text=True).strip()
    shutil.copyfile(Path(goroot)/'LICENSE',site/'go-LICENSE.txt')

def build(target,arch,filename):
    flags='-s -w'
    if target=='windows':
        flags+=' -H=windowsgui'
    env=dict(os.environ,CGO_ENABLED='0',GOOS=target,GOARCH=arch)
    subprocess.run(['go','build','-trimpath','-buildvcs=false','-ldflags',flags,'-o',out/filename,'.'],env=env,check=True)

def mac_bundle():
    # Universal 2. Cada ejecutable Mach-O se conserva completo, incluida la firma ad hoc del enlazador.
    data = bytearray(struct.pack('>II',0xcafebabe,2)+bytes(40))
    for i,arch in enumerate(['amd64','arm64']):
        build('darwin',arch,arch)
        binary=(out/arch).read_bytes()
        magic,cpu,subtype=struct.unpack_from('<III',binary)
        assert magic==0xfeedfacf and cpu==[0x1000007,0x100000c][i]
        data.extend(bytes((-len(data))%16384))
        struct.pack_into('>IIIII',data,8+i*20,cpu,subtype,len(data),len(binary),14)
        data.extend(binary)
    info=dict(CFBundleExecutable='NexoraTV',CFBundleDisplayName='Nexora TV',
              CFBundleName='Nexora TV',CFBundlePackageType='APPL',
              CFBundleIconFile='Nexora.icns',CFBundleIdentifier='cl.nexora.tv.desktop',
              CFBundleShortVersionString=release['version'],CFBundleVersion=str(release['buildNumber']),
              LSMinimumSystemVersion='13.0',LSUIElement=True,
              CFBundleDevelopmentRegion='es',CFBundleInfoDictionaryVersion='6.0')
    Image.open(site/'icon.png').convert('RGBA').save(out/'Nexora.icns')
    with zipfile.ZipFile(out/'Nexora-TV-Mac.zip','w',zipfile.ZIP_DEFLATED) as z:
        for name,content,mode in [('Info.plist',plistlib.dumps(info),0o644),
                                  ('Resources/Nexora.icns',(out/'Nexora.icns').read_bytes(),0o644),
                                  ('MacOS/NexoraTV',data,0o755)]:
            record=zipfile.ZipInfo('Nexora TV.app/Contents/'+name)
            record.create_system=3
            record.external_attr=(0o100000|mode)<<16
            z.writestr(record,content,compress_type=zipfile.ZIP_DEFLATED)

if __name__=='__main__':
    prepare()
    subprocess.run(['go-winres','simply','--arch','amd64','--manifest','gui',
        '--icon','site/icon.png','--product-name','Nexora TV','--file-description','Nexora TV',
        '--product-version',win_version,'--file-version',win_version],check=True)
    build('windows','amd64','Nexora-TV-Windows.exe')
    mac_bundle()
    print('Windows y macOS generados en desktop/out')
