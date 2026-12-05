import React,{useState,useRef,useEffect} from 'react';
export default function MQ_AI({staffId}){
 const storageKey='mq_ai_device_v1:'+staffId;
 const [code,setCode]=useState(()=>{try{return localStorage.getItem(storageKey)||''}catch{return ''}}),[q,setQ]=useState(''),[answer,setAnswer]=useState(''),[busy,setBusy]=useState(false),[err,setErr]=useState(''),[mode,setMode]=useState('chat'),[status,setStatus]=useState('checking'),[camera,setCamera]=useState(false);
 const [source,setSource]=useState(''),[picture,setPicture]=useState(null);
 const [links,setLinks]=useState([]);
 const abort=useRef(null),video=useRef(null),stream=useRef(null),recognition=useRef(null);
 const localDevelopment = import.meta.env.DEV && ['localhost', '127.0.0.1'].includes(window.location.hostname);
 const endpoint = import.meta.env.VITE_MQ_AI_STAFF_URL || (localDevelopment
  ? 'http://127.0.0.1:18766'
  : 'https://desktop-0fjhpmj.tail32631d.ts.net:8443');
 const chatUrl = new URL('/chat', endpoint);
 const secureEndpoint = chatUrl.protocol === 'https:' ||
  (localDevelopment && chatUrl.origin === 'http://127.0.0.1:18766');
 function stopCamera(){stream.current?.getTracks().forEach(t=>t.stop());stream.current=null;setCamera(false)}
 useEffect(()=>{let active=true;async function check(){try{const r=await fetch(new URL('/health',endpoint),{signal:AbortSignal.timeout(6000),cache:'no-store'});const d=await r.json();if(active)setStatus(r.ok&&d.ready?'online':'offline')}catch{if(active)setStatus('offline')}}check();const timer=setInterval(check,60000);return()=>{active=false;clearInterval(timer);abort.current?.abort();stream.current?.getTracks().forEach(t=>t.stop());recognition.current?.abort();window.speechSynthesis?.cancel()}},[endpoint]);
 function speak(text){if(!window.speechSynthesis)return;window.speechSynthesis.cancel();const u=new SpeechSynthesisUtterance(text);u.lang='hi-IN';window.speechSynthesis.speak(u)}
 const conversation = useRef([]);

 function permission(name, message) {
  try {
   const key = storageKey + ':' + name;
   const saved = localStorage.getItem(key);
   if (saved !== null) return saved === 'yes';
   const allowed = window.confirm(message);
   localStorage.setItem(key, allowed ? 'yes' : 'no');
   return allowed;
  } catch {
   return false;
  }
 }

 async function send(event, spoken) {
  event?.preventDefault();
  const question = (typeof spoken === 'string' ? spoken : q).trim();
  if (abort.current || !question) return;
  setErr('');
  if (!secureEndpoint) {
   setErr('HTTPS required');
   return;
  }

  const token = code || window.prompt('पहली बार MQ_AI डिवाइस अधिकृत करें:')?.trim();
  if (!token) return;
  const cloud = permission('cloud', 'ज़रूरत पर सवाल और इस चैट की पिछली बातचीत Cloud AI को भेजें? निजी जानकारी न भेजें।');
  const memory = permission('memory', 'इस डिवाइस की कार्य संबंधी बातचीत सर्वर पर याद रखें?');
  if (mode === 'video' && !cloud) {
   setErr('Cloud AI अनुमति आवश्यक है');
   return;
  }

  let frame = picture;
  if (mode === 'video' && camera && video.current?.videoWidth) {
   const currentVideo = video.current;
   const canvas = document.createElement('canvas');
   canvas.width = Math.min(800, currentVideo.videoWidth);
   canvas.height = Math.round(currentVideo.videoHeight * canvas.width / currentVideo.videoWidth);
   canvas.getContext('2d').drawImage(currentVideo, 0, 0, canvas.width, canvas.height);
   frame = canvas.toDataURL('image/jpeg', 0.65).split(',')[1];
  }
  if (mode === 'video' && (!frame || !window.confirm('वर्तमान कैमरा दृश्य Cloud AI को भेजें?'))) return;

  const controller = new AbortController();
  abort.current = controller;
  setBusy(true);
  const timer = setTimeout(() => controller.abort(), 55000);
  try {
   const response = await fetch(chatUrl, {
    method: 'POST',
    headers: { Authorization: 'Bearer ' + token.trim(), 'Content-Type': 'application/json' },
    body: JSON.stringify({
     question,
     online: cloud,
     research: cloud && mode !== 'video' && /(latest|current|search|internet|आज का|ताजा|इंटरनेट|खोजो)/i.test(question),
     memory,
     picture: mode === 'video' ? frame : null,
     conversation: mode === 'video' ? '' : conversation.current.join('\n').slice(-1800),
    }),
    signal: controller.signal,
   });
   const data = await response.json();
   setStatus('online');
   if (response.status === 401) {
    setCode('');
    try { localStorage.removeItem(storageKey); } catch {}
    throw Error('डिवाइस फिर से अधिकृत करें');
   }
   if (!response.ok) throw Error(data.error || 'Request failed');
   setCode(token);
   try { localStorage.setItem(storageKey, token); } catch {}

   const reply = data.answer || '';
   if (mode !== 'video' && reply && data.source !== 'Unconfirmed') {
    conversation.current = [...conversation.current, 'Q: ' + question + '\nA: ' + reply.slice(0, 1200)].slice(-3);
   }
   setAnswer(reply);
   setSource(data.source || '');
   setLinks(Array.isArray(data.links) ? data.links : []);
   if (mode === 'voice') speak(reply);
  } catch (error) {
   if (error.name === 'AbortError') {
    setErr('जवाब आने में देर हुई। फिर से भेजें।');
   } else if (error instanceof TypeError) {
    setStatus('offline');
    setErr('MQ_AI सर्वर से संपर्क नहीं हुआ।');
   } else {
    setErr(error.message);
   }
  } finally {
   clearTimeout(timer);
   abort.current = null;
   setBusy(false);
  }
 }

 function mic(){if(!window.confirm('बोलने की पहचान के लिए browser ऑनलाइन सेवा इस्तेमाल कर सकता है। जारी रखें?'))return;const R=window.SpeechRecognition||window.webkitSpeechRecognition;if(!R){setErr('इस browser में voice input उपलब्ध नहीं है');return}try{recognition.current?.abort();const r=new R();recognition.current=r;r.lang='hi-IN';r.onresult=e=>{const t=e.results[0][0].transcript;setQ(t);if(t.trim())send(null,t)};r.onerror=()=>setErr('Voice input failed');r.start()}catch{setErr('Microphone unavailable')}}
 async function startCamera(){try{stopCamera();const s=await navigator.mediaDevices.getUserMedia({video:{facingMode:{ideal:'environment'}},audio:false});stream.current=s;setCamera(true)}catch{setErr('Camera permission या camera उपलब्ध नहीं है')}}
 useEffect(()=>{if(camera&&video.current)video.current.srcObject=stream.current},[camera]);
 const btn={flex:'1 1 85px',minHeight:48,border:'1px solid #cbd5e1',borderRadius:12,background:'#fff',fontWeight:700,color:'#334155',padding:8};
 return <section className="no-print" style={{padding:16,background:'#edf5fc',border:'1px solid #c4d8e9',borderRadius:12,marginBottom:12,textAlign:'center'}}><h3 style={{margin:'0 0 16px',fontSize:22,color:'#475569'}}>MQ_AI</h3><div style={{display:'flex',gap:8,flexWrap:'wrap'}}>{[['chat','💬 AI Chat'],['voice','🎤 AI Voice'],['video','📹 AI Video']].map(([m,label])=><button key={m} type="button" disabled={busy} style={{...btn,background:mode===m?'#dbeafe':'#fff'}} onClick={()=>{stopCamera();setMode(m);setErr('');setPicture(null)}}>{label}</button>)}</div>{status==='offline'&&<small role="status">MQ_AI ऑफलाइन</small>}{mode&&<div style={{textAlign:'left'}}>{mode==='video'&&<><button type="button" onClick={camera?stopCamera:startCamera}>{camera?'Stop camera':'Start camera'}</button>{camera&&<video ref={video} autoPlay playsInline muted style={{width:'100%',maxHeight:260}}/>}{camera&&<button type="button" onClick={()=>{const v=video.current;if(!v?.videoWidth)return;const c=document.createElement('canvas');c.width=Math.min(800,v.videoWidth);c.height=Math.round(v.videoHeight*c.width/v.videoWidth);c.getContext('2d').drawImage(v,0,0,c.width,c.height);setPicture(c.toDataURL('image/jpeg',0.65).split(',')[1]);stopCamera()}}>Capture photo</button>}</>}<form onSubmit={send} style={{display:'grid',gap:8}}><textarea value={q} onChange={e=>setQ(e.target.value)} maxLength={2000} required placeholder="मशीन की समस्या पूछें" rows={3}/><div style={{display:'flex',gap:8,flexWrap:'wrap'}}><button style={btn} disabled={busy||!q.trim()||(mode==='video'&&!picture&&!camera)} type="submit">{busy?'MQ_AI सोच रहा है…':'Send'}</button>{mode==='voice'&&<button style={btn} type="button" onClick={mic}>Mic</button>}<button style={btn} type="button" onClick={()=>speak(answer)} disabled={!answer}>Speak</button></div></form>{err&&<p role="alert">{err}</p>}{answer&&<p style={{whiteSpace:'pre-wrap',overflowWrap:'anywhere'}}>{source} · पुष्टि आवश्यक
{answer}</p>}{links.filter(x=>typeof x.uri==='string'&&x.uri.startsWith('https://')).map((x,i)=><p key={i}><a href={x.uri} target="_blank" rel="noopener noreferrer">{x.title||'Source '+(i+1)}</a></p>)}</div>}</section>
}
