import { supabase } from '../../../lib/supabase';
import { GAMING_URL, GAMING_ANON_KEY } from '../../../lib/aviatorAdmin';
export async function skyCrashRequest(body:Record<string,unknown>) {
 const {data,error}=await supabase.auth.getSession(),token=data.session?.access_token;
 if(error||!token)return {data:null,error:{message:'Please sign in to play with your real wallet.'}};
 try{const response=await fetch(GAMING_URL+'/functions/v1/skycrash-player-api',{method:'POST',headers:{'Content-Type':'application/json',apikey:GAMING_ANON_KEY,Authorization:'Bearer '+token},cache:'no-store',body:JSON.stringify(body)});const result=await response.json().catch(()=>({}));if(!response.ok)return{data:result,error:{message:result?.message||result?.error||'SkyCrash request failed.',status:response.status}};return{data:result,error:null};}
 catch{return{data:null,error:{message:'SkyCrash service is unreachable. Request status will be reconciled before retry.'}};}
}
export async function skyCrashEngineStream(onState:(state:any)=>void,signal:AbortSignal){
 const {data,error}=await supabase.auth.getSession(),token=data.session?.access_token;if(error||!token)throw Error('SIGN_IN_REQUIRED');
 const response=await fetch(GAMING_URL+'/functions/v1/skycrash-round-engine',{method:'POST',headers:{'Content-Type':'application/json',apikey:GAMING_ANON_KEY,Authorization:'Bearer '+token},body:JSON.stringify({action:'stream'}),cache:'no-store',signal});
 if(!response.ok||!response.body)throw Error('ENGINE_STREAM_UNAVAILABLE');const reader=response.body.getReader(),decoder=new TextDecoder();let buffer='';
 while(true){const {done,value}=await reader.read();if(done)break;buffer+=decoder.decode(value,{stream:true});const chunks=buffer.split('\n\n');buffer=chunks.pop()??'';for(const chunk of chunks){const line=chunk.split('\n').find(x=>x.startsWith('data:'));if(!line)continue;try{const s=JSON.parse(line.slice(5).trim());if(!s.error)onState(s);}catch{}}}
}
