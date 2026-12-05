const { default: makeWASocket, useMultiFileAuthState, DisconnectReason } = require('@whiskeysockets/baileys')
const fs=require('fs'), pino=require('pino'), readline=require('readline'), ytdl=require('@distube/ytdl-core'), yts=require('yt-search')
let db={}; try{db=JSON.parse(fs.readFileSync('./owo.json'))}catch{db={}}
let lim={}; try{lim=JSON.parse(fs.readFileSync('./limit.json'))}catch{lim={}}

const MAX = 50;
const VIP = ['628xxxxxxxxxx@s.whatsapp.net']; // GANTI NOMOR LU BIAR UNLIMITED!

const save=()=>fs.writeFileSync('./owo.json',JSON.stringify(db,null,2))
const saveLim=()=>fs.writeFileSync('./limit.json',JSON.stringify(lim,null,2))
const jam=()=>new Date().toLocaleTimeString('id-ID',{timeZone:'Asia/Jakarta',hour:'2-digit',minute:'2-digit'})
const tgl=()=>new Date().toLocaleDateString('id-ID',{timeZone:'Asia/Jakarta',weekday:'long',day:'2-digit',month:'long',year:'numeric'})
const tglShort=()=>new Date().toLocaleDateString('id-ID',{timeZone:'Asia/Jakarta'})
const rand=a=>a[Math.floor(Math.random()*a.length)]

function getUser(id,name){
 if(!db[id]) db[id]={nama:name,cash:500,level:1,xp:0,hunt:0,battle:0,zoo:{},daily:0}
 db[id].nama=name; return db[id]
}
function getLim(id){
 let today=tglShort();
 if(!lim[id]) lim[id]={date:today,count:0}
 if(lim[id].date!==today) lim[id]={date:today,count:0}
 return lim[id]
}

const SHOP=[
 {id:1,name:'🐶 Anjing',price:100,sell:60,rarity:'Common'},
 {id:2,name:'🐱 Kucing',price:150,sell:90,rarity:'Common'},
 {id:3,name:'🐰 Kelinci',price:200,sell:120,rarity:'Common'},
 {id:4,name:'🦊 Rubah',price:400,sell:250,rarity:'Uncommon'},
 {id:5,name:'🐻 Beruang',price:700,sell:450,rarity:'Uncommon'},
 {id:6,name:'🐼 Panda',price:1200,sell:800,rarity:'Rare'},
 {id:7,name:'🦁 Singa',price:2500,sell:1500,rarity:'Rare'},
 {id:8,name:'🐲 Naga O2W',price:8000,sell:5000,rarity:'LEGENDARY'},
 {id:9,name:'🎧 DJ O2W',price:15000,sell:10000,rarity:'MYTHICAL'},
 {id:10,name:'☕ Kopi O2W',price:50,sell:25,rarity:'Common'}
]
const MENU=`🌸 *O2W JOELAS x OWO - FINAL GABUNGAN LENGKAP + LIMIT* 🌸
📅 ${tgl()} | ⏰ ${jam()} WIB

*💰 OWO EKONOMI REAL - DUIT NGURANG/NAMBAH*
1. owo cash / owo c
2. owo daily / owo d
3. owo hunt / owh
4. owo zoo / owo z
5. owo battle / owo b
6. owo level / owo lvl
7. owo shop / owo s
8. owo buy <no> - DUIT BERKURANG
9. owo sell <no> - DUIT BERTAMBAH
10. owo lb

*🎧 MUSIK O2W*
11. /play <judul>
12. /yt <judul>
13. /lagu

*👋 ABSEN MEMBER O2W*
14. /daftar
15. /absen
16. /hadir
17. /member
18. /list
19. /profilku
20. /topmember
21. /info
22. /rules

*🌅 NONGKRONG O2W*
23. /pagi
24. /siang
25. /sore
26. /malam
27. /ngopi
28. /gas
29. /gass
30. /mabar
31. /o2w
32. /joelas
33. /semangat

*🎮 CEK GACOR*
34. /cek
35. /cekganteng
36. /cekcantik
37. /ceksultan
38. /cekfuckboy
39. /cekfuckgirl
40. /cekcrush
41. /cekwibu
42. /cekpintar
43. /cekgoblok
44. /cekkhodam
45. /cekhoki
46. /hoki
47. /jodoh
48. /rate

*🎲 GAME MAIN*
49. /suit
50. /dadu
51. /slot
52. /spin
53. /tebak
54. /truth
55. /dare

*😂 FUN & BUCIN*
56. /sayang
57. /kangen
58. /hug
59. /peluk
60. /cinta
61. /gombal
62. /bucin
63. /pantun
64. /quotes
65. /gabut
66. /mager
67. /sedih
68. /galau
69. /asupan

*📢 LAINNYA + LIMIT*
70. /ping
71. /menu
72. /help
73. /limit - CEK LIMIT
74. /buylimit - BELI LIMIT PAKAI CASH OWO

TOTAL 74 COMMAND! LIMIT 50/HARI! VIP UNLIMITED!`

function handle(t,id,name){
 t=t.toLowerCase().trim(); let user=getUser(id,name); let ld=getLim(id); let isVIP=VIP.includes(id); let r=Math.floor(Math.random()*101)
 const cek=(l)=>`${l} ${name}: ${r}% ${r>80?'🔥 GACOR!':r>50?'😎 MAYAN':'😅'} | Cash: ${user.cash} | Limit: ${isVIP?'VIP 👑':ld.count+'/'+MAX}`

 if(['/menu','.menu','/help','71','72','menu','help','owo','owo help'].includes(t)) return MENU

 // ==== LIMIT COMMAND ====
 if(['/limit','limit','73'].includes(t)){
   return `📊 *LIMIT ${name.toUpperCase()}*\nPakai: ${ld.count}/${MAX}\nSisa: ${MAX-ld.count}\nStatus: ${isVIP?'VIP UNLIMITED 👑 '+name:'Member '+name}\n💰 Cash: ${user.cash}\n📅 ${tglShort()}\n\n/buylimit = 100 cash = +10 limit`
 }
 if(t.startsWith('/buylimit')||t.startsWith('buylimit')||t=='74'){
   if(isVIP) return `👑 ${name} kamu VIP unlimited ngapain beli limit!`
   if(user.cash < 100) return `❌ Cash kurang ${name}! Butuh 100, cash lu ${user.cash} - owo hunt dulu!`
   user.cash-=100; ld.count=Math.max(0,ld.count-10); save(); saveLim();
   return `✅ BELI LIMIT BERHASIL!\n${name} -100 cash\n💵 Sisa Cash: ${user.cash}\n📊 Sisa Limit: ${MAX-ld.count}/${MAX} (+10)`
 }

 // OWO REAL EKONOMI - FREE GAK PAKE LIMIT
 if(['owo cash','owo c','owo money','1'].includes(t)) return `💰 *CASH ${name.toUpperCase()}*\n💵 ${user.cash} Cowoncy\n🏆 Lvl ${user.level} | XP ${user.xp}/${user.level*100}\n🏹 Hunt ${user.hunt} | ⚔️ Battle ${user.battle}\n📦 Hewan: ${Object.values(user.zoo).reduce((a,b)=>a+b,0)}\n📊 Limit: ${isVIP?'VIP 👑':ld.count+'/'+MAX}`
 if(['owo daily','owo d','2'].includes(t)){
  let now=Date.now()
  if(now-user.daily < 86400000){ let sisa=Math.ceil((86400000-(now-user.daily))/3600000); return `⏰ Udah klaim! Lagi ${sisa} jam | Cash: ${user.cash}` }
  let hadiah=500+Math.floor(Math.random()*500); user.cash+=hadiah; user.daily=now; save()
  return `🎁 DAILY +${hadiah}! ${user.cash-hadiah} -> ${user.cash} 💰`
 }
 if(['owo hunt','owh','owo h','3'].includes(t) || t.startsWith('owo hunt')){
  let hewan=rand(SHOP); let bonus=hewan.price+Math.floor(Math.random()*100)
  user.cash+=bonus; user.hunt++; user.xp+=15; if(user.xp>=user.level*100){user.level++; user.xp=0}
  if(!user.zoo[hewan.name]) user.zoo[hewan.name]=0; user.zoo[hewan.name]++; save()
  return `🏹 HUNT! ${name} dapat ${hewan.name} (${hewan.rarity})!\n💰 +${bonus} | Cash: ${user.cash-bonus} -> ${user.cash}\nZoo: x${user.zoo[hewan.name]}`
 }
 if(['owo zoo','owo z','4'].includes(t)){
  let list=Object.entries(user.zoo).map(([k,v])=>`${k} x${v}`).join('\n')||'Kosong! owo hunt dulu!'
  return `🌸 ZOO ${name.toUpperCase()}\n${list}\n💵 Cash: ${user.cash}`
 }
 if(['owo battle','owo b','owb','5'].includes(t)){
  let menang=Math.random()>0.4
  if(menang){ let hadiah=150+Math.floor(Math.random()*250); user.cash+=hadiah; user.battle++; user.xp+=25; if(user.xp>=user.level*100){user.level++; user.xp=0} save()
   return `⚔️ WIN! +${hadiah} | ${user.cash-hadiah} -> ${user.cash} | Lvl ${user.level} 🔥` }
  else return `⚔️ LOSE! Cash tetap ${user.cash} | Coba lagi!`
 }
 if(['owo level','owo lvl','6'].includes(t)) return `🏆 LEVEL ${name}\nLvl ${user.level} | XP ${user.xp}/${user.level*100}\nCash ${user.cash} | Hunt ${user.hunt} | Battle ${user.battle}`
 if(['owo shop','owo s','7'].includes(t)){
  let list=SHOP.map(s=>`${s.id}. ${s.name} - Beli ${s.price} | Jual ${s.sell}`).join('\n')
  return `🏪 TOKO O2W OWO\nCash lu: ${user.cash}\n\n${list}\n\nowo buy 1 = -${SHOP[0].price} | owo sell 1 = +${SHOP[0].sell}`
 }
 if(t.startsWith('owo buy')||t=='8'){
  let num=parseInt(t.replace(/[^0-9]/g,'')); if(!num) return `Cara: owo buy 1 | Cash: ${user.cash}`
  let item=SHOP.find(s=>s.id==num); if(!item) return `No ${num} gak ada! owo shop dulu!`
  if(user.cash < item.price) return `❌ GAK CUKUP! Cash ${user.cash} | Harga ${item.price} | Kurang ${item.price-user.cash}`
  user.cash-=item.price; if(!user.zoo[item.name]) user.zoo[item.name]=0; user.zoo[item.name]++; save()
  return `✅ BELI! ${item.name} -${item.price}\n💵 ${user.cash+item.price} -> ${user.cash}\nZoo x${user.zoo[item.name]}`
 }
 if(t.startsWith('owo sell')||t=='9'){
  let num=parseInt(t.replace(/[^0-9]/g,'')); if(!num) return `Cara: owo sell 1 | owo zoo dulu!`
  let item=SHOP.find(s=>s.id==num)
  if(!user.zoo[item.name]||user.zoo[item.name]<=0) return `❌ Gak punya ${item.name}!`
  user.cash+=item.sell; user.zoo[item.name]--; if(user.zoo[item.name]<=0) delete user.zoo[item.name]; save()
  return `✅ JUAL! ${item.name} +${item.sell}\n💵 ${user.cash-item.sell} -> ${user.cash}\nSisa x${user.zoo[item.name]||0}`
 }
 if(['owo lb','10'].includes(t)){
  let all=Object.values(db).sort((a,b)=>b.cash-a.cash).slice(0,10)
  return `🏆 LEADERBOARD SULTAN\n${all.map((u,i)=>`${i+1}. ${u.nama} - ${u.cash}`).join('\n')}`
 }

 if(t=='14'||t=='/daftar') return `✅ WELCOME ${name} DI O2W JOELAS! Cash Owo: ${user.cash} | Limit: ${isVIP?'VIP 👑':ld.count+'/'+MAX} | Ketik 15. /absen!`
 if(['15','/absen','16','/hadir','17','/member','18','/list'].includes(t)) return rand([`✅ ABSEN O2W JOELAS HADIR!\n${name.toUpperCase()} HADIR ${jam()} WIB\n💰 Cash: ${user.cash} | Lvl: ${user.level} 🔥 Total: ${Object.keys(db).length} member | Limit ${ld.count}/${MAX}`,`📋 ${name} HADIR BOS! ${jam()} WIB | Cash Owo ${user.cash} | Limit ${ld.count}/${MAX} | Solid O2W!`])
 if(t=='19'||t=='/profilku') return `👤 PROFIL ${name}\n💵 Cash: ${user.cash} | Level: ${user.level}\nXP: ${user.xp}/${user.level*100} | Hunt: ${user.hunt}\nZoo: ${Object.values(user.zoo).reduce((a,b)=>a+b,0)} hewan\n📊 Limit: ${isVIP?'VIP 👑 UNLIMITED':ld.count+'/'+MAX+' Sisa '+(MAX-ld.count)}\nJam: ${jam()}`
 if(t=='20'||t=='/topmember'){ let all=Object.values(db).sort((a,b)=>b.cash-a.cash).slice(0,10); return `🏆 TOP MEMBER O2W JOELAS\n${all.map((u,i)=>`${i+1}. ${u.nama} - ${u.cash} Cowoncy`).join('\n')}` }
 if(t=='21'||t=='/info') return `📍 O2W JOELAS x OWO FINAL + LIMIT\n📅 ${tgl()} ${jam()}\n👥 Member: ${Object.keys(db).length}\n💰 Total Cash Ekonomi: ${Object.values(db).reduce((a,b)=>a+b.cash,0)}\n📊 Limit System: ${MAX}/hari | VIP Unlimited\nStatus: GACOR 24 JAM 🔥`
 if(t=='22'||t=='/rules') return `📜 RULES O2W JOELAS x OWO\n1. No toxic\n2. Limit ${MAX}/hari - /limit cek\n3. /buylimit 100 cash = +10 limit\n4. VIP unlimited\n5. Solid O2W JOELAS!`

 if(t=='23'||t=='/pagi') return rand([`☀️ PAGI BOS ${name}! Cash ${user.cash} - Limit ${ld.count}/${MAX} - Gas owo hunt pagi! 🏹`,`🌅 Pagi ${name}! Ngopi + owo daily kuy! ☕ Limit ${ld.count}/${MAX}`])
 if(t=='24'||t=='/siang') return `🌞 SIANG BOS ${name}! Panas, ngopi es O2W 🧊 | Cash: ${user.cash} | Limit ${ld.count}/${MAX}`
 if(t=='25'||t=='/sore') return `🌇 SORE BOS ${name}! Santai O2W JOELAS 🎧 | Lvl ${user.level} | Limit ${ld.count}/${MAX}`
 if(t=='26'||t=='/malam') return `🌙 MALAM BOS ${name}! Breakbeat O2W ON! 🎧🔥 | Cash ${user.cash} | Limit ${ld.count}/${MAX}`
 if(t=='27'||t=='/ngopi') return rand([`☕ NGOPi O2W JOELAS ${name}! Cash: ${user.cash} | Limit ${ld.count}/${MAX} | Item ☕ Kopi O2W di shop no 10!`,`☕ Kopi O2W racikan ${name} mantap! Gas owo buy 10!`])
 if(t=='28'||t=='/gas'||t=='29'||t=='/gass') return `🔥 GAAASS O2W JOELAS ${name}! Cash ${user.cash} | Limit ${ld.count}/${MAX} GACOR! 🎧💥`
 if(t=='30'||t=='/mabar') return `🎮 MABAR GAS ${name}! Abis mabar owo battle! ⚔️ | Limit ${ld.count}/${MAX}`
 if(t=='31'||t=='/o2w'||t=='32'||t=='/joelas') return `🔥 O2W JOELAS GACOR PARAH BOS ${name}! Lvl Owo: ${user.level} | Cash: ${user.cash} | Limit ${ld.count}/${MAX} 🎧💥`
 if(t=='33'||t=='/semangat') return `💪 SEMANGAT BOS ${name}! Level ${user.level} | Cash ${user.cash} | Limit ${ld.count}/${MAX} | O2W dukung lu!`

 if(t=='34'||t=='/cek') return cek('🔍 CEK O2W')
 if(t=='35'||t=='/cekganteng') return `😎 GANTENG ${name}: ${r}% Ganteng parah O2W! | Cash ${user.cash} | Limit ${ld.count}/${MAX}`
 if(t=='36'||t=='/cekcantik') return `😍 CANTIK ${name}: ${r}% Cantik banget! | Cash ${user.cash} | Limit ${ld.count}/${MAX}`
 if(t=='37'||t=='/ceksultan') return `💰 SULTAN ${name}: ${r}% | Cash asli ${user.cash} - ${user.cash>2000?'SULTAN BENERAN O2W! 💰':'Sultan tipis bos'} | Limit ${ld.count}/${MAX}`
 if(t=='38'||t=='/cekfuckboy') return cek('😏 FUCKBOY')
 if(t=='39'||t=='/cekfuckgirl') return cek('😏 FUCKGIRL')
 if(t=='40'||t=='/cekcrush') return cek('💘 CRUSH')
 if(t=='41'||t=='/cekwibu') return cek('🤓 WIBU')
 if(t=='42'||t=='/cekpintar') return cek('🧠 PINTAR')
 if(t=='43'||t=='/cekgoblok') return cek('🤪 GOBLOK')
 if(t=='44'||t=='/cekkhodam') return rand([`👻 KHODAM ${name}: Macan Putih O2W 🔥 | Cash ${user.cash}`,`👻 KHODAM ${name}: Naga Breakbeat 🎧 | Lvl ${user.level}`])
 if(t=='45'||t=='/cekhoki'||t=='46'||t=='/hoki') return `🍀 HOKI ${name}: ${r}% | Cash ${user.cash} | Limit ${ld.count}/${MAX} ${r>80?'Hoki parah gas hunt!':''}`
 if(t=='47'||t=='/jodoh') return `💘 JODOH ${name}: ${r}% sama member O2W 🔥 | Cash lu ${user.cash} | Limit ${ld.count}/${MAX}`
 if(t=='48'||t=='/rate') return cek('⭐ RATE')

 if(t=='49'||t=='/suit') return `✊ SUIT O2W: ${rand(['GUNTING ✌️','BATU ✊','KERTAS ✋'])} vs ${rand(['GUNTING ✌️','BATU ✊','KERTAS ✋'])} - ${r>50?'MENANG 🔥':'KALAH 😅'} | Cash ${user.cash} | Limit ${ld.count}/${MAX}`
 if(t=='50'||t=='/dadu') return `🎲 DADU O2W: ${name} dapat *${Math.floor(Math.random()*6)+1}* | Cash ${user.cash} | Limit ${ld.count}/${MAX}`
 if(t=='51'||t=='/slot'||t=='52'||t=='/spin'){ let e=['🍒','🔥','🎧','💎','7️⃣']; let a=rand(e),b=rand(e),c=rand(e); return `🎰 SLOT O2W [ ${a} | ${b} | ${c} ]\n${name} ${a==b&&b==c?`JACKPOT! +200 Cash! ( ${user.cash} -> ${user.cash+=200} )`:'Coba lagi bos'} | Cash ${user.cash} | Limit ${ld.count}/${MAX}` }
 if(t=='53'||t=='/tebak') return `❓ TEBAK: Jedag jedug bass keras? Jawab: O2W JOELAS! 🎧 | Cash ${user.cash}`
 if(t=='54'||t=='/truth') return `😳 TRUTH: ${rand(['Pernah suka member O2W?','Rahasia memalukan?','Pernah bohong demi mabar?'])} | Cash ${user.cash} | Limit ${ld.count}/${MAX}`
 if(t=='55'||t=='/dare') return `😈 DARE: ${rand(['VN nyanyi O2W JOELAS','Chat mantan kangen','Ganti foto kocak 1 jam'])} | Cash ${user.cash}`

 if(t=='56'||t=='/sayang') return rand([`🥰 ${name} disayang O2W JOELAS 🤗❤️ Cash: ${user.cash} | Limit ${ld.count}/${MAX}`,`😘 Sayang buat ${name} dari O2W! Lvl ${user.level} | Limit ${ld.count}/${MAX}`])
 if(t=='57'||t=='/kangen') return `🥺 ${name} kangen siapa bos? Spill dong! Cash ${user.cash} | Limit ${ld.count}/${MAX}`
 if(t=='58'||t=='/hug'||t=='59'||t=='/peluk') return `🤗 Peluk virtual O2W JOELAS buat ${name} ❤️ | Cash ${user.cash} | Limit ${ld.count}/${MAX}`
 if(t=='60'||t=='/cinta') return `❤️ CINTA O2W JOELAS buat ${name}! Lvl ${user.level} 🔥 | Limit ${ld.count}/${MAX}`
 if(t=='61'||t=='/gombal'||t=='62'||t=='/bucin') return rand([`Kamu kayak owo hunt, bikin nagih terus ❤️ | Cash ${user.cash} | Limit ${ld.count}/${MAX}`,`Kamu kayak breakbeat O2W, jedag jedug 💘`])
 if(t=='63'||t=='/pantun') return rand([`Makan sate di Singkawang,\nAnak O2W paling ganteng seberang 😎 | Cash ${user.cash}`,`Beli kopi di Joelas,\nO2W memang berkelas 🔥`])
 if(t=='64'||t=='/quotes') return rand([`❝ Hidup kayak owo hunt, kadang rare kadang common, yang penting gacor! ❞ - O2W`,`❝ Solid O2W JOELAS x OWO selamanya 🔥 ❞`])
 if(t=='65'||t=='/gabut') return `😴 ${name} gabut? owo hunt aja biar dapat duit! Cash: ${user.cash} | Limit ${ld.count}/${MAX} 🎧`
 if(t=='66'||t=='/mager') return `🥱 ${name} mager? Rebahan sambil owo battle 😴 | Cash ${user.cash} | Limit ${ld.count}/${MAX}`
 if(t=='67'||t=='/sedih'||t=='68'||t=='/galau') return `😢 Sabar bos ${name}, O2W JOELAS x OWO disini ❤️ Cash lu ${user.cash} kan masih ada! Ngopi dulu!`
 if(t=='69'||t=='/asupan') return `😏 Asupan ${name} | Cash ${user.cash} | Limit ${ld.count}/${MAX} | /play dj asupan 😜`
 if(t=='70'||t=='/ping') return `🏓 PONG O2W OWO\n⏰ ${jam()} | 📶 ${r}ms\n💵 Cash: ${user.cash} | Lvl: ${user.level} | 📊 Limit: ${isVIP?'VIP 👑':ld.count+'/'+MAX} | GACOR 🔥`
 return null
}

const rl=readline.createInterface({input:process.stdin,output:process.stdout})
const q=s=>new Promise(r=>rl.question(s,r))
async function start(){
 const {state,saveCreds}=await useMultiFileAuthState('auth-marga')
 const sock=makeWASocket({auth:state,printQRInTerminal:false,logger:pino({level:'silent'})})
 if(!state.creds.registered){ let no=await q('NOMOR BOT 628xxxx: '); no=no.replace(/[^0-9]/g,''); setTimeout(async()=>{ console.log(`KODE: ${await sock.requestPairingCode(no)}`) },1500) }
 sock.ev.on('creds.update',saveCreds)
 sock.ev.on('connection.update',async u=>{ if(u.connection==='open'){ console.log(`✅ O2W JOELAS x OWO FINAL LENGKAP + LIMIT AKTIF ${jam()} - ${Object.keys(db).length} user`); rl.close() } if(u.connection==='close'&&u.lastDisconnect?.error?.output?.statusCode!=DisconnectReason.loggedOut) start() })
 sock.ev.on('messages.upsert',async m=>{
  try{
   let msg=m.messages[0]; if(!msg.message||msg.key.fromMe) return
   let jid=msg.key.remoteJid, text=msg.message.conversation||msg.message.extendedTextMessage?.text||'', id=msg.key.participant||jid, pushName=msg.pushName||'Bos'
   if(!text) return
   console.log(`[${jam()}] ${pushName}: ${text}`)

   // === CEK LIMIT SEBELUM PROSES ===
   let ld=getLim(id); let isVIP=VIP.includes(id);
   let cmd=text.trim().split(' ')[0].toLowerCase();
   let freeCmd=['/menu','.menu','/help','/limit','limit','/buylimit','buylimit','/ping','owo','owo cash','owo c','owo daily','owo d','owo hunt','owo zoo','owo shop','owo lb','owo buy','owo sell','owo battle','owo level'];
   let isFree=freeCmd.some(f=>text.toLowerCase().startsWith(f));
   if(!isFree &&!isVIP && ld.count >= MAX){
     await sock.sendMessage(jid,{text:`⛔ LIMIT HABIS ${MAX}/${MAX} BOS @${id.split('@')[0]}!\nUntuk ${pushName} sisa 0\nKetik /limit cek\n/buylimit = 100 cash +10 limit\nBesok reset!`,mentions:[id]},{quoted:msg});
     return;
   }

   if(text.toLowerCase().startsWith('/play')||text.toLowerCase().startsWith('/yt')){
    let args=text.split(' ').slice(1).join(' ').trim()||'dj o2w joelas'
    await sock.sendMessage(jid,{text:`🎧 O2W OWO Cari: ${args}... 10 detik | Limit ${ld.count}/${MAX}`},{quoted:msg})
    try{
     let s=await yts(args), v=s.videos[0]; let file=`./${Date.now()}.mp3`
     await new Promise((res,rej)=>{ ytdl(v.url,{filter:'audioonly'}).pipe(fs.createWriteStream(file)).on('finish',res).on('error',rej) })
     await sock.sendMessage(jid,{audio:fs.readFileSync(file),mimetype:'audio/mpeg'},{quoted:msg})
     if(fs.existsSync(file)) fs.unlinkSync(file)
    }catch(e){ await sock.sendMessage(jid,{text:'❌ Gagal, VPN 1.1.1.1 bos'},{quoted:msg}) }
    if(!isFree){ ld.count++; saveLim(); }
    return
   }
   let res=handle(text,id,pushName); if(res){
     await sock.sendMessage(jid,{text:res},{quoted:msg});
     if(!isFree &&!['/limit','/buylimit'].some(x=>text.toLowerCase().startsWith(x))){ ld.count++; saveLim(); }
   }
  }catch(e){ console.log(e.message) }
 })
}
start()
