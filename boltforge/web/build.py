t=open('template.html').read()
t=t.replace('/*CORE*/',open('core.js').read()).replace('/*UI*/',open('ui.js').read())
open('BoltForge.html','w').write(t)
print(len(t))
