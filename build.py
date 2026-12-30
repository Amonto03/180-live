from pathlib import Path
import base64
root=Path(__file__).resolve().parent
src=root/'src'
read=lambda f:(src/f).read_text(encoding='utf-8')
js=read('studio.js').replace('__PHOTO__',base64.b64encode((src/'stage.jpg').read_bytes()).decode())
for module in ('devices','qr','blackmagic','iphone','recording'):
    js=js.replace('/*__'+module.upper()+'__*/', read(module+'.js'))
js=js.replace('/*__DIRECT__*/',read('direct.js'))
present=read('present.html').replace('/*__RUNDOWN__*/',read('rundown.js'))
page='\n'.join([read('live.html').replace('<!-- IPHONE -->',read('iphone.html')).replace('<!-- BLACKMAGIC -->',read('blackmagic.html')), read('setup.html'), present, read('help.html')])+'\n<div id="toast" role="status" hidden></div><script>\n'+js+'\n</script></html>'
(root/'180-Live.html').write_text(page,encoding='utf-8')

# Public rehearsal uses anonymous roles. Keep the original booth fixtures offline.
web = root / 'cloudflare'
if web.is_dir():
    public = page.replace("connect-src 'none'", "connect-src http://127.0.0.1:18180 ws://127.0.0.1:18182")
    public = public.replace('<!-- YOUTUBE -->', read('youtube.html')).replace('/*__YOUTUBE__*/',read('youtube.js'))
    public = public.replace('Studio starts locally.', 'Studio starts locally. A YouTube test needs a separate Mac helper and explicit start.')
    public = public.replace('Check the picture and audio meter before use.', 'A YouTube test sends Program and the selected audio to YouTube when started.')
    for name, role in [('Anthony','Admin A'), ('Dominic','Admin B'), ('Pastor','Admin C')]:
        public = public.replace(name, role)
    (web/'rehearsal.html').write_text(public, encoding='utf-8')
