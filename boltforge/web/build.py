t=open('template.html').read()
t=t.replace('/*CORE*/',open('core.js').read()).replace('/*UI*/',open('ui.js').read()).replace('/*INSTALL*/',open('../../assets/install.js').read()).replace('/*BACK*/',open('../../assets/back-to-apps.js').read())
open('BoltForge.html','w').write(t)
print(len(t))
