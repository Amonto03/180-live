from pathlib import Path
import base64
root=Path(__file__).resolve().parent
src=root/'src'
read=lambda f:(src/f).read_text(encoding='utf-8')
js=read('studio.js').replace('__PHOTO__',base64.b64encode((src/'stage.jpg').read_bytes()).decode())
page='\n'.join(read(s+'.html') for s in ['live','setup','present','help'])+'\n<div id="toast" role="status" hidden></div><script>\n'+js+'\n</script></html>'
(root/'180-Live.html').write_text(page,encoding='utf-8')
