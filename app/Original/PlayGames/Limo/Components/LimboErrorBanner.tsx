"use client";
export default function LimboErrorBanner({message}:{message:string}) {
  if(!message) return null;
  return <div style={{background:"rgba(255,77,77,0.1)",color:"#ff4d4d",padding:"10px",borderRadius:"6px",marginBottom:"15px",fontSize:"13px",textAlign:"center"}}>{message}</div>;
}
