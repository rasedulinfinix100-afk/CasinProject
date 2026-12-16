"use client";
export default function LimboProfitGraph({values}:{values:number[]}) {
  const width=280,height=140,centerY=70,padding=15,points=[0];
  let total=0; values.slice().reverse().forEach(v=>{total+=v;points.push(total);});
  const maxAbs=Math.max(...points.map(Math.abs),1);
  const x=(i:number)=>padding+i*(width-2*padding)/Math.max(points.length-1,1);
  const y=(v:number)=>centerY-(v/maxAbs)*(centerY-padding);
  const line=points.map((v,i)=>`${i===0?"M":"L"} ${x(i)} ${y(v)}`).join(" ");
  return <svg viewBox="0 0 280 140" style={{width:"100%",height:"100%",display:"block"}}>
    <defs><linearGradient id="limboProfitGradient" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor="#00E701" stopOpacity=".3"/><stop offset="100%" stopColor="#00E701" stopOpacity="0"/></linearGradient></defs>
    <line x1="0" y1={centerY} x2={width} y2={centerY} stroke="#2b4236"/>
    <path d={`${line} L ${x(points.length-1)} ${centerY} L ${x(0)} ${centerY} Z`} fill="url(#limboProfitGradient)"/>
    <path d={line} fill="none" stroke="#00E701" strokeWidth="2" strokeLinecap="round"/>
  </svg>;
}
