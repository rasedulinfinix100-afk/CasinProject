import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "npm:@supabase/supabase-js@2";
const cors={"Access-Control-Allow-Origin":"*","Access-Control-Allow-Headers":"authorization, apikey, content-type, x-client-info","Access-Control-Allow-Methods":"POST, OPTIONS","Content-Type":"application/json"};
const reply=(body:unknown,status=200)=>new Response(JSON.stringify(body),{status,headers:cors});
Deno.serve(async(req)=>{
 if(req.method==="OPTIONS")return new Response("ok",{headers:cors});
 if(req.method!=="POST")return reply({error:"Method not allowed"},405);
 const h=req.headers.get("Authorization");if(!h?.startsWith("Bearer "))return reply({error:"Sign in required"},401);
 const url=Deno.env.get("SUPABASE_URL")!,anon=Deno.env.get("SUPABASE_ANON_KEY")!,key=Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
 const auth=createClient(url,anon,{auth:{persistSession:false}});const {data:{user},error}=await auth.auth.getUser(h.slice(7));
 if(error||!user)return reply({error:"Invalid session"},401);
 const db=createClient(url,key,{auth:{persistSession:false}});
 const {data:role,error:re}=await db.from("deposit_admin_roles").select("user_id").eq("user_id",user.id).eq("role","main_admin").eq("is_active",true).maybeSingle();
 if(re||!role)return reply({error:"Deposit Main Admin access required"},403);
 try{
  const b=await req.json();
  if(b.action==="get"){
   const [{data:settings,error:se},{data:methods,error:me}]=await Promise.all([
    db.from("deposit_control_settings").select("*").eq("id",true).single(),
    db.from("deposit_payment_methods").select("*").order("sort_order")
   ]);
   if(se||me)throw new Error("Could not load deposit settings");
   return reply({settings,methods:methods??[]});
  }
  if(b.action==="save_settings"){
   const vals=[Number(b.turnover_multiplier_with_bonus),Number(b.turnover_multiplier_without_bonus),Number(b.loss_balance_threshold)];
   if(vals.some(v=>!Number.isFinite(v)||v<0))return reply({error:"Settings must be non-negative numbers"},400);
   const {data,error}=await db.rpc("deposit_admin_save_settings",{p_admin_id:user.id,p_with_bonus:vals[0],p_without_bonus:vals[1],p_loss_threshold:vals[2]});
   if(error)throw error;
   return reply({settings:data});
  }
  if(b.action==="save_method"){
   const method={code:String(b.code??"").trim().toLowerCase(),name:String(b.name??"").trim(),instructions:String(b.instructions??""),receiver_number:String(b.receiver_number??""),required_fields:Array.isArray(b.required_fields)?b.required_fields:["payment_reference","sender_account"],min_amount:Number(b.min_amount),max_amount:Number(b.max_amount),bonus_enabled:Boolean(b.bonus_enabled),bonus_percent:Number(b.bonus_percent??0),bonus_max_amount:Number(b.bonus_max_amount??0),logo_url:typeof b.logo_url==="string"?b.logo_url.trim():null,logo_path:typeof b.logo_path==="string"?(b.logo_path.trim().startsWith("public/")?"/"+b.logo_path.trim().slice(7):b.logo_path.trim()):null,is_active:Boolean(b.is_active),sort_order:Number(b.sort_order??0)};
   if(!/^[a-z0-9][a-z0-9_-]{1,39}$/.test(method.code)||method.name.length<2||method.min_amount<=0||method.max_amount<method.min_amount||method.bonus_percent<0||method.bonus_percent>500||method.bonus_max_amount<0||![method.min_amount,method.max_amount,method.bonus_percent,method.bonus_max_amount].every(Number.isFinite))return reply({error:"Invalid method settings"},400);
   if(method.required_fields.some((f:string)=>!["payment_reference","sender_account"].includes(f)))return reply({error:"Unsupported required field"},400);
   if((method.logo_url&&(!(method.logo_url.startsWith("https://")||method.logo_url.startsWith("http://"))||method.logo_url.length>2048))||(method.logo_path&&(!method.logo_path.startsWith("/images/")||method.logo_path.includes("..")||method.logo_path.length>512))||(method.logo_url&&method.logo_path))return reply({error:"Provide either a valid image URL or a /images/ local path, not both."},400);
   const id=typeof b.id==="string"&&b.id.length>0?b.id:null;
   const {data,error}=await db.rpc("deposit_admin_save_method",{p_admin_id:user.id,p_method:method,p_method_id:id});
   if(error)throw error;
   const {error:logoError}=await db.from("deposit_payment_methods").update({logo_url:method.logo_url||null,logo_path:method.logo_path||null}).eq("id",data.id);
   if(logoError)throw logoError;
   return reply({method:{...data,logo_url:method.logo_url||null,logo_path:method.logo_path||null}});
  }
  if(b.action==="archive_method"){
   if(typeof b.id!=="string"||!b.id)return reply({error:"Method ID required"},400);
   const {data,error}=await db.rpc("deposit_admin_archive_method",{p_admin_id:user.id,p_method_id:b.id});
   if(error)throw error;
   return reply({method:data});
  }
  return reply({error:"Unknown action"},400);
 }catch(e){return reply({error:e instanceof Error?e.message:"Configuration update failed"},400);}
});