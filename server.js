const http=require("http"),fs=require("fs"),path=require("path"),crypto=require("crypto"),WebSocket=require("ws");
const PORT=process.env.PORT||3000;
const players=new Map(),requests=new Map();

const cards=[
["Efe Foster",95,"EPIC"],["Arifinho Gaucho",97,"EPIC"],["Kadir Gaucho",84,"RARE"],["Taro Gaucho",83,"RARE"],["Arifinho Prime",101,"LEGEND"],["Berat Gaucho",85,"RARE"],["Zeus Gaucho",82,"RARE"],
["Enes Gaucho",77,"COMMON"],["Resul Gaucho",76,"COMMON"],["Axona",75,"COMMON"],["Mendez Gaucho",78,"COMMON"],["Rico Gaucho",76,"COMMON"],["Van Dijk",90,"COMMON"],["Ramos Marquez",89,"COMMON"],["El Kachow",77,"COMMON"],["Ahmet Montielho",75,"COMMON"],
["Ali Keskin",76,"COMMON"],["Felix Gaucho",77,"COMMON"],["Mike Montielho",75,"COMMON"],["Ege Gaucho",78,"COMMON"],["Fatih Montielho",76,"COMMON"],["La Diablo",77,"COMMON"],["Cucu Montielho",75,"COMMON"],["M10",78,"COMMON"],
["Metehan Gaucho",80,"RARE"],["Edwin Lucasinho",79,"RARE"],["Berkay Lv",96,"EPIC"]
].map(x=>({name:x[0],ovr:x[1],rarity:x[2]}));

const server=http.createServer((req,res)=>{
 let p=req.url.split("?")[0];if(p==="/")p="/index.html";
 const f=path.join(__dirname,p);
 fs.readFile(f,(e,d)=>{if(e){res.writeHead(404);return res.end("Not found")}
 res.writeHead(200,{"Content-Type":p.endsWith(".js")?"text/javascript":"text/html; charset=utf-8"});res.end(d)});
});
const wss=new WebSocket.Server({server});
setInterval(()=>{wss.clients.forEach(ws=>{if(ws.readyState===WebSocket.OPEN)ws.ping()})},15000);
function send(ws,m){if(ws.readyState===WebSocket.OPEN)ws.send(JSON.stringify(m))}
function broadcast(){const list=[...players.values()].map(p=>({id:p.id,name:p.name}));players.forEach(p=>send(p.ws,{type:"players",players:list}))}
function uniqueName(n){let x=n,i=2;while([...players.values()].some(p=>p.name.toLowerCase()===x.toLowerCase()))x=n+" "+i++;return x}
function pick(p){
 const available=cards.filter(c=>!p.collection.some(x=>x.name===c.name));
 return available.length?available[Math.floor(Math.random()*available.length)]:null;
}
function teamOverall(p){
 const vals=p.collection.slice(0,11).map(x=>x.ovr);
 return vals.length?vals.reduce((a,b)=>a+b,0)/vals.length:75;
}
function makeScore(a,b){
 const oa=teamOverall(a),ob=teamOverall(b);
 const strength=Math.max(0.15,Math.min(0.85,0.5+(oa-ob)*0.035));
 let ga=0,gb=0;
 for(let i=0;i<5;i++){
   if(Math.random()<0.22*strength)ga++;
   if(Math.random()<0.22*(1-strength))gb++;
 }
 return [ga,gb];
}

wss.on("connection",ws=>{
 let me=null;
 ws.on("message",raw=>{
  let m;try{m=JSON.parse(raw)}catch{return}
  if(m.type==="join"){
   const name=uniqueName(String(m.name||"Oyuncu").slice(0,18));
   me={id:crypto.randomUUID(),name,ws,rights:20,collection:[]};
   players.set(me.id,me);
   send(ws,{type:"rights",rights:me.rights});
   send(ws,{type:"collection",collection:me.collection});
   broadcast();return;
  }
  if(!me)return;
  if(m.type==="pack_open"){
   if(me.rights<=0)return;
   const card=pick(me);
   if(!card){send(ws,{type:"notice",text:"Kart havuzundaki tüm oyuncuları çıkardın!"});return}
   me.rights--;me.collection.push(card);
   send(ws,{type:"rights",rights:me.rights});send(ws,{type:"card_result",card});send(ws,{type:"collection",collection:me.collection});return;
  }
  if(m.type==="match_request"){
   const t=players.get(m.to);if(!t)return;
   const id=crypto.randomUUID();requests.set(id,{from:me.id,to:t.id});
   send(t.ws,{type:"match_request",requestId:id,from:me.name});return;
  }
  if(m.type==="match_decline"){requests.delete(m.requestId);return}
  if(m.type==="match_accept"){
   const r=requests.get(m.requestId);if(!r||r.to!==me.id)return;
   const a=players.get(r.from),b=players.get(r.to);requests.delete(m.requestId);
   if(!a||!b)return;
   const [scoreA,scoreB]=makeScore(a,b);
   const result={type:"match_result",
      a:a.name,b:b.name,
      blueName:a.name,redName:b.name,
      scoreA,scoreB};
   send(a.ws,result);send(b.ws,result);
  }
 });
 ws.on("close",()=>{if(me){players.delete(me.id);for(const [id,r] of requests)if(r.from===me.id||r.to===me.id)requests.delete(id);broadcast()}});
});
server.listen(PORT,()=>console.log("PLS 2026 online v6 running on "+PORT));