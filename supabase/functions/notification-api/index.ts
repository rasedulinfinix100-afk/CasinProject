import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "npm:@supabase/supabase-js@2";
const cors={"Access-Control-Allow-Origin":"*","Access-Control-Allow-Headers":"authorization, apikey, content-type, x-client-info","Access-Control-Allow-Methods":"POST, OPTIONS","Content-Type":"application/json"};
const reply=(body:unknown,status=200)=>new Response(JSON.stringify(body),{status,headers:cors});
const validUrl=(v:unknown)=>v==null||v===""?null:(typeof v==="string"&&v.length<=2048&&/^https:\/\/[^\s]+$/i.test(v)?v:null);
Deno.serve(async(req:Request)=>{
 if(req.method==="OPTIONS")return new Response("ok",{headers:cors});
 if(req.method!=="POST")return reply({error:"Method not allowed"},405);
 const h=req.headers.get("Authorization");if(!h?.startsWith("Bearer "))return reply({error:"Sign in required"},401);
 const url=Deno.env.get("SUPABASE_URL"),anon=Deno.env.get("SUPABASE_ANON_KEY"),key=Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
 if(!url||!anon||!key)return reply({error:"Server configuration unavailable"},500);
 const auth=createClient(url,anon,{auth:{persistSession:false,autoRefreshToken:false}});
 const {data:{user},error:authError}=await auth.auth.getUser(h.slice(7));
 if(authError||!user)return reply({error:"Invalid session"},401);
 const db=createClient(url,key,{auth:{persistSession:false,autoRefreshToken:false}});
 try{
  const b=await req.json();const action=String(b.action??"");
  const isAdmin=async()=>{const [{data:d},{data:w}]=await Promise.all([
   db.from("deposit_admin_roles").select("user_id").eq("user_id",user.id).eq("role","main_admin").eq("is_active",true).maybeSingle(),
   db.from("withdrawal_admin_roles").select("user_id").eq("user_id",user.id).in("role",["main_admin","withdrawal_admin"]).eq("is_active",true).maybeSingle()
  ]);return !!(d||w);};
  if(action==="list"){
   const limit=Math.min(Math.max(Number(b.limit)||50,1),100);
   let q=db.from("notifications").select("id,notification_type,title,message,action_url,is_read,read_at,created_at,source_type").eq("recipient_user_id",user.id).order("created_at",{ascending:false}).limit(limit);
   if(b.unread_only===true)q=q.eq("is_read",false);
   const {data,error}=await q;if(error)throw error;
   return reply({notifications:data??[],unread_count:(data??[]).filter(x=>!x.is_read).length});
  }
  if(action==="unread_count"){
   const {count,error}=await db.from("notifications").select("id",{count:"exact",head:true}).eq("recipient_user_id",user.id).eq("is_read",false);
   if(error)throw error;return reply({unread_count:count??0});
  }
  if(action==="mark_read"||action==="mark_all_read"){
   let q=db.from("notifications").update({is_read:true,read_at:new Date().toISOString(),updated_at:new Date().toISOString()}).eq("recipient_user_id",user.id).eq("is_read",false);
   if(action==="mark_read")q=q.eq("id",String(b.notification_id??""));
   const {data,error}=await q.select("id");if(error)throw error;return reply({updated:data?.length??0});
  }
  if(!await isAdmin())return reply({error:"Admin access required"},403);
  if(action==="admin_list"){
   const {data,error}=await db.from("notifications").select("id,recipient_user_id,notification_type,title,message,action_url,is_read,source_type,created_at,updated_at").order("created_at",{ascending:false}).limit(250);
   if(error)throw error;return reply({notifications:data??[]});
  }
  if(action==="admin_users"){
   const users:any[]=[];for(let from=0;from<100000;from+=1000){const {data,error}=await db.from("profiles").select("id,game_id,full_name,phone,email").order("created_at",{ascending:false}).range(from,from+999);if(error)throw error;users.push(...(data??[]));if(!data||data.length<1000)break;}
   return reply({users});
  }
  if(action==="admin_create"||action==="admin_broadcast"){
   const title=String(b.title??"").trim(),message=String(b.message??"").trim(),type=String(b.notification_type??"announcement"),actionUrl=validUrl(b.action_url);
   const allowed=["promotion","announcement","system"];
   if(!title||title.length>120||!message||message.length>2000||!allowed.includes(type)|| (b.action_url&&!actionUrl))return reply({error:"Invalid title, message, type or HTTPS URL"},400);
   let recipients:string[]=[];
   if(action==="admin_broadcast"||b.recipient==="all"){
    for(let from=0;from<100000;from+=1000){const {data,error}=await db.from("profiles").select("id").order("created_at",{ascending:true}).range(from,from+999);if(error)throw error;recipients.push(...(data??[]).map(x=>x.id));if(!data||data.length<1000)break;}
   }else if(typeof b.recipient_user_id==="string"){
    const {data,error}=await db.from("profiles").select("id").eq("id",b.recipient_user_id).maybeSingle();if(error)throw error;if(!data)return reply({error:"User not found"},404);recipients=[data.id];
   }else return reply({error:"Choose a user or all users"},400);
   const rows=recipients.map(recipient_user_id=>({recipient_user_id,notification_type:type,title,message,action_url:actionUrl,source_type:"manual",created_by:user.id}));
   for(let i=0;i<rows.length;i+=500){const {error}=await db.from("notifications").insert(rows.slice(i,i+500));if(error)throw error;}
   return reply({created:rows.length});
  }
  if(action==="admin_update"){
   const id=String(b.notification_id??""),title=String(b.title??"").trim(),message=String(b.message??"").trim(),actionUrl=validUrl(b.action_url);
   if(!id||!title||title.length>120||!message||message.length>2000||(b.action_url&&!actionUrl))return reply({error:"Invalid notification fields"},400);
   const {data,error}=await db.from("notifications").update({title,message,action_url:actionUrl,updated_at:new Date().toISOString()}).eq("id",id).eq("source_type","manual").select("id").maybeSingle();
   if(error)throw error;if(!data)return reply({error:"Manual notification not found"},404);return reply({updated:true});
  }
  if(action==="admin_delete"){
   const {data,error}=await db.from("notifications").delete().eq("id",String(b.notification_id??"")).eq("source_type","manual").select("id").maybeSingle();
   if(error)throw error;if(!data)return reply({error:"Manual notification not found"},404);return reply({deleted:true});
  }
  return reply({error:"Unknown action"},400);
 }catch(e){const msg=e instanceof Error?e.message:"Notification operation failed";console.error("notification-api:",msg);return reply({error:msg},400);}
});