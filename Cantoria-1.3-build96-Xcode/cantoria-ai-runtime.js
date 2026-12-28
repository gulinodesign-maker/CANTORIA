(function(root){'use strict';
/** Cantoria AI local crop inference. No network, external service, OCR library, or Apple Intelligence.
 * Prototype components: requires already isolated character/chord crop.
 * Works in WKWebView JavaScript (atob), and Node. Not a complete document transcriber. */
function quantile(a,q){const s=Array.from(a).sort((a,b)=>a-b),k=(s.length-1)*q,i=Math.floor(k);return s[i]+(s[Math.min(i+1,s.length-1)]-s[i])*(k-i);}
function clamp(x,a,b){return Math.max(a,Math.min(b,x));}
function bytes(b64){const s=atob(b64);return Int8Array.from(s,c=>c.charCodeAt(0)>127?c.charCodeAt(0)-256:c.charCodeAt(0));}
function nearestInteger(x){const floor=Math.floor(x);return x-floor===0.5?floor+(floor%2):Math.round(x);}
function triangleResize(input,sw,sh,dw,dh){
  function axis(n,m){
    const scale=n/m,filter=Math.max(1,scale);
    return Array.from({length:m},(_,j)=>{
      const center=(j+.5)*scale,lo=Math.max(0,Math.floor(center-filter+.5)),hi=Math.min(n,Math.floor(center+filter+.5));
      let sum=0;const out=[];
      for(let i=lo;i<hi;i++){const w=Math.max(0,1-Math.abs(i+.5-center)/filter);if(w>0){out.push([i,w]);sum+=w;}}
      return out.map(([i,w])=>[i,w/sum]);
    });
  }
  const xc=axis(sw,dw),yc=axis(sh,dh),tmp=new Float32Array(dw*sh),out=new Float32Array(dw*dh);
  for(let y=0;y<sh;y++)for(let x=0;x<dw;x++){let v=0;for(const [i,w] of xc[x])v+=input[y*sw+i]*w;tmp[y*dw+x]=Math.round(v);}
  for(let y=0;y<dh;y++)for(let x=0;x<dw;x++){let v=0;for(const [i,w] of yc[y])v+=tmp[i*dw+x]*w;out[y*dw+x]=Math.round(v)/255;}
  return out;
}
/** gray is isolated crop, Uint8Array 0..255, row major. */
function featuresFromGray(gray,width,height,model){
  if(!Number.isInteger(width)||!Number.isInteger(height)||width<1||height<1||gray.length!==width*height)throw new Error('Invalid crop');
  if(width*height>4_000_000)throw new Error('Crop too large');
  const spec=model.input, W=spec.imageWidth,H=spec.imageHeight, pooled=spec.pool==='2x2 average';
  const innerW=pooled?60:20,innerH=20;
  const bg=quantile(gray,.9)/255,lo=quantile(gray,.05)/255,span=Math.max(.18,bg-lo);
  let minX=width,maxX=-1,minY=height,maxY=-1,n=0;
  let ink=new Float32Array(gray.length);
  for(let y=0;y<height;y++)for(let x=0;x<width;x++){const i=y*width+x;ink[i]=clamp((bg-gray[i]/255)/span,0,1);if(ink[i]>.24){n++;minX=Math.min(minX,x);maxX=Math.max(maxX,x);minY=Math.min(minY,y);maxY=Math.max(maxY,y);}}
  const out=new Float32Array(spec.features);if(n<3)return out;
  const w=maxX-minX+1,h=maxY-minY+1,crop=new Uint8Array(w*h);let density=0;
  for(let y=0;y<h;y++)for(let x=0;x<w;x++){let v=ink[(y+minY)*width+x+minX];crop[y*w+x]=nearestInteger(v*255);if(v>.35)density++;}
  const scale=Math.min(innerW/w,innerH/h),rw=Math.max(1,nearestInteger(w*scale)),rh=Math.max(1,nearestInteger(h*scale));
  const resized=triangleResize(crop,w,h,rw,rh),canvas=new Float32Array(W*H),ox=Math.floor((W-rw)/2),oy=Math.floor((H-rh)/2);
  for(let y=0;y<rh;y++)canvas.set(resized.subarray(y*rw,(y+1)*rw),(y+oy)*W+ox);
  let pos=0;
  if(pooled){for(let y=0;y<H;y+=2)for(let x=0;x<W;x+=2)out[pos++]=(canvas[y*W+x]+canvas[y*W+x+1]+canvas[(y+1)*W+x]+canvas[(y+1)*W+x+1])/4;}
  else{out.set(canvas);pos=canvas.length;}
  out[pos++]=clamp(Math.log(Math.max(.1,w/h))/3,-1,1);out[pos++]=density/(w*h);out[pos]=Math.min(1,span);
  return out;
}
function grayFromRGBA(rgba){if(rgba.length%4)throw new Error('Invalid RGBA');const a=new Uint8Array(rgba.length/4);for(let i=0;i<a.length;i++){const j=i*4,alpha=rgba[j+3]/255;a[i]=Math.round(alpha*(.299*rgba[j]+.587*rgba[j+1]+.114*rgba[j+2])+(1-alpha)*255);}return a;}
function createClassifier(model){
  if(!model || !Array.isArray(model.layers)||!model.classes||!model.input)throw new Error('Invalid local model');
  let input=model.input.features;
  const layers=model.layers.map(l=>{if(l.shape[0]!==input||l.bias.length!==l.shape[1])throw new Error('Invalid layer shape');input=l.shape[1];const q=bytes(l.weightInt8Base64);if(q.length!==l.shape[0]*l.shape[1])throw new Error('Invalid weights');return {in:l.shape[0],out:l.shape[1],w:q,s:l.scale,b:l.bias};});
  if(input!==model.classes.length)throw new Error('Invalid vocabulary');
  function predictFeatures(feature){
    if(feature.length!==model.input.features||Array.from(feature).some(v=>!Number.isFinite(v)))throw new Error('Invalid features');
    let a=feature;
    for(let k=0;k<layers.length;k++){const l=layers[k],z=new Float32Array(l.out);for(let j=0;j<l.out;j++){let v=l.b[j];for(let i=0;i<l.in;i++)v+=a[i]*l.w[i*l.out+j]*l.s;z[j]=k+1<layers.length?Math.max(0,v):v;}a=z;}
    const max=Math.max(...a),p=Array.from(a,v=>Math.exp(v-max));const s=p.reduce((a,b)=>a+b,0);let best=0;for(let i=0;i<p.length;i++){p[i]/=s;if(p[i]>p[best])best=i;}
    const label=model.classes[best],confidence=p[best];
    const accepted=label!=='__UNKNOWN__'&&confidence>=model.confidenceThreshold&&Array.from(feature).some(v=>v!==0);
    return {label:accepted?label:null,candidate:label,confidence,accepted};
  }
  return {predictFeatures,predictGray:(gray,w,h)=>predictFeatures(featuresFromGray(gray,w,h,model)),predictRGBA:(rgba,w,h)=>predictFeatures(featuresFromGray(grayFromRGBA(rgba),w,h,model))};
}

root.CantoriaAIRuntime=Object.freeze({createClassifier,featuresFromGray,grayFromRGBA});
})(typeof window!=='undefined'?window:globalThis);
