const {readFileSync,writeFileSync}=require('node:fs')
// Data URLs let development and the standalone file use the same texture loader.
const names=['coast','asphalt','rock','trees','rear','interior']
const maps=names.map(name=>{
  const bytes=readFileSync('assets/'+name+'.webp')
  return '  '+name+': "data:image/webp;base64,'+bytes.toString('base64')+'"'
})
writeFileSync('src/atlas.js','// Generated from assets/*.webp by pack.cjs\nexport default {\n'+maps.join(',\n')+'\n}\n')
