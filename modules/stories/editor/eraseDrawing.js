const distanceSquared = (p, a, b) => {
  const dx=b[0]-a[0],dy=b[1]-a[1],den=dx*dx+dy*dy;
  const t=den?Math.max(0,Math.min(1,((p[0]-a[0])*dx+(p[1]-a[1])*dy)/den)):0;
  return (p[0]-a[0]-t*dx)**2+(p[1]-a[1]-t*dy)**2;
};
export function eraseDrawing(layers, path, radius, makeId) {
  if (!path.length) return layers;
  const grid=new Map(),cell=64;
  for(let i=0;i<path.length;i++){
    const a=path[i],b=path[Math.min(i+1,path.length-1)];
    for(let x=Math.floor((Math.min(a[0],b[0])-radius-50)/cell);x<=Math.floor((Math.max(a[0],b[0])+radius+50)/cell);x++)for(let y=Math.floor((Math.min(a[1],b[1])-radius-50)/cell);y<=Math.floor((Math.max(a[1],b[1])+radius+50)/cell);y++){
      const key=`${x}:${y}`;if(!grid.has(key))grid.set(key,[]);grid.get(key).push([a,b]);
    }
  }
  const compact=points=>{
    const result=[];
    for(const p of points){
      while(result.length>1){const a=result[result.length-2],b=result[result.length-1];if(Math.abs((b[0]-a[0])*(p[1]-b[1])-(b[1]-a[1])*(p[0]-b[0]))>.001)break;result.pop();}
      result.push(p);
    }
    return result;
  };
  let changed=false;
  const result=layers.flatMap(layer=>{
    if(layer.type!=='drawing'||layer.visible===false)return[layer];
    const samples=[];
    for(let i=0;i<layer.points.length;i++){
      const a=layer.points[i],b=layer.points[Math.min(i+1,layer.points.length-1)],n=Math.max(1,Math.ceil(Math.hypot(a[0]-b[0],a[1]-b[1])/6));
      for(let j=0;j<n;j++)samples.push([a[0]+(b[0]-a[0])*j/n,a[1]+(b[1]-a[1])*j/n]);
    }
    const angle=layer.rotation||0,scale=layer.scale||1,r=(radius+(layer.strokeWidth||layer.width||10)*scale/2)**2;
    const runs=[];let run=[],hit=false;
    for(const point of samples){
      const dx=(point[0]-540)*scale,dy=(point[1]-960)*scale;
      const p=[(layer.x||0)+540+dx*Math.cos(angle)-dy*Math.sin(angle),(layer.y||0)+960+dx*Math.sin(angle)+dy*Math.cos(angle)];
      const nearby=grid.get(`${Math.floor(p[0]/cell)}:${Math.floor(p[1]/cell)}`)||[];
      if(nearby.some(([a,b])=>distanceSquared(p,a,b)<=r)){hit=true;if(run.length>1)runs.push(run);run=[];}else run.push(point);
    }
    if(!hit)return[layer];changed=true;if(run.length>1)runs.push(run);
    return runs.map((points,index)=>({...layer,id:index?makeId():layer.id,points:compact(points)}));
  });
  return changed?result:layers;
}
