import React,{useState} from 'react';
type Observation={date:string;value:number};
const formatDate=(s:string)=>new Date(s+'T12:00:00Z').toLocaleDateString('en-US',{month:'short',day:'numeric',year:'numeric',timeZone:'UTC'});
export default function SofrChart({data,error}:{data:Observation[],error:boolean}){
 const [active,setActive]=useState<number|null>(null);
 if(error)return <div className="chart-unavailable">SOFR history is unavailable.</div>;
 if(data.length<2)return <div className="chart-unavailable" aria-live="polite">Loading SOFR history…</div>;
 const values=data.map(d=>d.value),min=Math.min(...values),max=Math.max(...values),pad=Math.max((max-min)*.12,.01),low=min-pad,high=max+pad;
 const width=800,height=110,left=4,right=796,top=7,bottom=103;
 const points=data.map((d,i)=>({x:left+i/(data.length-1)*(right-left),y:bottom-(d.value-low)/(high-low)*(bottom-top)}));
 const path=points.map((p,i)=>`${i?'L':'M'} ${p.x.toFixed(2)} ${p.y.toFixed(2)}`).join(' ');
 const index=active===null?data.length-1:Math.min(active,data.length-1),point=points[index],observation=data[index];
 const selectAt=(clientX:number,rect:DOMRect)=>{const x=(clientX-rect.left)/rect.width;setActive(Math.max(0,Math.min(data.length-1,Math.round(x*(data.length-1)))))};
 return <div className="sofr-chart"><div className="chart-head"><div><span className="chart-title">SOFR history</span><span className="chart-context">Last {data.length} published observations</span></div><div className="chart-reading"><strong>{observation.value.toFixed(2)}%</strong><span>{formatDate(observation.date)}</span></div></div><div className="chart-plot"><div className="chart-ylabels" aria-hidden="true"><span>{high.toFixed(2)}%</span><span>{low.toFixed(2)}%</span></div><svg viewBox={`0 0 ${width} ${height}`} preserveAspectRatio="none" className="chart-svg" role="slider" tabIndex={0} aria-label="SOFR history, use arrow keys to inspect observations" aria-valuemin={1} aria-valuemax={data.length} aria-valuenow={index+1} aria-valuetext={`${formatDate(observation.date)}, ${observation.value.toFixed(2)} percent`} onPointerMove={e=>selectAt(e.clientX,e.currentTarget.getBoundingClientRect())} onPointerLeave={()=>setActive(null)} onKeyDown={e=>{if(e.key==='ArrowLeft'||e.key==='ArrowDown'){e.preventDefault();setActive(Math.max(0,index-1))}else if(e.key==='ArrowRight'||e.key==='ArrowUp'){e.preventDefault();setActive(Math.min(data.length-1,index+1))}else if(e.key==='Home'){e.preventDefault();setActive(0)}else if(e.key==='End'){e.preventDefault();setActive(data.length-1)}}}>
 <line className="chart-grid" x1={left} x2={right} y1={top} y2={top}/><line className="chart-grid" x1={left} x2={right} y1={(top+bottom)/2} y2={(top+bottom)/2}/><line className="chart-grid" x1={left} x2={right} y1={bottom} y2={bottom}/><path className="chart-line" d={path} pathLength="100" vectorEffect="non-scaling-stroke"/><line className="chart-cursor" x1={point.x} x2={point.x} y1={top} y2={bottom} vectorEffect="non-scaling-stroke"/><circle className="chart-point" cx={point.x} cy={point.y} r="4" vectorEffect="non-scaling-stroke"/>
 </svg></div><div className="chart-axis"><span>{formatDate(data[0].date)}</span><span>Scale adjusted to data range</span><span>{formatDate(data[data.length-1].date)}</span></div></div>;
}
