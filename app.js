{
const $=i=>document.getElementById(i);
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const TYPES=[['entrada','Entrada'],['saida_almoco','Intervalo'],['volta_almoco','Segunda entrada'],['saida','Saída final']];
const TL=Object.fromEntries(TYPES.concat([['extra','Registro extra']]));
const pad=n=>String(n).padStart(2,'0');
const dkey=d=>d.getFullYear()+'-'+pad(d.getMonth()+1)+'-'+pad(d.getDate());
const mkey=d=>d.getFullYear()+'-'+pad(d.getMonth()+1);
const hm=ts=>{const d=new Date(ts);return pad(d.getHours())+':'+pad(d.getMinutes())};
const hms=ts=>{const d=new Date(ts);return pad(d.getHours())+':'+pad(d.getMinutes())+':'+pad(d.getSeconds())};
const OBS={atestado:'Atestado',justificada:'Falta justificada',falta:'Falta',outro:'Observação'};const ABONA=t=>t==='atestado'||t==='justificada';
const toMin=s=>{const[a,b]=String(s||'0:0').split(':');return(+a)*60+(+b)};
const fmtM=m=>{const s=m<0?'-':'';m=Math.abs(Math.round(m));return s+Math.floor(m/60)+'h'+pad(m%60)};
const DEF={start:'08:00',lunchOut:'12:00',lunchIn:'13:00',end:'17:00',hours:'08:00',tol:10};
const SF=['start','lunchOut','lunchIn','end','hours'];
const fromMin=m=>{m=Math.max(0,Math.round(m));return pad(Math.floor(m/60)%24)+':'+pad(m%60)};
const calcHours=s=>{const a=toMin(s.lunchOut)-toMin(s.start),b=toMin(s.end)-toMin(s.lunchIn);return(s.lunchOut&&s.lunchIn)?fromMin(Math.max(0,a)+Math.max(0,b)):fromMin(toMin(s.end)-toMin(s.start))};
const baseSched=()=>({...DEF,...cfg});
const schedOf=id=>{const st=staff.find(x=>x.id===id);return st&&st.sched?{...baseSched(),...st.sched}:baseSched()};
const schedTxt=s=>s.start+'–'+s.lunchOut+' · '+s.lunchIn+'–'+s.end+' ('+fmtM(toMin(s.hours))+')';
let cfg={...DEF},staff=[],today=[],repData=[],repNotes=[],curDay=dkey(new Date()),kTok=null,gTok=null,mTok=null,gFromKiosk=false;

/* ---------- Supabase ---------- */
const CONF=window.PONTO_CONFIG||{};
const URLB=String(CONF.url||'').replace(/\/+$/,''),KEY=CONF.key||'';
const configured=/^https:\/\/.+/.test(URLB)&&KEY.length>20;
const HDR=()=>KEY.startsWith('eyJ')?{apikey:KEY,Authorization:'Bearer '+KEY}:{apikey:KEY};
const ERR={SENHA_INCORRETA:'Senha incorreta.',PIN_INCORRETO:'PIN incorreto.',BLOQUEADO:'Muitas tentativas erradas. Aguarde 15 minutos.',PIN_EM_USO:'Esse PIN já está em uso. Escolha outro.',PIN_INVALIDO:'O PIN precisa ter de 4 a 6 números.',USUARIO_INVALIDO:'Usuário inválido. Use letras, números e ponto.',USUARIO_EM_USO:'Esse usuário já existe. Escolha outro.',SESSAO_EXPIRADA:'Sua sessão expirou. Entre de novo.',SEM_PERMISSAO:'Sem permissão para isso.'};
const errMsg=e=>ERR[e&&e.code]||'Sem conexão com o sistema. Verifique a internet.';
async function rpc(fn,args){
  if(!configured)throw{code:'CONFIG'};
  let r;try{r=await fetch(URLB+'/rest/v1/rpc/'+fn,{method:'POST',headers:{...HDR(),'Content-Type':'application/json'},body:JSON.stringify(args||{})})}catch(e){throw{code:'REDE'}}
  const t=await r.text();let j=null;try{j=t?JSON.parse(t):null}catch(e){}
  if(!r.ok){const code=Object.keys(ERR).find(k=>j&&String(j.message||'').includes(k))||'ERRO';if(code==='SESSAO_EXPIRADA')onExpired();throw{code}}
  if(j&&j.erro)throw{code:j.erro};
  return j;
}
async function uploadFoto(blob){
  const d=new Date(),name=mkey(d)+'/'+(crypto.randomUUID?crypto.randomUUID():Date.now()+'-'+Math.random().toString(36).slice(2))+'.jpg';
  const r=await fetch(URLB+'/storage/v1/object/ponto-fotos/'+name,{method:'POST',headers:{...HDR(),'Content-Type':'image/jpeg','x-upsert':'false'},body:blob});
  if(!r.ok)throw{code:'FOTO'};return name;
}
const photoUrl=p=>p.photo?URLB+'/storage/v1/object/public/ponto-fotos/'+p.photo.split('/').map(encodeURIComponent).join('/'):'';
const mapB=b=>({id:b.id,staffId:b.staffId,name:b.name,type:b.type,ts:Date.parse(b.ts),date:b.date,photo:b.photo});
const lsGet=k=>{try{return localStorage.getItem(k)}catch(e){return null}};
const lsSet=(k,v)=>{try{v?localStorage.setItem(k,v):localStorage.removeItem(k)}catch(e){}};
function applyDados(d){cfg={...DEF,...(d.config||{})};staff=(d.equipe||[]);fillCfg();renderTeam();fillStaffSel()}

/* ---------- relógio ---------- */
const tick=()=>{const d=new Date();$('lClock').textContent=pad(d.getHours())+':'+pad(d.getMinutes())+':'+pad(d.getSeconds());$('clock').innerHTML=pad(d.getHours())+':'+pad(d.getMinutes())+'<small>'+pad(d.getSeconds())+'</small>';greet(d);{const t=d.toLocaleDateString('pt-BR',{weekday:'long',day:'numeric',month:'long'});$('date').textContent=t.charAt(0).toUpperCase()+t.slice(1)}if(dkey(d)!==curDay){curDay=dkey(d);if(!$('admin').hidden)loadToday()}};
setTimeout(()=>{tick();setInterval(tick,1000)},0);

/* ---------- saudação e clima ---------- */
const part=h=>h<5?'Boa noite':h<12?'Bom dia':h<18?'Boa tarde':'Boa noite';
const MSG={'Bom dia':'Que seu dia seja leve e cheio de bons atendimentos.','Boa tarde':'Força total na segunda metade do dia!','Boa noite':'Obrigado pela dedicação de hoje. Bom descanso!'};
let lastPart='';
function greet(d){const p=part(d.getHours());if(p===lastPart)return;lastPart=p;$('kHello').textContent=p+'!';$('kMsg').textContent='Bem-vindo à Salute. '+MSG[p]}
const IC={
 sun:'<svg viewBox="0 0 64 64"><circle cx="32" cy="32" r="13" fill="#ffd54a"/><g stroke="#ffd54a" stroke-width="4" stroke-linecap="round"><path d="M32 6v7M32 51v7M6 32h7M51 32h7M13.6 13.6l5 5M45.4 45.4l5 5M13.6 50.4l5-5M45.4 18.6l5-5"/></g></svg>',
 suncloud:'<svg viewBox="0 0 64 64"><circle cx="24" cy="24" r="11" fill="#ffd54a"/><g stroke="#ffd54a" stroke-width="3.5" stroke-linecap="round"><path d="M24 4v6M4 24h6M10 10l4 4M38 10l-4 4"/></g><path d="M22 50h28a10 10 0 0 0 0-20 14 14 0 0 0-26-2 11 11 0 0 0-2 22z" fill="#fff"/></svg>',
 cloud:'<svg viewBox="0 0 64 64"><path d="M16 48h32a11 11 0 0 0 0-22 15 15 0 0 0-28-3 12 12 0 0 0-4 25z" fill="#fff"/></svg>',
 rain:'<svg viewBox="0 0 64 64"><path d="M16 40h32a11 11 0 0 0 0-22 15 15 0 0 0-28-3 12 12 0 0 0-4 25z" fill="#fff"/><g stroke="#9fe7ff" stroke-width="4" stroke-linecap="round"><path d="M22 46l-3 8M33 46l-3 8M44 46l-3 8"/></g></svg>',
 storm:'<svg viewBox="0 0 64 64"><path d="M16 38h32a11 11 0 0 0 0-22 15 15 0 0 0-28-3 12 12 0 0 0-4 25z" fill="#fff"/><path d="M34 40l-8 12h8l-4 10 12-15h-8l4-7z" fill="#ffd54a"/></svg>',
 moon:'<svg viewBox="0 0 64 64"><path d="M40 10a22 22 0 1 0 14 34A18 18 0 0 1 40 10z" fill="#fff4c2"/></svg>'};
const WMO=c=>c===0?'Céu limpo':c===1?'Poucas nuvens':c===2?'Parcialmente nublado':c===3?'Nublado':c<=48?'Neblina':c<=57?'Garoa':c<=67?'Chuva':c<=77?'Chuva':c<=82?'Pancadas de chuva':'Trovoadas';
function wxIcon(c,night){c=(c||'').toLowerCase();
 if(/trovo/.test(c))return IC.storm;if(/chuv|garoa|pancada/.test(c))return IC.rain;
 if(/nublado|neblina/.test(c))return IC.cloud;if(/nuve/.test(c))return night?IC.moon:IC.suncloud;return night?IC.moon:IC.sun}
async function loadWx(){
  try{const r=await fetch('https://api.open-meteo.com/v1/forecast?latitude=-6.60&longitude=-39.06&current=temperature_2m,relative_humidity_2m,apparent_temperature,weather_code,is_day&timezone=America%2FFortaleza');
    const j=await r.json(),c=j.current;if(!c||typeof c.temperature_2m!=='number')throw 0;
    const cond=WMO(c.weather_code);
    $('wxIco').innerHTML=wxIcon(cond,!c.is_day);$('wxT').textContent=Math.round(c.temperature_2m)+'°';$('wxC').textContent='Cedro · '+cond;
    $('wxS').textContent='sensação '+Math.round(c.apparent_temperature)+'° · umidade '+Math.round(c.relative_humidity_2m)+'% · atualizado às '+hm(Date.now());$('wx').hidden=false;
  }catch(e){}
}
loadWx();setInterval(loadWx,30*60e3);

/* ---------- arrastar para cima ---------- */
{const k=$('knob');let y0=null,dy=0;const TH=110;
 const end=()=>{if(y0===null)return;k.classList.remove('drag','hot');const go=dy<-TH;y0=null;k.style.transform='';dy=0;if(go)openPunch()};
 k.addEventListener('pointerdown',e=>{y0=e.clientY;dy=0;k.classList.add('drag');k.setPointerCapture(e.pointerId)});
 k.addEventListener('pointermove',e=>{if(y0===null)return;dy=Math.min(0,Math.max(-170,e.clientY-y0));k.style.transform='translateY('+dy+'px)';k.classList.toggle('hot',dy<-TH)});
 k.addEventListener('pointerup',end);k.addEventListener('pointercancel',end);
 k.addEventListener('click',e=>{if(e.detail===0){openPunch();return}if(!$('punch').hidden)return;$('shint').textContent='Arraste o botão para cima ↑';k.animate&&k.animate([{transform:'translateY(0)'},{transform:'translateY(-26px)'},{transform:'translateY(0)'}],{duration:500,easing:'ease-out'})});}

/* ---------- bater o ponto ---------- */
let kFails=0,sel=null,stream=null,camTimer=null,busy=false;
const dots=()=>{const n=$('pPin').value.length;$('pDots').innerHTML=Array.from({length:Math.max(4,n)},(_,i)=>'<i class="'+(i<n?'f':'')+'"></i>').join('')};
const stopCam=()=>{clearInterval(camTimer);camTimer=null;if(stream){stream.getTracks().forEach(t=>t.stop());stream=null}$('pVid').srcObject=null};
function closePunch(){stopCam();$('punch').hidden=true;sel=null;busy=false}
function openPunch(){
  if($('kiosk').hidden)return;sel=null;busy=false;$('pName').textContent='Digite seu PIN';$('pPin').value='';dots();
  pinOkClear();$('pHelp').hidden=kFails<3;$('pForm').hidden=false;$('pPad').hidden=false;$('pCam').hidden=true;$('pDone').hidden=true;$('punch').hidden=false;
}
$('pCancel').addEventListener('click',closePunch);
const pinErr=(m,sub)=>{$('pErr').textContent=m;if(sub){const x=document.createElement('small');x.textContent=sub;$('pErr').appendChild(x)}$('pErr').hidden=false;document.querySelector('#punch .in').classList.add('isbad');
  kFails++;$('pHelp').hidden=kFails<3};
const pinOkClear=()=>{$('pErr').hidden=true;document.querySelector('#punch .in').classList.remove('isbad')};
function checkPhoto(c0){const w=160,r=Math.min(1,w/Math.max(c0.width,c0.height));const c=document.createElement('canvas');c.width=Math.max(8,Math.round(c0.width*r));c.height=Math.max(8,Math.round(c0.height*r));const x=c.getContext('2d');x.drawImage(c0,0,0,c.width,c.height);
  const d=x.getImageData(0,0,c.width,c.height).data,W=c.width,H=c.height,g=new Float32Array(W*H);let sum=0;for(let i=0;i<W*H;i++){g[i]=.299*d[i*4]+.587*d[i*4+1]+.114*d[i*4+2];sum+=g[i]}
  const mean=sum/(W*H);let n=0,m1=0,m2=0;for(let y=1;y<H-1;y++)for(let k=1;k<W-1;k++){const i=y*W+k,l=4*g[i]-g[i-1]-g[i+1]-g[i-W]-g[i+W];m1+=l;m2+=l*l;n++}
  const v=n?m2/n-(m1/n)**2:0;
  if(c0.width<120||c0.height<120)return'A foto ficou pequena demais.';
  if(mean<45)return'A foto ficou escura demais.';if(mean>228)return'A foto ficou clara demais.';if(v<18)return'A foto ficou borrada.';return null}
function toCanvas(src,w,h,max){const r=Math.min(1,max/Math.max(w,h));const c=document.createElement('canvas');c.width=Math.round(w*r);c.height=Math.round(h*r);c.getContext('2d').drawImage(src,0,0,c.width,c.height);return c}
async function pinSubmit(){
  if(busy)return;const p=$('pPin').value.trim();if(p.length<4){pinErr('Digite seu PIN completo.','O PIN tem de 4 a 6 números.');return}
  busy=true;$('pShoot').textContent='…';
  try{
    const r=await rpc('ponto_identificar',{p_token:kTok,p_pin:p});
    if(r.gestor){const g=await rpc('ponto_login',{p_usuario:'gestor',p_senha:p});gTok=g.token;gFromKiosk=true;closePunch();kFails=0;await openAdmin();return}
    sel={id:r.staff_id,name:r.nome,type:r.tipo,pin:p};pinOkClear();
    $('pName').textContent=part(new Date().getHours())+', '+String(r.nome).split(' ')[0]+'!';
    $('pPad').hidden=true;$('pCam').hidden=false;$('pCamMsg').textContent='Olhe para a câmera. Ponto de '+(TL[r.tipo]||'')+'.';
    startCam();
  }catch(e){pinErr(e.code==='PIN_INCORRETO'?'PIN incorreto.':errMsg(e),'Ponto NÃO registrado. Digite de novo.');$('pPin').value='';dots()}
  finally{busy=false;$('pShoot').textContent='OK'}
}
async function startCam(){
  $('pCount').textContent='';$('pSnap').hidden=true;
  try{
    stream=await navigator.mediaDevices.getUserMedia({video:{facingMode:'user',width:{ideal:720},height:{ideal:720}},audio:false});
    $('pVid').srcObject=stream;await $('pVid').play().catch(()=>{});
    let n=3;$('pCount').textContent=n;
    camTimer=setInterval(()=>{n--;if(n>0){$('pCount').textContent=n}else{clearInterval(camTimer);camTimer=null;$('pCount').textContent='';snapVideo()}},1000);
  }catch(e){stopCam();$('pCamMsg').textContent='Não consegui abrir a câmera aqui. Toque no botão para tirar a foto.';$('pSnap').hidden=false}
}
function snapVideo(){const v=$('pVid');if(!v.videoWidth){$('pSnap').hidden=false;return}const c=toCanvas(v,v.videoWidth,v.videoHeight,560);stopCam();finishPunch(c)}
$('pSnap').addEventListener('click',()=>{$('pFile').value='';$('pFile').click()});
$('pFile').addEventListener('change',async()=>{const f=$('pFile').files&&$('pFile').files[0];if(!f)return;
  try{const img=await new Promise((res,rej)=>{const i=new Image();i.onload=()=>res(i);i.onerror=rej;i.src=URL.createObjectURL(f)});finishPunch(toCanvas(img,img.naturalWidth,img.naturalHeight,560))}
  catch(e){pinErr('Não foi possível ler a foto.','Tente tirar outra.')}});
async function finishPunch(canvas){
  if(!sel)return;const s=sel;
  const bad=checkPhoto(canvas);
  if(bad){pinErr(bad+' Ponto NÃO registrado.','Fique de frente para a câmera, num lugar claro. Vamos tentar de novo.');setTimeout(()=>{if(sel===s&&!$('punch').hidden){pinOkClear();startCam()}},2500);return}
  $('pCamMsg').textContent='Salvando seu ponto…';
  try{
    const blob=await new Promise(res=>canvas.toBlob(res,'image/jpeg',.75));
    let path=null;try{path=await uploadFoto(blob)}catch(e){path=null}
    const r=await rpc('ponto_bater',{p_token:kTok,p_pin:s.pin,p_foto:path});
    const ts=Date.parse(r.ts);
    $('dImg').src=canvas.toDataURL('image/jpeg',.7);$('dTime').textContent=hms(ts);$('dHello').textContent=part(new Date(ts).getHours())+', '+String(r.nome).split(' ')[0]+'!';$('dMsg').textContent='Seu ponto de '+(TL[r.tipo]||'')+' foi registrado.'+(path?'':' (sem foto)');
    kFails=0;pinOkClear();$('pHelp').hidden=true;$('pForm').hidden=true;$('pDone').hidden=false;sel=null;
    setTimeout(()=>{if(!$('pDone').hidden)closePunch()},4000);
    refreshKiosk();
  }catch(e){pinErr('Erro: ponto NÃO registrado.',errMsg(e));$('pPad').hidden=false;$('pCam').hidden=true;$('pPin').value='';dots();sel=null}
}
$('pad').addEventListener('click',e=>{const b=e.target.closest('button[data-d]');if(!b)return;const d=b.dataset.d,v=$('pPin').value;
  if(d==='ok'){pinSubmit();return}if(d==='del'){$('pPin').value=v.slice(0,-1)}else if(v.length<6){$('pPin').value=v+d}dots()});
document.addEventListener('keydown',e=>{if($('punch').hidden||$('pForm').hidden||$('pPad').hidden)return;if(/^\d$/.test(e.key)&&$('pPin').value.length<6){$('pPin').value+=e.key;dots()}else if(e.key==='Backspace'){$('pPin').value=$('pPin').value.slice(0,-1);dots()}else if(e.key==='Enter'){e.preventDefault();pinSubmit()}else if(e.key==='Escape'){closePunch()}});
$('pDone').addEventListener('click',closePunch);
async function refreshKiosk(){if(!kTok)return;try{const d=await rpc('ponto_dados',{p_token:kTok});$('status').textContent='Conectado · '+d.batidas_hoje+' registro(s) hoje'}catch(e){if(e.code!=='SESSAO_EXPIRADA')$('status').textContent='Sem conexão com o sistema. Verifique a internet.'}}
setInterval(()=>{if(!$('kiosk').hidden)refreshKiosk()},60e3);

/* ---------- login e telas ---------- */
const slug=t=>String(t||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[^a-z0-9]+/g,'.').replace(/^\.|\.$/g,'');
let idle=null,lFails=0;
const bump=()=>{clearTimeout(idle);if($('kiosk').hidden&&(gTok||mTok))idle=setTimeout(logout,180000)};
document.addEventListener('pointerdown',bump,true);document.addEventListener('keydown',bump,true);
function show(id){for(const x of['login','kiosk','admin','mine'])$(x).hidden=x!==id;bump()}
function logout(){
  clearTimeout(idle);if(gTok)rpc('ponto_sair',{p_token:gTok}).catch(()=>{});if(mTok)rpc('ponto_sair',{p_token:mTok}).catch(()=>{});
  gTok=null;mTok=null;me=null;mData=[];repData=[];repNotes=[];staff=[];$('mRows').innerHTML='';$('repRows').innerHTML='';$('todayRows').innerHTML='';$('mDetail').hidden=true;$('detail').hidden=true;
  closePunch();$('pinBox').hidden=true;$('lUser').value='';$('lPass').value='';$('lErr').hidden=true;lFails=0;$('lHelp').hidden=true;
  if(kTok){show('kiosk');refreshKiosk()}else show('login');
}
function onExpired(){if(gTok||mTok){gTok=null;mTok=null;logout()}else if(kTok){kTok=null;lsSet('pontoToken',null);show('login')}}
const lErr=m=>{$('lErr').textContent=m;$('lErr').hidden=false;$('lPass').value='';$('lPass').focus();lFails++;$('lHelp').hidden=lFails<3};
async function doLogin(){
  const u=slug($('lUser').value),p=$('lPass').value.trim();if(!u||!p){lErr('Preencha usuário e senha.');return}
  $('lErr').hidden=true;$('lGo').disabled=true;
  try{
    const r=await rpc('ponto_login',{p_usuario:u,p_senha:p});lFails=0;$('lHelp').hidden=true;$('lPass').value='';
    if(r.papel==='ponto'){kTok=r.token;lsSet('pontoToken',kTok);show('kiosk');refreshKiosk()}
    else if(r.papel==='gestor'){gTok=r.token;gFromKiosk=false;await openAdmin()}
    else{mTok=r.token;const d=await rpc('ponto_dados',{p_token:mTok});applyDados(d);openMine(staff[0]||{id:r.staff_id,name:r.nome})}
  }catch(e){lErr(e.code==='SENHA_INCORRETA'?'Usuário ou senha incorretos.':errMsg(e))}
  finally{$('lGo').disabled=false}
}
$('lGo').addEventListener('click',doLogin);
$('lUser').addEventListener('keydown',e=>{if(e.key==='Enter')$('lPass').focus()});
$('lPass').addEventListener('keydown',e=>{if(e.key==='Enter')doLogin()});
$('kExit').addEventListener('click',()=>{$('pinIn').value='';$('pinErr').hidden=true;$('pinBox').hidden=false;$('pinIn').focus()});
$('pinCancel').addEventListener('click',()=>{$('pinBox').hidden=true});
const tryPin=async()=>{try{const g=await rpc('ponto_login',{p_usuario:'gestor',p_senha:$('pinIn').value.trim()});rpc('ponto_sair',{p_token:g.token}).catch(()=>{});rpc('ponto_sair',{p_token:kTok}).catch(()=>{});kTok=null;lsSet('pontoToken',null);$('pinBox').hidden=true;show('login')}catch(e){$('pinErr').textContent=e.code==='SENHA_INCORRETA'?'PIN incorreto.':errMsg(e);$('pinErr').hidden=false}};
$('pinOk').addEventListener('click',tryPin);$('pinIn').addEventListener('keydown',e=>{if(e.key==='Enter')tryPin()});
$('closeAdmin').addEventListener('click',logout);
document.querySelector('.tabs').addEventListener('click',e=>{const b=e.target.closest('button[data-t]');if(!b)return;for(const x of document.querySelectorAll('.tabs button'))x.setAttribute('aria-selected',x===b);for(const t of['today','report','team','cfg'])$('t-'+t).hidden=t!==b.dataset.t;if(b.dataset.t==='report')loadReport();if(b.dataset.t==='today')loadToday()});
async function reloadDados(){const d=await rpc('ponto_dados',{p_token:gTok});applyDados(d);return d}
async function openAdmin(){show('admin');try{await reloadDados();await loadToday()}catch(e){$('todayNote').textContent=errMsg(e)}}
setInterval(()=>{if(!$('admin').hidden&&!$('t-today').hidden)loadToday()},60e3);

/* ---------- hoje ---------- */
async function loadToday(){
  if(!gTok)return;try{const r=await rpc('ponto_mes',{p_token:gTok,p_mes:mkey(new Date()),p_staff:null});const d=dkey(new Date());today=(r.batidas||[]).map(mapB).filter(p=>p.date===d);renderToday()}catch(e){$('todayNote').textContent=errMsg(e)}
}
const countFor=id=>today.filter(p=>p.staffId===id).sort((a,b)=>a.ts-b.ts);
function renderToday(){
  const act=staff.filter(s=>s.active!==false).sort((a,b)=>a.name.localeCompare(b.name,'pt-BR'));
  $('todayRows').innerHTML=act.map(s=>{const l=countFor(s.id);const by=k=>{const p=l.find(x=>x.type===k);return p?hms(p.ts):'—'};return `<tr><td><b>${esc(s.name)}</b></td><td>${by('entrada')}</td><td>${by('saida_almoco')}</td><td>${by('volta_almoco')}</td><td>${by('saida')}</td><td><div class="thumbs">${l.map(p=>{const u=photoUrl(p);return `<div class="ph">${u?`<img src="${esc(u)}" alt="" loading="lazy">`:'<i></i>'}${esc(TL[p.type]||'')} ${hms(p.ts)}</div>`}).join('')}</div></td></tr>`}).join('');
  $('todayNote').textContent=act.length?'':'Cadastre a equipe na aba Equipe.';
}

/* ---------- relatório ---------- */
$('rMonth').value=mkey(new Date());
function fillStaffSel(){const v=$('rStaff').value;$('rStaff').innerHTML='<option value="">Todos</option>'+staff.slice().sort((a,b)=>a.name.localeCompare(b.name,'pt-BR')).map(s=>`<option value="${esc(s.id)}">${esc(s.name)}${s.active===false?' (inativo)':''}</option>`).join('');$('rStaff').value=v;const o=$('oStaff').value;$('oStaff').innerHTML='<option value="">Escolha…</option>'+staff.filter(s=>s.active!==false).sort((a,b)=>a.name.localeCompare(b.name,'pt-BR')).map(s=>`<option value="${esc(s.id)}">${esc(s.name)}</option>`).join('');$('oStaff').value=o}
async function loadReport(){
  if(!gTok)return;const m=$('rMonth').value;if(!m)return;
  $('repNote').textContent='Carregando…';
  try{const r=await rpc('ponto_mes',{p_token:gTok,p_mes:m,p_staff:null});repData=(r.batidas||[]).map(mapB);repNotes=(r.obs||[]);renderReport();$('repNote').textContent='Toque numa linha para ver as fotos, corrigir registros ou lançar observação.'}
  catch(e){$('repNote').textContent=errMsg(e)}
}
function dayRows(data,only,notes){
  const f=only!==undefined?only:$('rStaff').value,g={};
  const mk=(date,staffId,name)=>{const k=date+'|'+staffId;return g[k]=g[k]||{date,staffId,name,list:[],note:null}};
  for(const p of (data||repData)){if(f&&p.staffId!==f)continue;mk(p.date,p.staffId,p.name).list.push(p)}
  for(const n of (notes||repNotes)){if(f&&n.staffId!==f)continue;mk(n.date,n.staffId,n.name).note=n}
  return Object.values(g).map(r=>{
    r.list.sort((a,b)=>a.ts-b.ts);const by=k=>r.list.find(x=>x.type===k);
    let w=0;for(let i=0;i+1<r.list.length;i+=2)w+=(r.list[i+1].ts-r.list[i].ts)/60000;
    const sc=schedOf(r.staffId),exp=toMin(sc.hours),tol=+cfg.tol||0,mm=p=>{const d=new Date(p.ts);return d.getHours()*60+d.getMinutes()+d.getSeconds()/60};
    const dev=(p,ref,lateIsAfter)=>{if(!p)return 0;const x=lateIsAfter?mm(p)-toMin(ref):toMin(ref)-mm(p);return x>tol?Math.round(x):0};
    let late=dev(by('entrada')||r.list[0],sc.start,true)+dev(by('saida_almoco'),sc.lunchOut,false)+dev(by('volta_almoco'),sc.lunchIn,true)+dev(by('saida'),sc.end,false);
    let bal=null;if(r.list.length>=2){bal=w-exp;if(Math.abs(bal)<=tol)bal=0}
    const t=r.note&&r.note.type;
    if(ABONA(t)){bal=0;late=0}else if(t==='falta'&&r.list.length<2){bal=-exp}
    const nm=(staff.find(s=>s.id===r.staffId)||{}).name||r.name;
    return{...r,name:nm,e:by('entrada'),sa:by('saida_almoco'),va:by('volta_almoco'),s:by('saida'),w,bal,late}
  }).sort((a,b)=>a.date<b.date?-1:a.date>b.date?1:a.name.localeCompare(b.name,'pt-BR'));
}
const obsTxt=n=>n?(n.type==='outro'?'':OBS[n.type]||'')+(n.text?(n.type==='outro'?'':': ')+n.text:''):'';
function renderReport(){
  const rows=dayRows();
  const tw=rows.reduce((a,r)=>a+r.w,0),tb=rows.reduce((a,r)=>a+(r.bal||0),0),tl=rows.filter(r=>r.late).length;
  $('kpis').innerHTML=`<div><b>${fmtM(tw)}</b><span>trabalhadas</span></div><div><b>${fmtM(tb)}</b><span>saldo do banco de horas</span></div><div><b>${tl}</b><span>dia(s) com atraso</span></div><div><b>${rows.length}</b><span>dia(s) com registro</span></div>`;
  const t=p=>p?hms(p.ts):'—';
  $('repRows').innerHTML=rows.length?rows.map((r,i)=>`<tr class="click" data-i="${i}"><td>${esc(r.date.split('-').reverse().slice(0,2).join('/'))}</td><td>${esc(r.name)}</td><td>${t(r.e)}</td><td>${t(r.sa)}</td><td>${t(r.va)}</td><td>${t(r.s)}</td><td>${fmtM(r.w)}</td><td class="${r.bal==null?'':r.bal<0?'neg':'pos'}">${r.bal==null?'—':fmtM(r.bal)}</td><td class="${r.late?'neg':''}">${r.late?r.late+' min':'—'}</td><td>${r.note?`<b class="obs">${esc(obsTxt(r.note))}</b>`:'—'}</td></tr>`).join(''):'<tr><td colspan="10">Nenhum registro neste mês.</td></tr>';
  $('detail').hidden=true;
}
$('oSave').addEventListener('click',async()=>{const sid=$('oStaff').value,dt=$('oDate').value;if(!sid||!dt){$('oMsg').textContent='Escolha o funcionário e o dia.';return}
  try{await saveNote(dt,sid,$('oType').value,$('oText').value);$('oText').value='';$('oMsg').textContent='Salvo.';if(dt.slice(0,7)!==$('rMonth').value){$('rMonth').value=dt.slice(0,7)}await loadReport()}catch(e){$('oMsg').textContent=errMsg(e)}});
$('rLoad').addEventListener('click',loadReport);$('rMonth').addEventListener('change',loadReport);$('rStaff').addEventListener('change',renderReport);
$('repRows').addEventListener('click',e=>{const tr=e.target.closest('tr[data-i]');if(!tr)return;const r=dayRows()[+tr.dataset.i];if(!r)return;
  $('detail').innerHTML=`<h3 style="font-size:20px;margin-bottom:10px">${esc(r.name)} · ${esc(r.date.split('-').reverse().join('/'))}</h3><div class="thumbs">${r.list.map(p=>{const u=photoUrl(p);return `<div class="ph">${u?`<a href="${esc(u)}" target="_blank" rel="noopener"><img src="${esc(u)}" alt=""></a>`:'<i></i>'}${esc(TL[p.type]||'')} ${hms(p.ts)}<button data-del="${esc(p.id)}">Apagar</button></div>`}).join('')||'<p class="note">Sem batidas neste dia.</p>'}</div>
  <div class="form" style="margin-top:14px"><div><label for="dType">Observação do dia</label><select id="dType"><option value="">Nenhuma</option>${Object.entries({atestado:'Atestado',justificada:'Falta justificada',falta:'Falta',outro:'Só observação'}).map(([k,v])=>`<option value="${k}"${r.note&&r.note.type===k?' selected':''}>${v}</option>`).join('')}</select></div><div><label for="dText">Texto</label><input type="text" id="dText" maxlength="200" value="${esc(r.note&&r.note.text||'')}"></div></div>
  <p><button class="btn pri" id="dSave" data-date="${esc(r.date)}" data-staff="${esc(r.staffId)}">Salvar observação</button></p><p class="note" id="delMsg"></p>`;
  $('detail').hidden=false;$('detail').scrollIntoView({block:'nearest'})});
async function saveNote(date,staffId,type,text){await rpc('ponto_salvar_obs',{p_token:gTok,p_staff:staffId,p_dia:date,p_tipo:type||'',p_texto:String(text||'').trim()})}
$('detail').addEventListener('click',async e=>{const sv=e.target.closest('#dSave');if(sv){try{await saveNote(sv.dataset.date,sv.dataset.staff,$('dType').value,$('dText').value);await loadReport()}catch(err){$('delMsg').textContent=errMsg(err)}return}
  const b=e.target.closest('button[data-del]');if(!b)return;
  if(b.dataset.confirm!=='1'){b.dataset.confirm='1';b.textContent='Confirmar?';return}
  try{await rpc('ponto_apagar_batida',{p_token:gTok,p_id:b.dataset.del});await loadReport()}catch(err){$('delMsg').textContent=errMsg(err)}});
function baixar(nome,texto){const a=document.createElement('a');a.href=URL.createObjectURL(new Blob(['\ufeff'+texto],{type:'text/csv;charset=utf-8'}));a.download=nome;document.body.appendChild(a);a.click();setTimeout(()=>{URL.revokeObjectURL(a.href);a.remove()},1000)}
$('rCsv').addEventListener('click',()=>{
  const rows=dayRows();const q=v=>'"'+String(v).replace(/"/g,'""')+'"';const t=p=>p?hms(p.ts):'';
  const csv=['Data;Funcionário;Entrada;Intervalo;Segunda entrada;Saída final;Trabalhado;Saldo;Atraso / saída antecipada (min);Observação'].concat(rows.map(r=>[r.date.split('-').reverse().join('/'),r.name,t(r.e),t(r.sa),t(r.va),t(r.s),fmtM(r.w),r.bal==null?'':fmtM(r.bal),r.late||'',obsTxt(r.note)].map(q).join(';'))).join('\r\n');
  baixar('ponto-'+$('rMonth').value+'.csv',csv);
});

/* ---------- meu ponto ---------- */
let me=null,mData=[],mNotes=[];
function openMine(st){me=st;show('mine');$('mTitle').textContent=st.name;$('mSched').textContent='Sua jornada: '+schedTxt(schedOf(st.id));$('mMonth').value=mkey(new Date());mLoad()}
$('mExit').addEventListener('click',logout);
async function mLoad(){
  if(!mTok||!me)return;const m=$('mMonth').value;if(!m)return;$('mNote').textContent='Carregando…';
  try{const r=await rpc('ponto_mes',{p_token:mTok,p_mes:m,p_staff:null});mData=(r.batidas||[]).map(mapB);mNotes=r.obs||[];mRender();$('mNote').textContent='Toque num dia para ver as fotos.'}
  catch(e){$('mNote').textContent=errMsg(e)}}
$('mMonth').addEventListener('change',mLoad);
function mRender(){
  const rows=dayRows(mData,me.id,mNotes);const t=p=>p?hms(p.ts):'—';
  const tw=rows.reduce((a,r)=>a+r.w,0),tb=rows.reduce((a,r)=>a+(r.bal||0),0),tl=rows.filter(r=>r.late).length;
  $('mKpis').innerHTML=`<div><b>${fmtM(tw)}</b><span>trabalhadas</span></div><div><b>${fmtM(tb)}</b><span>saldo do banco de horas</span></div><div><b>${tl}</b><span>dia(s) com atraso</span></div><div><b>${rows.length}</b><span>dia(s) trabalhados</span></div>`;
  $('mRows').innerHTML=rows.length?rows.map((r,i)=>`<tr class="click" data-i="${i}"><td>${esc(r.date.split('-').reverse().slice(0,2).join('/'))}</td><td>${t(r.e)}</td><td>${t(r.sa)}</td><td>${t(r.va)}</td><td>${t(r.s)}</td><td>${fmtM(r.w)}</td><td class="${r.bal==null?'':r.bal<0?'neg':'pos'}">${r.bal==null?'—':fmtM(r.bal)}</td><td class="${r.late?'neg':''}">${r.late?r.late+' min':'—'}</td><td>${r.note?esc(obsTxt(r.note)):'—'}</td></tr>`).join(''):'<tr><td colspan="9">Nenhum registro neste mês.</td></tr>';
  $('mDetail').hidden=true}
$('mRows').addEventListener('click',e=>{const tr=e.target.closest('tr[data-i]');if(!tr)return;const r=dayRows(mData,me.id,mNotes)[+tr.dataset.i];if(!r)return;
  $('mDetail').innerHTML=`<h3 style="font-size:20px;margin-bottom:10px">${esc(r.date.split('-').reverse().join('/'))}</h3><div class="thumbs">${r.list.map(p=>{const u=photoUrl(p);return `<div class="ph">${u?`<img src="${esc(u)}" alt="">`:'<i></i>'}${esc(TL[p.type]||'')} ${hms(p.ts)}</div>`}).join('')}</div>${r.note?`<p style="margin-top:10px"><b>Observação:</b> ${esc(obsTxt(r.note))}</p>`:''}`;
  $('mDetail').hidden=false;$('mDetail').scrollIntoView({block:'nearest'})});

/* ---------- equipe ---------- */
const okPin=p=>/^\d{4,6}$/.test(p);
const tErr=m=>{$('teamErr').textContent=m;$('teamErr').hidden=!m};
let openSched=null;
function renderTeam(){const l=staff.filter(s=>s.active!==false).sort((a,b)=>a.name.localeCompare(b.name,'pt-BR'));$('teamList').innerHTML=l.length?l.map(s=>`<div style="flex-wrap:wrap"><b style="flex:1 1 140px">${esc(s.name)}<br><span class="note" style="font-weight:400">usuário: ${esc(s.login||'')} · ${esc(schedTxt(schedOf(s.id)))}${s.sched?'':' · padrão'}</span></b><span class="row" style="flex:1 1 260px;gap:8px"><input type="password" inputmode="numeric" maxlength="6" autocomplete="off" placeholder="Novo PIN" data-pinfor="${esc(s.id)}" aria-label="Novo PIN de ${esc(s.name)}" style="flex:1 1 110px"><button class="btn" data-setpin="${esc(s.id)}" style="flex:none">Salvar PIN</button><button class="btn" data-sched="${esc(s.id)}" style="flex:none">Jornada</button><button class="btn del" data-rm="${esc(s.id)}" style="flex:none">Remover</button></span>${openSched===s.id?schedEditor(s):''}</div>`).join(''):'<p class="note">Nenhum funcionário cadastrado.</p>'}
function schedEditor(s){const c=schedOf(s.id),L={start:'Entrada',lunchOut:'Intervalo',lunchIn:'Segunda entrada',end:'Saída final',hours:'Total de horas'};return `<div class="schedBox" style="flex-basis:100%;display:grid;grid-template-columns:repeat(auto-fit,minmax(120px,1fr));gap:10px;padding-top:10px">${SF.map(f=>`<div><label style="font-size:13px;color:var(--mute);font-weight:600" for="sc-${esc(s.id)}-${f}">${L[f]}</label><input type="time" id="sc-${esc(s.id)}-${f}" data-f="${f}" value="${esc(c[f])}"></div>`).join('')}<div class="row" style="grid-column:1/-1"><button class="btn pri" data-savesched="${esc(s.id)}">Salvar jornada</button>${s.sched?`<button class="btn" data-defsched="${esc(s.id)}">Usar jornada padrão</button>`:''}</div></div>`}
const saveStaff=(s,over)=>rpc('ponto_salvar_funcionario',{p_token:gTok,p_id:s.id,p_nome:s.name,p_usuario:s.login,p_pin:null,p_jornada:s.sched||null,p_ativo:true,...over});
$('newName').addEventListener('input',()=>{if(!$('newLogin').dataset.t)$('newLogin').value=slug($('newName').value.split(' ')[0])});
$('newLogin').addEventListener('input',()=>{$('newLogin').dataset.t=$('newLogin').value?'1':''});
$('addStaff').addEventListener('click',async()=>{const n=$('newName').value.trim(),p=$('newPin').value.trim(),lg=slug($('newLogin').value||n.split(' ')[0]);if(!n)return;if(!okPin(p)){tErr('O PIN precisa ter de 4 a 6 números.');return}tErr('');$('addStaff').disabled=true;
  try{await rpc('ponto_salvar_funcionario',{p_token:gTok,p_id:null,p_nome:n,p_usuario:lg,p_pin:p,p_jornada:null,p_ativo:true});$('newName').value='';$('newLogin').value='';$('newLogin').dataset.t='';$('newPin').value='';await reloadDados();renderToday()}catch(e){tErr(errMsg(e))}$('addStaff').disabled=false});
$('newName').addEventListener('keydown',e=>{if(e.key==='Enter')$('newPin').focus()});
$('newPin').addEventListener('keydown',e=>{if(e.key==='Enter')$('addStaff').click()});
$('teamList').addEventListener('click',async e=>{
  const find=id=>staff.find(x=>x.id===id);
  const sp=e.target.closest('button[data-setpin]');if(sp){const inp=document.querySelector(`input[data-pinfor="${CSS.escape(sp.dataset.setpin)}"]`);const p=inp.value.trim();if(!okPin(p)){tErr('O PIN precisa ter de 4 a 6 números.');return}tErr('');try{await saveStaff(find(sp.dataset.setpin),{p_pin:p});inp.value='';sp.textContent='PIN salvo';setTimeout(()=>sp.textContent='Salvar PIN',2000)}catch(err){tErr(errMsg(err))}return}
  const sb=e.target.closest('button[data-sched]');if(sb){openSched=openSched===sb.dataset.sched?null:sb.dataset.sched;renderTeam();return}
  const ss=e.target.closest('button[data-savesched]');if(ss){const box=ss.closest('.schedBox');try{await saveStaff(find(ss.dataset.savesched),{p_jornada:readSched(box,baseSched())});openSched=null;tErr('');await reloadDados()}catch(err){tErr(errMsg(err))}return}
  const ds=e.target.closest('button[data-defsched]');if(ds){try{await saveStaff(find(ds.dataset.defsched),{p_jornada:null});openSched=null;await reloadDados()}catch(err){tErr(errMsg(err))}return}
  const b=e.target.closest('button[data-rm]');if(!b)return;if(b.dataset.confirm!=='1'){b.dataset.confirm='1';b.textContent='Confirmar remoção';return}
  try{await saveStaff(find(b.dataset.rm),{p_ativo:false});await reloadDados();renderToday()}catch(err){tErr(errMsg(err))}});

/* ---------- ajustes ---------- */
function readSched(box,fb){const o={};for(const f of SF){const v=box.querySelector('[data-f="'+f+'"]').value;o[f]=v||fb[f]}return o}
document.addEventListener('change',e=>{const i=e.target;if(!i.dataset||!i.dataset.f||i.dataset.f==='hours')return;const box=i.closest('#cSched,.schedBox');if(!box)return;const o={};for(const f of SF)o[f]=box.querySelector('[data-f="'+f+'"]').value;box.querySelector('[data-f="hours"]').value=calcHours(o)});
function fillCfg(){if(document.activeElement&&document.activeElement.closest&&document.activeElement.closest('#t-cfg'))return;const b=baseSched();for(const f of SF)document.querySelector('#cSched [data-f="'+f+'"]').value=b[f];$('cTol').value=b.tol}
$('cSave').addEventListener('click',async()=>{
  const n={...readSched($('cSched'),DEF),tol:+$('cTol').value||0,pin:$('cPin').value.trim(),kiosk:$('cKiosk').value.trim()};
  try{await rpc('ponto_salvar_ajustes',{p_token:gTok,p_cfg:n});$('cPin').value='';$('cKiosk').value='';$('cOk').textContent='Salvo.'+(n.kiosk?' Os celulares do ponto precisam entrar de novo com a senha nova.':'');$('cOk').hidden=false;setTimeout(()=>$('cOk').hidden=true,4000);await reloadDados();if(repData.length)renderReport()}
  catch(e){$('cOk').textContent=errMsg(e);$('cOk').hidden=false}});

/* ---------- início ---------- */
(async()=>{
  if(!configured){$('lStatus').textContent='Falta configurar o arquivo config.js com o endereço e a chave do Supabase.';show('login');return}
  $('lStatus').textContent='Ponto: usuário "ponto". Gestor: usuário "gestor". Funcionário: seu usuário e PIN.';
  const t=lsGet('pontoToken');
  if(t){kTok=t;try{const d=await rpc('ponto_dados',{p_token:kTok});if(d.papel!=='ponto')throw{code:'SESSAO_EXPIRADA'};show('kiosk');$('status').textContent='Conectado · '+d.batidas_hoje+' registro(s) hoje';return}catch(e){if(e.code==='SESSAO_EXPIRADA'){kTok=null;lsSet('pontoToken',null)}else{show('kiosk');$('status').textContent='Sem conexão com o sistema. Verifique a internet.';return}}}
  show('login');
})();
}
