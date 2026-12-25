import re,base64,os
src=open('/home/user/crease/play.html').read()
meta=re.search(r'<meta name="claude:search"[^>]*>',open('/home/user/crease-art/index.html').read()).group(0)
def b64(p,mime): return f"data:{mime};base64,"+base64.b64encode(open(p,'rb').read()).decode()
src=re.sub(r'<link rel="preload"[^>]*>\n?','',src)
src=re.sub(r"url\((fonts/[^)]+\.woff2)\)",lambda m:f"url({b64('/home/user/crease/'+m.group(1),'font/woff2')})",src)
src=src.replace('<link rel="manifest" href="manifest.json">','')
js=open('/tmp/art/app.js').read().replace('</script','<\\/script')
home=b64('/tmp/art/andante-short.mp3','audio/mpeg')
src=src.replace('<script type="module" src="dist/app.js"></script>',f'<script>window.CREASE_MUSIC=["{home}","{home}"];</script>\n<script>{js}</script>')
assert 'dist/app.js' not in src
src=src.replace('</head>',meta+'\n</head>',1) if 'claude:search' not in src else src
open('/tmp/art/index.html','w').write(src); open('/home/user/crease-art/index.html','w').write(src)
print(len(src)//1024,'K')
