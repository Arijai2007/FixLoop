// Build a portable HTML file with no external scripts, styles, model or map tiles.
import {build} from 'vite'
import {readFile,writeFile} from 'node:fs/promises'
process.env.VITE_SANDBOX='true'
process.env.VITE_OFFLINE='true'
const dir='presentation'
const output=await build({build:{outDir:'../'+dir,rollupOptions:{output:{inlineDynamicImports:true}}}})
const files=output.output
const js=files.find(f=>f.type==='chunk').code.replaceAll(/<\/script/gi,'<\\/script')
const css=files.find(f=>f.fileName.endsWith('.css')).source
const html=(await readFile('frontend/index.html','utf8')).replace('<script type="module" src="/src/app.jsx"></script>',()=>'<style>'+css+'</style><script type="module">'+js+'</script>')
await writeFile(dir+'/FixLoop.html',html)
