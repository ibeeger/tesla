import {createServer} from 'node:http'
import {readFile} from 'node:fs/promises'
import {extname} from 'node:path'
import {networkInterfaces} from 'node:os'

const port = Number(process.env.PORT || 5173)
const host = process.env.HOST || '0.0.0.0'
const mime = {'.html':'text/html', '.js':'text/javascript'}
createServer(async (req,res) => {
  const path = new URL(req.url, 'http://localhost').pathname
  const file = path === '/' ? 'index.html' : path.slice(1)
  try {
    if (!/^(index\.html|(?:vendor\/|src\/)[\w.-]+\.js)$/.test(file)) throw Error()
    const body = await readFile(new URL(file,import.meta.url))
    res.writeHead(200,{'Content-Type': mime[extname(file)]+'; charset=utf-8'})
    res.end(body)
  } catch {res.writeHead(404).end()}
}).listen(port,host,()=>{
  console.log('Local:   http://127.0.0.1:'+port)
  if(host==='0.0.0.0'){
    for(const list of Object.values(networkInterfaces())){
      for(const info of list||[]){
        if(info.family==='IPv4'&&!info.internal)console.log('Network: http://'+info.address+':'+port)
      }
    }
  }else if(host!=='127.0.0.1')console.log('Network: http://'+host+':'+port)
})
