type Rect = {x:number; y:number; w:number; h:number};
export const edges = ['nw','n','ne','e','se','s','sw','w'] as const;
export type Edge = typeof edges[number] | 'move';
const limit = (v:number, min:number, max:number) => Math.min(max, Math.max(min,v));

export function manipulate(start:Rect, edge:Edge, dx:number, dy:number, locked:boolean): Rect {
  const {x,y,w,h}=start;
  if (edge==='move') return {x:limit(x+dx,0,1-w),y:limit(y+dy,0,1-h),w,h};
  const west=edge.includes('w'), north=edge.includes('n');
  const horizontal=west || edge.includes('e'), vertical=north || edge.includes('s');
  const maxWidth=west ? x+w : 1-x;
  const maxHeight=north ? y+h : 1-y;
  let width=w+(horizontal ? (west ? -dx : dx) : 0);
  let height=h+(vertical ? (north ? -dy : dy) : 0);
  if (locked) {
    const factor=horizontal && vertical ? (width*w+height*h)/(w*w+h*h) : horizontal ? width/w : height/h;
    const scale=limit(factor,Math.max(.01/w,.01/h),Math.min(maxWidth/w,maxHeight/h));
    width=w*scale;
    height=h*scale;
  }
  width=limit(width,.01,maxWidth);
  height=limit(height,.01,maxHeight);
  return {x:west?Math.max(0,x+w-width):x,y:north?Math.max(0,y+h-height):y,w:width,h:height};
}

export function fitImage(box:Rect, aspect:number, pageRatio:number):Rect {
  const ratio=aspect/pageRatio;
  const width=limit(box.w,Math.max(.01,ratio*.01),Math.min(1,ratio));
  const height=width/ratio;
  return {x:Math.min(box.x,1-width),y:Math.min(box.y,1-height),w:width,h:height};
}
