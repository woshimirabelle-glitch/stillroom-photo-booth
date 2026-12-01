import {outputFrame} from './framing.js';
// Each stock maps grey levels to its red, green and blue print curves. Chroma
// is added back independently so a lifted black does not wash out skin.
const stops=[0,64,128,192,255];
function curveThrough(knots){
  return value=>{
    let i=0;while(i<stops.length-2&&value>stops[i+1])i++;
    const t=(value-stops[i])/(stops[i+1]-stops[i]);
    return knots[i].map((c,k)=>c+(knots[i+1][k]-c)*t);
  };
}
const stocks={
  warm:{sat:.26,edge:.10,grain:6.9,curve:v=>[1.04*v+9.69,.966*v+6.375,.85*v+6.12].map(c=>v*.26+c*.74)},
  silver:{sat:0,edge:.10,grain:6.9,curve:v=>Array(3).fill(Math.max(6,Math.min(250,(v-122.4)*1.085+124.95)))},
  color:{sat:1,edge:0,grain:0,curve:v=>[v,v,v]},
  daylight:{sat:.87,edge:.048,grain:4.4,curve:curveThrough([[10,14,16],[68,75,72],[137,145,139],[207,209,195],[255,253,242]])},
  tungsten:{sat:.90,edge:.14,grain:7.8,curve:curveThrough([[7,10,21],[54,59,77],[132,117,110],[213,180,149],[255,238,208]])},
  fade:{sat:.58,edge:.045,grain:10,curve:curveThrough([[35,33,42],[83,75,81],[146,132,136],[197,184,177],[242,229,214]])},
  chrome:{sat:1.15,edge:.12,grain:5.8,curve:curveThrough([[3,8,9],[40,54,52],[122,127,115],[201,201,174],[252,249,226]])}
};
const rows=Object.values(stocks),curveAtlas=new Uint8Array(256*8*4);
rows.forEach((stock,row)=>{
  stock.row=row;stock.chroma=new Float32Array(256);stock.base=new Float32Array(256*3);
  for(let v=0;v<256;v++){
    const values=stock.curve(v);stock.chroma[v]=v*stock.sat;
    for(let c=0;c<3;c++){
      const curve=Math.max(0,Math.min(255,Math.round(values[c])));
      curveAtlas[(row*256+v)*4+c]=curve;
      stock.base[v*3+c]=curve-stock.chroma[v];
    }
    curveAtlas[(row*256+v)*4+3]=255;
  }
});
const noiseWidth=64,noise=new Uint8Array(noiseWidth*noiseWidth);
let random=879983;
for(let i=0;i<noise.length;i++){
  random^=random<<13;random^=random>>>17;random^=random<<5;
  noise[i]=random>>>24;
}
function stockFor(id){return Object.hasOwn(stocks,id)?stocks[id]:stocks.color;}

// Coordinates in the shader are measured in source pixels so a landscape or
// portrait camera keeps the same facial proportions.
const vertex = `
attribute vec2 position;
varying vec2 uv;
void main(){
  uv=vec2(position.x*.5+.5,.5-position.y*.5);
  gl_Position=vec4(position,0.,1.);
}`;
const fragment = `
precision highp float;
varying vec2 uv;
uniform sampler2D frame, curves, noiseTile;
uniform vec3 finish;
uniform vec2 outputSize;
uniform vec2 size, eyeA, eyeB, nose, mouth, forehead, chin;
uniform float strength, face, mirror, look, coverage;
uniform vec2 cheekA, cheekB, jawA, jawB, bridge;
float ellipse(vec2 p, vec2 r){return 1.-smoothstep(.68,1.,length(p/r));}
vec2 enlarge(vec2 p,vec2 center,float width,float amount){
  vec2 delta=p-center;
  float weight=pow(max(0.,1.-dot(delta,delta)/(width*width)),2.);
  return delta*weight*amount;
}
float softLight(vec2 pos,vec2 center,vec2 radii,vec2 xDir,vec2 yDir){
  vec2 delta=pos-center;
  vec2 q=vec2(dot(delta,xDir),dot(delta,yDir))/radii;
  return exp(-2.*dot(q,q));
}
void main(){
  float sourceX=(uv.x-.5)*coverage+.5;
  if(sourceX<0.||sourceX>1.){
    gl_FragColor=vec4(.105,.085,.078,1.);
    return;
  }
  vec2 pos=vec2(mix(sourceX,1.-sourceX,mirror),uv.y)*size;
  vec2 axis=eyeB-eyeA;
  float span=max(2.,length(axis));
  vec2 dir=axis/span, down=vec2(-dir.y,dir.x);
  vec2 mid=(eyeA+eyeB)*.5;
  vec2 at=pos;
  if(face>.5 && strength>.001){
    at-=enlarge(pos,eyeA,span*.38,.082*strength);
    at-=enlarge(pos,eyeB,span*.38,.082*strength);
    vec2 rel=pos-nose;
    vec2 local=vec2(dot(rel,dir),dot(rel,down))/span;
    float tip=exp(-dot(local*vec2(5.3,7.6),local*vec2(5.3,7.6)));
    at+=dir*(local.x*span*.105*tip*strength)-down*(span*.011*tip*strength);
  }
  vec2 st=at/size;
  vec3 col=texture2D(frame,st).rgb;
  if(face>.5 && strength>.001){
    vec2 center=mix(forehead,chin,.52);
    vec2 d=pos-center;
    vec2 coords=vec2(dot(d,dir),dot(d,down));
    float mask=ellipse(coords,vec2(span*.97,max(span*.9,length(chin-forehead)*.49)));
    vec2 a=pos-eyeA,b=pos-eyeB,m=pos-mouth;
    vec2 protectEye=vec2(.36,.32)*span;
    mask*=1.-ellipse(vec2(dot(a,dir),dot(a,down)+span*.07),protectEye);
    mask*=1.-ellipse(vec2(dot(b,dir),dot(b,down)+span*.07),protectEye);
    mask*=1.-ellipse(vec2(dot(m,dir),dot(m,down)),vec2(.42,.17)*span);
    vec3 sum=col; float mass=1.;
    for(int i=0;i<8;i++){
      float angle=float(i)*.78539816;
      vec2 offset=vec2(cos(angle),sin(angle))*clamp(span*.027,.8,3.5)/size;
      vec3 neighbor=texture2D(frame,st+offset).rgb;
      vec3 diff=neighbor-col;
      float w=exp(-dot(diff,diff)*135.);
      sum+=w*neighbor;mass+=w;
    }
    col=mix(col,sum/mass,mask*strength*.18);
    // Dodge the upper cheek plane and burn immediately beneath it. Both
    // lobes follow the detected cheek on a three-quarter turn.
    vec2 cheekRadius=span*vec2(.39,.245);
    float cheeks=softLight(pos,cheekA,cheekRadius,dir,down)+softLight(pos,cheekB,cheekRadius,dir,down);
    float hollow=softLight(pos,mix(cheekA,jawA,.40),span*vec2(.34,.32),dir,down)
               +softLight(pos,mix(cheekB,jawB,.40),span*vec2(.34,.32),dir,down);
    vec2 ridge=mix(bridge,nose,.57);
    float highlight=softLight(pos,ridge,span*vec2(.092,.27),dir,down);
    float sides=softLight(pos,ridge-dir*span*.125,span*vec2(.09,.24),dir,down)
               +softLight(pos,ridge+dir*span*.125,span*vec2(.09,.24),dir,down);
    float jaw=softLight(pos,mix(jawA,chin,.34),span*vec2(.31,.20),dir,down)
             +softLight(pos,mix(jawB,chin,.34),span*vec2(.31,.20),dir,down);
    float light=.095*cheeks-.070*hollow+.083*highlight-.038*sides-.039*jaw+.008;
    float localLuma=dot(col,vec3(.299,.587,.114));
    col+=vec3(1.,.98,.95)*light*mask*strength*(.60+.65*(1.-localLuma));
  }
  float luma=dot(col,vec3(.299,.587,.114));
  if(abs(look-2.)>.5){
    vec3 base=texture2D(curves,vec2((clamp(luma,0.,1.)*255.+.5)/256.,(look+.5)/8.)).rgb;
    col=base+(col-vec3(luma))*finish.x;
    float vignette=smoothstep(.22,.77,length(uv-.5));
    float grain=texture2D(noiseTile,(floor(uv*outputSize)+.5)/64.).r-.5;
    col=col*(1.-finish.y*vignette)+grain*finish.z;
  }
  gl_FragColor=vec4(col,1.);
}`;
export function makeRenderer(canvas){
  const gl=canvas.getContext('webgl',{alpha:false,antialias:false,preserveDrawingBuffer:true});
  if(!gl) return null;
  function compile(type,code){
    const s=gl.createShader(type);gl.shaderSource(s,code);gl.compileShader(s);
    if(!gl.getShaderParameter(s,gl.COMPILE_STATUS)) throw Error(gl.getShaderInfoLog(s));
    return s;
  }
  const program=gl.createProgram();gl.attachShader(program,compile(gl.VERTEX_SHADER,vertex));
  gl.attachShader(program,compile(gl.FRAGMENT_SHADER,fragment));gl.linkProgram(program);
  if(!gl.getProgramParameter(program,gl.LINK_STATUS)) throw Error(gl.getProgramInfoLog(program));
  gl.useProgram(program);
  const buffer=gl.createBuffer();gl.bindBuffer(gl.ARRAY_BUFFER,buffer);
  gl.bufferData(gl.ARRAY_BUFFER,new Float32Array([-1,-1,1,-1,-1,1,1,1]),gl.STATIC_DRAW);
  const pos=gl.getAttribLocation(program,'position');gl.enableVertexAttribArray(pos);
  gl.vertexAttribPointer(pos,2,gl.FLOAT,false,0,0);
  const texture=gl.createTexture();gl.bindTexture(gl.TEXTURE_2D,texture);
  for(const edge of [gl.TEXTURE_WRAP_S,gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D,edge,gl.CLAMP_TO_EDGE);
  for(const filter of [gl.TEXTURE_MIN_FILTER,gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_2D,filter,gl.LINEAR);
  function addLookup(unit,name,format,width,height,data,filter,wrap){
    gl.activeTexture(gl.TEXTURE0+unit);
    gl.bindTexture(gl.TEXTURE_2D,gl.createTexture());
    for(const edge of [gl.TEXTURE_WRAP_S,gl.TEXTURE_WRAP_T])gl.texParameteri(gl.TEXTURE_2D,edge,wrap);
    for(const param of [gl.TEXTURE_MIN_FILTER,gl.TEXTURE_MAG_FILTER])gl.texParameteri(gl.TEXTURE_2D,param,filter);
    gl.texImage2D(gl.TEXTURE_2D,0,format,width,height,0,format,gl.UNSIGNED_BYTE,data);
    gl.uniform1i(gl.getUniformLocation(program,name),unit);
  }
  addLookup(1,'curves',gl.RGBA,256,8,curveAtlas,gl.LINEAR,gl.CLAMP_TO_EDGE);
  addLookup(2,'noiseTile',gl.LUMINANCE,noiseWidth,noiseWidth,noise,gl.NEAREST,gl.REPEAT);
  gl.activeTexture(gl.TEXTURE0);
  const uniform=Object.fromEntries(['size','strength','face','look','finish','outputSize','mirror','eyeA','eyeB','nose','mouth','forehead','chin','cheekA','cheekB','jawA','jawB','bridge','coverage'].map(name=>[name,gl.getUniformLocation(program,name)]));
  let texWidth=0,texHeight=0;
  return function draw(source,points,settings){
    const w=source.videoWidth||source.naturalWidth||source.width,h=source.videoHeight||source.naturalHeight||source.height;
    if(!w||!h) return;
    const {width:cw,height:ch,coverage}=outputFrame(w,h,settings.format);
    if(canvas.width!==cw||canvas.height!==ch){canvas.width=cw;canvas.height=ch;}
    gl.viewport(0,0,cw,ch);
    if(texWidth!==w||texHeight!==h){
      gl.texImage2D(gl.TEXTURE_2D,0,gl.RGB,gl.RGB,gl.UNSIGNED_BYTE,source);texWidth=w;texHeight=h;
    }else gl.texSubImage2D(gl.TEXTURE_2D,0,0,0,gl.RGB,gl.UNSIGNED_BYTE,source);
    gl.uniform2f(uniform.size,w,h);gl.uniform1f(uniform.coverage,coverage);
    gl.uniform1f(uniform.strength,settings.beauty/100);gl.uniform1f(uniform.face,points?1:0);
    gl.uniform1f(uniform.mirror,settings.mirror?1:0);
    const stock=stockFor(settings.tone);
    gl.uniform1f(uniform.look,stock.row);
    gl.uniform3f(uniform.finish,stock.sat,stock.edge,stock.grain/255);
    gl.uniform2f(uniform.outputSize,cw,ch);
    if(points){
      const mid=(a,b)=>[(points[a].x+points[b].x)*w/2,(points[a].y+points[b].y)*h/2];
      for(const [key,a,b] of [['eyeA',33,133],['eyeB',362,263],['nose',1,1],['mouth',13,14],['forehead',10,10],['chin',152,152],['cheekA',50,101],['cheekB',280,330],['jawA',172,136],['jawB',397,365],['bridge',168,168]]){
        gl.uniform2fv(uniform[key],mid(a,b));
      }
    }
    gl.drawArrays(gl.TRIANGLE_STRIP,0,4);
  };
}
// WebGL and Canvas use the same stock curves, texture tile and output framing.
export function make2DRenderer(canvas){
  const ctx=canvas.getContext('2d',{alpha:false,willReadFrequently:true});
  let vignette=null;
  return function draw(source,_points,settings){
    const w=source.videoWidth||source.naturalWidth||source.width;
    const h=source.videoHeight||source.naturalHeight||source.height;
    if(!w||!h)return;
    const {width,height,coverage}=outputFrame(w,h,settings.format);
    if(canvas.width!==width||canvas.height!==height){
      canvas.width=width;canvas.height=height;vignette=null;
    }
    const imageWidth=width/coverage,margin=(width-imageWidth)/2;
    ctx.fillStyle='#1b1614';ctx.fillRect(0,0,width,height);
    ctx.save();
    if(settings.mirror){ctx.translate(width,0);ctx.scale(-1,1);}
    ctx.drawImage(source,margin,0,imageWidth,height);ctx.restore();
    const stock=stockFor(settings.tone);
    if(stock===stocks.color)return;
    if(!vignette){
      // Only recompute the radial mask when the sensor or selected aspect changes.
      vignette=new Uint8Array(width*height);
      const xSquared=Float32Array.from({length:width},(_,x)=>((x+.5)/width-.5)**2);
      for(let y=0;y<height;y++){
        const ySquared=((y+.5)/height-.5)**2;
        for(let x=0;x<width;x++){
          const t=Math.max(0,Math.min(1,(Math.sqrt(xSquared[x]+ySquared)-.22)/.55));
          vignette[y*width+x]=Math.round(255*t*t*(3-2*t));
        }
      }
    }
    const left=Math.max(0,Math.ceil(margin-.5)),right=Math.min(width,Math.ceil(margin+imageWidth-.5));
    const frame=ctx.getImageData(left,0,right-left,height),data=frame.data;
    const {base,chroma}=stock,falloff=stock.edge/255,grain=stock.grain/255;
    let p=0;
    for(let y=0;y<height;y++){
      const row=y*width,tileY=(y&63)*noiseWidth;
      for(let x=left;x<right;x++,p+=4){
        const r=data[p],g=data[p+1],b=data[p+2],i=((77*r+150*g+29*b+128)>>8)*3;
        const light=1-vignette[row+x]*falloff,n=(noise[tileY+(x&63)]-127.5)*grain;
        data[p]=(chroma[r]+base[i])*light+n;
        data[p+1]=(chroma[g]+base[i+1])*light+n;
        data[p+2]=(chroma[b]+base[i+2])*light+n;
      }
    }
    ctx.putImageData(frame,left,0);
  };
}
export async function makeTracker(){
  const {FaceLandmarker,FilesetResolver}=await import('./vendor/vision_bundle.mjs');
  const vision=await FilesetResolver.forVisionTasks('./vendor/wasm');
  const detector=await FaceLandmarker.createFromOptions(vision,{
    baseOptions:{modelAssetPath:'./vendor/face_landmarker.task',delegate:'CPU'},
    runningMode:'IMAGE',numFaces:1,minFaceDetectionConfidence:.42,
    minFacePresenceConfidence:.45,outputFaceBlendshapes:false
  });
  const small=document.createElement('canvas'),ctx=small.getContext('2d',{willReadFrequently:true});
  return function detect(source){
    const w=source.videoWidth||source.naturalWidth||source.width,h=source.videoHeight||source.naturalHeight||source.height;
    if(!w||!h)return null;
    const scale=Math.min(1,640/Math.max(w,h)),dw=Math.round(w*scale),dh=Math.round(h*scale);
    if(dw!==small.width||dh!==small.height){small.width=dw;small.height=dh;}
    ctx.drawImage(source,0,0,dw,dh);
    return detector.detect(small).faceLandmarks[0]||null;
  };
}
