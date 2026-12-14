require("./pack.cjs")
// Bundle the ES modules into a page that also works with a file:// URL.
const {buildSync}=require('esbuild')
const {readFileSync,writeFileSync}=require('node:fs')
const result=buildSync({
  entryPoints:['src/main.js'],write:false,bundle:true,minify:true,
  format:'iife',target:'es2020',legalComments:'inline'
})
const shell=readFileSync('index.html','utf8')
const license=readFileSync('vendor/THREE-LICENSE','utf8')
const script=result.outputFiles[0].text.replace(/<\/script/gi,'<\\/script')
const html=shell.replace('<script type="module" src="./src/main.js"></script>',
  ()=>`<!--\n${license}\n-->\n<script>${script}</script>`)
writeFileSync('Tesla-Drive.html',html)
