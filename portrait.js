import {outputFrame} from './framing.js';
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
uniform sampler2D frame;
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
  if(look<.5){
    vec3 warm=vec3(luma*1.04+.038,luma*.966+.025,luma*.85+.024);
    col=mix(col,warm,.74);
  }else if(look<1.5){
    col=vec3(clamp((luma-.48)*1.085+.49,.024,.98));
  }
  if(look<1.5){
    float vignette=smoothstep(.22,.77,length(uv-.5));
    float grain=fract(sin(mod(dot(floor(st*size),vec2(12.9898,78.233)),6.2831))*43758.5453)-.5;
    col=col*(1.-.10*vignette)+grain*.027;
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
  const uniform=Object.fromEntries(['size','strength','face','look','mirror','eyeA','eyeB','nose','mouth','forehead','chin','cheekA','cheekB','jawA','jawB','bridge','coverage'].map(name=>[name,gl.getUniformLocation(program,name)]));
  let texWidth=0,texHeight=0;
  return function draw(source,points,settings){
    const w=source.videoWidth||source.naturalWidth,h=source.videoHeight||source.naturalHeight;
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
    gl.uniform1f(uniform.look,{warm:0,silver:1,color:2}[settings.tone]);
    if(points){
      const mid=(a,b)=>[(points[a].x+points[b].x)*w/2,(points[a].y+points[b].y)*h/2];
      for(const [key,a,b] of [['eyeA',33,133],['eyeB',362,263],['nose',1,1],['mouth',13,14],['forehead',10,10],['chin',152,152],['cheekA',50,101],['cheekB',280,330],['jawA',172,136],['jawB',397,365],['bridge',168,168]]){
        gl.uniform2fv(uniform[key],mid(a,b));
      }
    }
    gl.drawArrays(gl.TRIANGLE_STRIP,0,4);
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
    const w=source.videoWidth||source.naturalWidth,h=source.videoHeight||source.naturalHeight;
    if(!w||!h)return null;
    const scale=Math.min(1,640/Math.max(w,h)),dw=Math.round(w*scale),dh=Math.round(h*scale);
    if(dw!==small.width||dh!==small.height){small.width=dw;small.height=dh;}
    ctx.drawImage(source,0,0,dw,dh);
    return detector.detect(small).faceLandmarks[0]||null;
  };
}
