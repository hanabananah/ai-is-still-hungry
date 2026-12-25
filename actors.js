/* Turns the packed sculpts in people.js and monster.js into skinned, lit three.js characters. */
const bytes=s=>Uint8Array.from(atob(s),c=>c.charCodeAt(0));
/* no light may overflow: thin wet metal under a floodlight otherwise turns into black sparks */
THREE.ShaderChunk.opaque_fragment='outgoingLight=clamp(outgoingLight,0.,24.);if(!(dot(outgoingLight,vec3(1.))<100.))outgoingLight=vec3(0.);\n'+THREE.ShaderChunk.opaque_fragment;
const NOISE=`
float h31(vec3 p){p=fract(p*.1031);p+=dot(p,p.zyx+31.32);return fract((p.x+p.y)*p.z);}
float vn(vec3 p){vec3 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);
 return mix(mix(mix(h31(i),h31(i+vec3(1,0,0)),f.x),mix(h31(i+vec3(0,1,0)),h31(i+vec3(1,1,0)),f.x),f.y),mix(mix(h31(i+vec3(0,0,1)),h31(i+vec3(1,0,1)),f.x),mix(h31(i+vec3(0,1,1)),h31(i+vec3(1,1,1)),f.x),f.y),f.z);}
vec3 bumpN(vec3 n,vec3 vp,float h){vec3 dx=dFdx(vp),dy=dFdy(vp);float a=dFdx(h),b=dFdy(h);vec3 r1=cross(dy,n),r2=cross(n,dx);float d=dot(dx,r1);vec3 g=sign(d)*(a*r1+b*r2);return normalize(max(abs(d),1e-9)*n-g);}`;

function geometry(d){
  const g=new THREE.BufferGeometry(),q=new Uint16Array(bytes(d.p).buffer),p=new Float32Array(q.length);
  for(let i=0;i<q.length;i++)p[i]=d.lo[i%3]+q[i]*d.sc;
  const A=(n,a,s,norm)=>g.setAttribute(n,new THREE.BufferAttribute(a,s,norm));
  A('position',p,3);A('normal',new Int8Array(bytes(d.nr).buffer),3,true);A('aCol',bytes(d.c),4,true);
  A('skinIndex',bytes(d.ji),4);A('skinWeight',bytes(d.jw),4,true);if(d.x)A('aX',bytes(d.x),d.xs||2,true);if(d.uv)A('uv',new Uint16Array(bytes(d.uv).buffer),2,true);
  const ix=bytes(d.ix).buffer;g.setIndex(new THREE.BufferAttribute(d.n<65536?new Uint16Array(ix):new Uint32Array(ix),1));
  return g;
}
/* a person's picture and relief map travel inside their file */
async function picture(src,srgb){const im=new Image();im.src=src;await im.decode();const x=new THREE.Texture(im);x.flipY=false;if(srgb)x.colorSpace=THREE.SRGBColorSpace;x.anisotropy=4;x.needsUpdate=true;return x}
/* one material for a whole person: skin, eyes, hair, cloth and shoe leather are told apart per vertex. everyone is soaked */
async function personMaterial(d){
  const[map,normalMap]=await Promise.all([picture(d.img,true),picture(d.nrm,false)]);
  const m=new THREE.MeshStandardMaterial({map,normalMap,roughness:1,metalness:0,side:THREE.DoubleSide,alphaTest:.42,alphaToCoverage:true});
  m.onBeforeCompile=s=>{
    s.vertexShader=s.vertexShader.replace('#include <common>','#include <common>\nattribute vec4 aCol;attribute vec2 aX;varying float vAO;varying vec2 vX;varying vec3 vR;')
      .replace('#include <begin_vertex>','#include <begin_vertex>\nvAO=aCol.a;vX=aX;vR=position;');
    s.fragmentShader=s.fragmentShader.replace('#include <common>','#include <common>\nvarying float vAO;varying vec2 vX;varying vec3 vR;'+NOISE)
      .replace('#include <roughnessmap_fragment>',`float kd=vX.y,skin=1.-step(.12,kd),wet=smoothstep(.42,.72,vn(vR*vec3(34.,7.,34.))*.6+vn(vR*vec3(90.,16.,90.))*.4);
        float roughnessFactor=mix(vX.x,vX.x*mix(.72,.5,skin),wet*step(kd,.9));if(kd>.62&&kd<.9)diffuseColor.rgb*=mix(1.,.62,wet*.8);`)
      .replace('#include <normal_fragment_maps>',`
        #include <normal_fragment_maps>
        float near=1.-smoothstep(2.5,7.,length(vViewPosition));
        if(near>0.){float hh=0.;
          if(skin>.5)hh=(vn(vR*640.)+.6*vn(vR*1400.))*.00010+wet*.0002;
          else if(kd>.4&&kd<.62)hh=vn(vR*vec3(700.,50.,700.))*.0006;
          else if(kd>.62&&kd<.9)hh=vn(vR*420.)*.00022;
          normal=bumpN(normal,-vViewPosition,hh*near);
        }`)
      .replace('#include <aomap_fragment>',`float ao=vAO;reflectedLight.indirectDiffuse*=ao;reflectedLight.indirectSpecular*=ao*ao;reflectedLight.directDiffuse*=mix(ao,1.,.35);reflectedLight.directSpecular*=mix(ao,1.,.15);
        if(skin>.5){float w=pow(1.-saturate(dot(normal,normalize(vViewPosition))),2.);reflectedLight.directDiffuse*=1.+vec3(.45,.08,.02)*w;}`);
  };
  m.customProgramCacheKey=()=>'person';
  return m;
}
const BN=['hips','spine','chest','neck','head','uaL','faL','haL','uaR','faR','haR','thL','shL','ftL','thR','shR','ftR'],BP=[-1,0,1,2,3,2,5,6,2,8,9,0,11,12,0,14,15];
const _q=new THREE.Quaternion(),_v=new THREE.Vector3();
/* a person: skeleton at rest is unrotated, so motion-capture world rotations apply directly */
class Person{
  constructor(d,geo,mat){
    this.d=d;this.g=new THREE.Group();const J=d.j;
    this.b=BN.map(n=>{const b=new THREE.Bone();b.name=n;return b});
    BN.forEach((n,i)=>{const p=BP[i],a=J[n],o=p<0?[0,0,0]:J[BN[p]];this.b[i].position.set(a[0]-o[0],a[1]-o[1],a[2]-o[2]);if(p>=0)this.b[p].add(this.b[i])});
    this.m=new THREE.SkinnedMesh(geo,mat);this.m.add(this.b[0]);this.g.add(this.m);this.m.updateMatrixWorld(true);this.m.bind(new THREE.Skeleton(this.b));
    this.m.frustumCulled=false;this.m.castShadow=true;
    // arms were captured in a T-pose and sculpted hanging: fix rotation
    const fix=(a,b,s)=>{const v=new THREE.Vector3(J[b][0]-J[a][0],J[b][1]-J[a][1],J[b][2]-J[a][2]).normalize();return new THREE.Quaternion().setFromUnitVectors(v,new THREE.Vector3(s,0,0))};
    const L=fix('uaL','faL',1),L2=fix('faL','haL',1),R=fix('uaR','faR',-1),R2=fix('faR','haR',-1);this.fix={uaL:L,faL:L2,haL:L2,uaR:R,faR:R2,haR:R2};
    this.w=BN.map(()=>new THREE.Quaternion());this.leg=Math.abs(J.thL[1]-J.ftL[1]);this.hy=J.hips[1];
  }
  /* run: motion-capture cycle, ph: phase 0..1, look: head yaw, panic: arms thrown up */
  pose(run,ph,look=0,raise=0,carry=0){
    const N=36,f=((ph%1)+1)%1*N,i=f|0,k=f-i,n=(i+1)%N;
    BN.forEach((b,j)=>{const a=run[b][i],c=run[b][n],w=this.w[j];w.set(a[0],a[1],a[2],a[3]);_q.set(c[0],c[1],c[2],c[3]);w.slerp(_q,k);
      if(this.fix[b])w.multiply(this.fix[b]);
      if(b=='head'&&look){_q.setFromAxisAngle(_v.set(0,1,0),look);w.premultiply(_q)}
      if(b=='chest'&&look){_q.setFromAxisAngle(_v.set(0,1,0),look*.35);w.premultiply(_q)}
      if(raise&&(b=='uaL'||b=='faL')){_q.setFromAxisAngle(_v.set(0,0,1),raise*(b=='uaL'?1.5:2.1)+Math.sin(ph*12.6)*.25*raise);w.slerp(_q,raise*.85)}
      if(carry&&(b=='uaL'||b=='faL'||b=='haL')){ // the arm that will not let go of its job
        if(!this.hold){const J=this.d.j,D=(a,b)=>new THREE.Vector3(J[b][0]-J[a][0],J[b][1]-J[a][1],J[b][2]-J[a][2]).normalize(),F=new THREE.Quaternion().setFromUnitVectors(D('faL','haL'),new THREE.Vector3(.20,.10,.95).normalize());this.hold={uaL:new THREE.Quaternion().setFromUnitVectors(D('uaL','faL'),new THREE.Vector3(.30,-.95,.10).normalize()),faL:F,haL:F}}
        w.slerp(this.hold[b],carry)}
      const p=BP[j];if(p<0)this.b[j].quaternion.copy(w);else this.b[j].quaternion.copy(this.w[p]).invert().multiply(w)});
    this.b[0].position.y=this.hy+(run._y[i]*(1-k)+run._y[n]*k)*this.leg-.03;
  }
}

/* ------------------------------------------------------------------ Andrea Izza
   Two bodies on one skeleton. Underneath: something gaunt, with nothing in its chest or behind its eyes.
   On top: the plush costume people wave back at. TEAR decides how much costume is left. */
const TEAR=`
uniform float uTear,uFlash;
float tearD(vec3 r){
  float seam=mix(-.02,2.2,uTear),rag=(vn(r*vec3(2.1,3.3,2.1))-.5)*.34+(vn(r*8.)-.5)*.10+(vn(r*27.)-.5)*.035;
  float d=r.x-seam-rag,hl=vn(r*2.5+7.)*.66+vn(r*6.1+2.)*.34;
  d=min(d,(hl-mix(.16,.70,uTear))*.9);
  d=max(d,.31+rag*.35-length(r-vec3(.33,3.10,.56)));   // the eye is always the last thing to go
  return d-uFlash*9.;
}`;
function hook(m,shared,v,f){m.onBeforeCompile=s=>{for(const k in shared)s.uniforms[k]=shared[k];if(m.userData.uS)s.uniforms.uS=m.userData.uS;
  s.vertexShader=s.vertexShader.replace('#include <common>','#include <common>\nattribute vec4 aCol,aX;varying vec4 vC,vX;varying vec3 vR;uniform float uS,uT;').replace('#include <begin_vertex>','#include <begin_vertex>\nvC=aCol;vX=aX;vR=position;'+v);
  s.fragmentShader=s.fragmentShader.replace('#include <common>','#include <common>\nvarying vec4 vC,vX;varying vec3 vR;uniform float uS,uT;'+NOISE+(f.pre||''));
  for(const[k,c]of Object.entries(f))if(k!='pre')s.fragmentShader=s.fragmentShader.replace(`#include <${k}>`,c)}}
const AO='float ao=vC.a;reflectedLight.indirectDiffuse*=ao;reflectedLight.indirectSpecular*=ao*ao;reflectedLight.directDiffuse*=mix(ao,1.,.25);reflectedLight.directSpecular*=mix(ao*ao,1.,.15);';
function trueMaterial(sh){
  const m=new THREE.MeshStandardMaterial({roughness:1,metalness:0});
  hook(m,sh,'',{color_fragment:'diffuseColor.rgb*=pow(vC.rgb,vec3(2.2));',
    roughnessmap_fragment:'float roughnessFactor=vX.x;',
    normal_fragment_maps:`float hole=vX.y;{float fw=length(fwidth(vR)),fa=1.-smoothstep(.003,.010,fw);
      float hh=vn(vR*vec3(46.,20.,46.))*.0028+vn(vR*96.)*.0014*fa+pow(1.-abs(2.*vn(vR*31.)-1.),3.)*.0018;
      normal=bumpN(normal,-vViewPosition,hh*(1.-hole));roughnessFactor=clamp(roughnessFactor*(.72+.55*vn(vR*15.)),.2,1.);}`,
    aomap_fragment:AO+`{float nv=saturate(dot(normal,normalize(vViewPosition)));reflectedLight.directDiffuse*=1.+vec3(.22,.02,.03)*pow(1.-nv,2.);
      float k=1.-hole;k*=k;reflectedLight.directDiffuse*=k;reflectedLight.directSpecular*=k;reflectedLight.indirectDiffuse*=k;reflectedLight.indirectSpecular*=k;}`});
  m.customProgramCacheKey=()=>'true';return m}
function shellMaterial(sh,k){
  const m=new THREE.MeshStandardMaterial({roughness:1,metalness:0,side:k?THREE.FrontSide:THREE.DoubleSide});m.userData.uS={value:k||0};
  hook(m,sh,k?`transformed+=normal*uS*.058*(.3+.7*aX.z);transformed.y-=uS*uS*.034;transformed.x+=uS*uS*.010*sin(uT*2.3+position.y*5.);`:'',{pre:TEAR,
    color_fragment:k?`float td=tearD(vR);vec3 fp=vR*138.;fp.xz+=.9*sin(vR.yx*23.+vR.zz*17.);float st=h31(floor(fp)),cx=length(fract(fp.xy+fp.z*.37)-.5);
        if(td<.012||vX.z<.05||st<uS*.92+.04||cx>.72-.5*uS)discard;
        float mat=smoothstep(.35,.75,vn(vR*vec3(9.,5.,9.)));diffuseColor.rgb*=pow(vC.rgb,vec3(2.2))*(.30+.95*uS)*(.75+.5*st)*mix(1.,.55,mat*(1.-uS*.4));`
      :`float td=tearD(vR);if(td<0.)discard;vec3 bs=pow(vC.rgb,vec3(2.2))*(vX.z>.05?.34:1.);
        float ed=1.-smoothstep(.0,.045,td);float fz=vn(vR*70.);bs=mix(bs,vec3(.46,.40,.31)*(.45+.75*fz),ed*step(-.5,vX.w-1.+1.));   // stuffing
        if(!gl_FrontFacing)bs=vec3(.055,.035,.026)*(.5+.7*vn(vR*vec3(160.,40.,160.)));diffuseColor.rgb*=bs;`,
    roughnessmap_fragment:'float roughnessFactor=vX.x;',
    normal_fragment_maps:k?'':'normal=bumpN(normal,-vViewPosition,(1.-smoothstep(0.,.05,td))*vn(vR*60.)*.02);',
    aomap_fragment:AO});
  m.customProgramCacheKey=()=>k?'fur2':'shell2';return m}
function clothMaterial(sh){const m=new THREE.MeshStandardMaterial({roughness:.6});hook(m,sh,'',{color_fragment:'diffuseColor.rgb*=pow(vC.rgb,vec3(2.2));',aomap_fragment:AO});m.customProgramCacheKey=()=>'cloth2';return m}
class Monster{
  constructor(D,{shells=14}={}){
    this.g=new THREE.Group();this.sh={uT:{value:0},uTear:{value:0},uFlash:{value:0}};const J=this.J=D.j;
    this.bone={};this.b=D.bn.map(n=>{const b=new THREE.Bone();b.name=n;this.bone[n]=b;return b});
    D.bn.forEach((n,i)=>{const p=D.bp[i],a=J[n],o=p<0?[0,0,0]:J[D.bn[p]];this.b[i].position.set(a[0]-o[0],a[1]-o[1],a[2]-o[2]);this.b[i].userData.p0=this.b[i].position.clone();if(p>=0)this.b[p].add(this.b[i])});
    this.body=new THREE.SkinnedMesh(geometry(D.body),trueMaterial(this.sh));this.g.add(this.body);this.body.add(this.b[0]);this.g.updateMatrixWorld(true);const sk=new THREE.Skeleton(this.b);
    const add=(g,m,cast)=>{const s=new THREE.SkinnedMesh(g,m);s.frustumCulled=false;s.castShadow=cast;this.g.add(s);s.bind(sk,new THREE.Matrix4());return s};
    this.body.frustumCulled=false;this.body.castShadow=true;this.body.bind(sk,new THREE.Matrix4());
    const fg=geometry(D.fur);this.shell=add(fg,shellMaterial(this.sh),true);
    this.shell.customDepthMaterial=(()=>{const m=new THREE.MeshDepthMaterial({depthPacking:THREE.RGBADepthPacking});m.onBeforeCompile=s=>{Object.assign(s.uniforms,this.sh);s.vertexShader='varying vec3 vR;\n'+s.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\nvR=position;');s.fragmentShader='varying vec3 vR;'+NOISE.split('vec3 bumpN')[0]+TEAR+'\n'+s.fragmentShader.replace('#include <map_fragment>','if(tearD(vR)<0.)discard;')};return m})();
    this.fur=[];for(let i=1;i<=shells;i++)this.fur.push(add(fg,shellMaterial(this.sh,i/shells),false));
    this.shoe=add(geometry(D.shoe),clothMaterial(this.sh),true);
    const at=(bone,o,x,y,z)=>{const p=J[bone];o.position.set(x-p[0],y-p[1],z-p[2]);this.bone[bone].add(o);return o};this.at=at;
    let sd=11;const R=()=>(sd=(sd*16807)%2147483647)/2147483647;
    /* its own teeth: long, thin, too many, and more of them further in */
    const tg=new THREE.CylinderGeometry(.004,.0165,1,8,6);tg.translate(0,.5,0);{const p=tg.attributes.position;for(let i=0;i<p.count;i++){const y=p.getY(i);p.setZ(i,p.getZ(i)*.8-y*y*.09);p.setX(i,p.getX(i)*(1+.10*Math.sin(y*9)))}tg.computeVertexNormals()}
    const tm=new THREE.MeshStandardMaterial({color:'#fff',roughness:.3});tm.onBeforeCompile=s=>{s.vertexShader=s.vertexShader.replace('#include <common>','#include <common>\nvarying float vH;').replace('#include <begin_vertex>','#include <begin_vertex>\nvH=position.y;');s.fragmentShader=s.fragmentShader.replace('#include <common>','#include <common>\nvarying float vH;').replace('#include <color_fragment>','#include <color_fragment>\ndiffuseColor.rgb*=mix(vec3(.16,.07,.05),vec3(1.,.93,.78),smoothstep(.02,.45,vH));')};
    const lip=(x,up)=>2.50+.20*x*x+(up?1:-1)*.235*Math.sqrt(Math.max(0,1-(x/.72)**2)),M=new THREE.Matrix4(),Q=new THREE.Quaternion(),E=new THREE.Euler(),V=(x,y,z)=>new THREE.Vector3(x,y,z),C=new THREE.Color();
    for(const up of[1,0]){const L=[];for(let row=0;row<4;row++)for(let x=-.66;x<=.66;x+=.043+R()*.03+row*.012){const l=(.17+R()*.19)*(1-Math.abs(x)*.55)*(1-row*.13),z=.535-.55*x*x-row*.105;L.push([x+(R()-.5)*.02,lip(x,up)+(up?.035:-.035),z,(up?Math.PI:0)+(R()-.5)*.34,(R()-.5)*.5,1+R()*.9,l,row])}
      const b=up?'head':'jaw',o=J[b],im=new THREE.InstancedMesh(tg,tm,L.length);L.forEach((a,i)=>{im.setMatrixAt(i,M.compose(V(a[0]-o[0],a[1]-o[1],a[2]-o[2]),Q.setFromEuler(E.set(a[3],0,a[4])),V(a[5],a[6],a[5])));im.setColorAt(i,C.set('#b9a582').multiplyScalar((.55+R()*.5)*(1-a[7]*.2)))});im.frustumCulled=false;this.bone[b].add(im)}
    {const L=[];for(let r=0;r<4;r++){const n=20-r*3,rad=.30-r*.05,z=.16-r*.16;for(let i=0;i<n;i++){const a=i/n*6.283+r*.3;L.push([Math.cos(a)*rad*1.25,2.48-r*.02+Math.sin(a)*rad*.8,z,a+Math.PI/2,.12-r*.012,.5-r*.1])}}
      const o=J.head,im=new THREE.InstancedMesh(tg,tm,L.length);L.forEach((a,i)=>{im.setMatrixAt(i,M.compose(V(a[0]-o[0],a[1]-o[1],a[2]-o[2]),Q.setFromEuler(E.set(-.5,0,a[3])),V(1.1,a[4],1.1)));im.setColorAt(i,C.set('#8d7a60').multiplyScalar(a[5]))});im.frustumCulled=false;this.bone.head.add(im)}
    /* the teeth it shows you: clean, round, evenly spaced */
    this.toy=[];const wm=new THREE.MeshStandardMaterial({color:'#f3ead6',roughness:.35});
    for(const up of[1,0])for(let i=0;i<5;i++){const x=.075+i*.098,h=.13-(i>2?.016*(i-2):0),g=new THREE.CapsuleGeometry(.043,h*.42,5,12);g.scale(1.12,1,.55);const t=at(up?'head':'jaw',new THREE.Mesh(g,wm),x,2.50+.26*x*x+(up?1:-1)*(.225*Math.sqrt(1-(x/.68)**2)-(up?.075:.045)),.84-.62*x*x);t.rotation.y=x*1.05;t.userData.x=x;this.toy.push(t)}
    /* the eye it shows you: warm, brown, glassy, like something you slept next to as a child */
    const ey=this.eye=at('head',new THREE.Group(),.33,3.10,.56);ey.add(new THREE.Mesh(new THREE.SphereGeometry(.247,40,28),new THREE.MeshStandardMaterial({color:'#e9dfcd',roughness:.08})));
    const cv=document.createElement('canvas');cv.width=cv.height=256;const x=cv.getContext('2d');let g=x.createRadialGradient(128,140,30,128,128,126);g.addColorStop(0,'#c9772a');g.addColorStop(.62,'#8a4312');g.addColorStop(.88,'#3c1a08');g.addColorStop(1,'#0c0503');x.fillStyle=g;x.fillRect(0,0,256,256);
    for(let i=0;i<220;i++){x.strokeStyle=`rgba(${i%3?'255,190,96':'60,24,8'},${.05+R()*.17})`;x.lineWidth=.8+R()*1.6;const a=R()*6.28;x.beginPath();x.moveTo(128+Math.cos(a)*66,128+Math.sin(a)*66);x.lineTo(128+Math.cos(a)*(100+R()*20),128+Math.sin(a)*(100+R()*20));x.stroke()}
    x.fillStyle='#010101';x.beginPath();x.arc(128,128,74,0,7);x.fill();x.fillStyle='#fffdf6';x.beginPath();x.ellipse(94,86,17,21,-.5,0,7);x.fill();x.globalAlpha=.55;x.beginPath();x.arc(160,166,8,0,7);x.fill();
    const tx=new THREE.CanvasTexture(cv);tx.colorSpace=THREE.SRGBColorSpace;const ig=new THREE.SphereGeometry(.2505,36,20,0,6.2832,0,.86);ig.rotateX(Math.PI/2);const ip=ig.attributes.position,iu=ig.attributes.uv;for(let i=0;i<ip.count;i++)iu.setXY(i,.5+ip.getX(i)/.38,.5+ip.getY(i)/.38);
    this.iris=new THREE.Mesh(ig,new THREE.MeshStandardMaterial({map:tx,roughness:.03,emissive:'#fff',emissiveMap:tx,emissiveIntensity:.03}));ey.add(this.iris);
    /* what is behind it: a hole with one cold point at the bottom */
    const pm=new THREE.MeshBasicMaterial({color:new THREE.Color('#dfe9ff').multiplyScalar(1.6)});this.pin=[-1,1].map(s=>at('head',new THREE.Mesh(new THREE.SphereGeometry(.0115,10,8),pm),s*.30,3.09,.34));
    /* party hat, still on */
    const hat=this.hat=new THREE.Group(),hc=document.createElement('canvas');hc.width=hc.height=256;const h=hc.getContext('2d');h.fillStyle='#1f7f8f';h.fillRect(0,0,256,256);h.fillStyle='#e8b93c';for(let i=0;i<34;i++){h.beginPath();h.arc((i*53)%256,(i*97)%256,11,0,7);h.fill()}for(let i=0;i<1800;i++){h.fillStyle=`rgba(${i%2?'0,0,0':'120,70,30'},${R()*.22})`;h.fillRect(R()*256,R()*256,1+R()*5,1+R()*5)}
    const ht=new THREE.CanvasTexture(hc);ht.colorSpace=THREE.SRGBColorSpace;const hm=new THREE.Mesh(new THREE.ConeGeometry(.17,.42,32,6,true),new THREE.MeshStandardMaterial({map:ht,roughness:.75,side:2}));{const p=hm.geometry.attributes.position;for(let i=0;i<p.count;i++){const y=p.getY(i);p.setX(i,p.getX(i)+Math.max(0,y)*Math.max(0,y)*.5)}hm.geometry.computeVertexNormals()}hm.position.y=.21;
    const pg=new THREE.IcosahedronGeometry(.055,3),pp=pg.attributes.position;for(let i=0;i<pp.count;i++){const k=1+(R()-.5)*.5;pp.setXYZ(i,pp.getX(i)*k,pp.getY(i)*k,pp.getZ(i)*k)}pg.computeVertexNormals();const pom=new THREE.Mesh(pg,new THREE.MeshStandardMaterial({color:'#c9446f',roughness:.95}));pom.position.set(.025,.43,0);hat.add(hm,pom);at('tip',hat,.09,4.40,-.13);hat.rotation.set(.12,0,-.30);
    this.open=0;this.throat=at('head',new THREE.PointLight('#93a6c8',0,3.2,1.8),0,2.5,.95);this.hands=[];
  }
  /* people it has already eaten, still trying to climb out between the ribs */
  addHands(geo,skins){let sd=5;const R=()=>(sd=(sd*16807)%2147483647)/2147483647;for(let i=0;i<10;i++){const s=i%2?1:-1,y=2.12-.135*(i%7)-.04*R(),m=new THREE.Mesh(geo,skins[i%skins.length]);this.at(s<0?'ribL':'ribR',m,s*(.10+R()*.10),y-.05,.20+R()*.08);m.rotation.set(1.05+R()*.5,s*(.3+R()*.5),s*(.5+R()*1.));m.userData={r:m.rotation.clone(),p:R()*6};m.scale.setScalar(.001);this.hands.push(m)}}
  /* t seconds, ph stride phase, o mouth 0..1, lean, reach 0..1, blink, tear 0..1, still 0..1 (title: it just stands there and waves), full 0..1 */
  pose(t,ph,o,lean=0,reach=0,blink=0,tear=0,still=0,full=0){
    const B=this.bone,S=Math.sin,a=ph*Math.PI*2,w=1-still,H=n=>{const s=S(n*127.1)*43758.5453;return s-Math.floor(s)};
    this.sh.uT.value=t;this.sh.uTear.value=tear;
    // it moves like something that learned walking from footage: smooth, then a dropped frame
    const k=Math.floor(t*11),jerk=H(Math.floor(t*1.35))>.62?1:0,j1=(H(k)-.5)*jerk,j2=(H(k+.37)-.5)*jerk,br=S(t*1.15);
    const r=B.root;r.position.copy(r.userData.p0);r.position.y+=w*(Math.abs(S(a))*.13-.13-.14*reach)+still*.012*br;r.rotation.set(.10+w*.10+.22*reach+w*.04*S(a*2),w*.13*S(a)+lean*.25,-lean*.28+w*.07*S(a)+still*.02*S(t*.5));
    B.head.rotation.set(-.04-.12*reach-.20*o+w*.04*S(a*2+.6)+.10*j1,w*.10*S(a*.5)+.16*j2-lean*.2,still*(.10+.16*S(t*.31))+w*.09*S(a+.5)+lean*.12+.34*j1);B.tip.rotation.set(.07*S(a*2+1.6)*w,0,.09*S(a+1.4)*w-lean*.3-.3*j1);
    B.jaw.rotation.x=-.33+1.02*o+.05*j2+still*.02*br;B.jaw.position.copy(B.jaw.userData.p0);B.jaw.position.y+=.03-.26*o;B.jaw.position.z-=.05*o;
    const rb=.05*br+.42*o+.10*j2;B.ribL.rotation.set(0,-rb,0);B.ribR.rotation.set(0,rb,0);
    B.aL1.rotation.set(-.15-.55*reach+w*.32*S(a),-.45*reach,w*(.10+.22*S(a+.4))-.22*reach+.12*j2);B.aL2.rotation.set(-.75*reach+.10*S(t*1.7),.55*reach,w*.22*S(a+1.1)+.12*reach+.25*j1);B.aL3.rotation.set(-.35*reach+.16*S(t*2.3)+.5*j2,.15*S(t*1.9),.12*S(t*2.9)+.4*j1);
    const wv=still*S(t*3.4)*.17+w*S(t*4.6)*.20;B.aR1.rotation.set(0,w*.10*S(a),.05-w*.16*S(a));B.aR2.rotation.set(0,0,.05+wv);     // it never stops waving
    B.lL1.rotation.set(w*(-.62*S(a)-.12),0,0);B.lL2.rotation.set(w*(.30+.55*S(a+1.2)),0,0);B.lR1.rotation.set(w*(.62*S(a)-.12),0,0);B.lR2.rotation.set(w*(.42-.55*S(a+1.2)),0,0);
    B.bL1.rotation.set(.10*S(t*.9)+.3*j1,.12*S(t*1.3),.12*S(t*.7)+.22*j2-.25*reach);B.bL2.rotation.set(-.4*reach+.14*S(t*1.6),.10*S(t*2.1),.16*S(t*1.2+1)+.4*j1+.3*reach);
    B.bM1.rotation.set(.10*S(t*1.1+2),.10*S(t*1.5),.14*S(t*.8+2)-.2*j1);B.bM2.rotation.set(-.35*reach+.12*S(t*1.9),.14*S(t*1.4),.16*S(t*1.7)+.4*j2);
    this.eye.rotation.set(.05*S(t*.7)+.03,.10*S(t*.53)+lean*.3,0);this.eye.scale.y=1-blink*.94;
    for(const p of this.toy)p.visible=!this.sh.uFlash.value&&p.userData.x>2.2*tear+.04;this.pin.forEach((p,i)=>{p.scale.setScalar(1+.5*(H(k*.7+i)-.5))});
    this.hands.forEach((m,i)=>{const on=Math.max(0,Math.min(1,full*11-i));m.scale.setScalar(.001+.78*on);const u=m.userData;m.rotation.set(u.r.x+.20*S(t*2.1+u.p),u.r.y+.2*S(t*1.3+u.p*2),u.r.z+.18*S(t*2.7+u.p))});
  }
}
