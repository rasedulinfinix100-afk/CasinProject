"use client";

export default function LimboProfitGraph({values}:{values:number[]}) {
  if(values.length===0) return <div style={{position:"relative",width:"100%",height:"100%"}}>
    <svg viewBox="0 0 280 140" style={{width:"100%",height:"100%",display:"block"}}>
      <line x1="0" y1="70" x2="280" y2="70" stroke="#2b4236" strokeWidth="1"/>
    </svg>
    <div style={{position:"absolute",inset:0,display:"flex",alignItems:"center",justifyContent:"center",color:"#a0aab2",fontSize:12}}>No bets placed yet</div>
  </div>;
  let cumulative=0;
  const points=[0];
  values.slice().reverse().forEach(value=>{cumulative+=value;points.push(cumulative);});
  const maxAbs=Math.max(...points.map(Math.abs),1);
  const width=280,height=140,centerY=height/2,padding=15;
  const stepX=(width-2*padding)/Math.max(points.length-1,1);
  const getX=(i:number)=>padding+i*stepX;
  const getY=(v:number)=>centerY-(v/maxAbs)*(centerY-padding);
  let areaPath=`M ${getX(0)} ${centerY} L ${getX(0)} ${getY(points[0])}`;
  for(let i=1;i<points.length;i++) areaPath+=` L ${getX(i)} ${getY(points[i])}`;
  areaPath+=` L ${getX(points.length-1)} ${centerY} Z`;
  const segments=[];
  for(let i=0;i<points.length-1;i++){
    const color=points[i+1]>=0?"#00E701":"#ff4d4d";
    segments.push(<line key={`line-${i}`} x1={getX(i)} y1={getY(points[i])} x2={getX(i+1)} y2={getY(points[i+1])}
      stroke={color} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/>);
  }
  return <svg viewBox={`0 0 ${width} ${height}`} style={{width:"100%",height:"100%",display:"block"}}>
    <defs><linearGradient id="greenGradient" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0%" stopColor="#00E701" stopOpacity=".3"/><stop offset="100%" stopColor="#00E701" stopOpacity="0"/>
    </linearGradient></defs>
    <line x1="0" y1={centerY} x2={width} y2={centerY} stroke="#2b4236" strokeWidth="1"/>
    <clipPath id="aboveCenter"><rect x="0" y="0" width={width} height={centerY}/></clipPath>
    <path d={areaPath} fill="url(#greenGradient)" clipPath="url(#aboveCenter)"/>
    {segments}
  </svg>;
}
