/* The endless track, the stadium, the lights that go out, weather, and what people carry. */
const V3=THREE.Vector3,hash=n=>{const s=Math.sin(n*127.1+3.7)*43758.5453;return s-Math.floor(s)};
const std=(color,roughness=.6,metalness=0,o={})=>new THREE.MeshStandardMaterial({color,roughness,metalness,...o});
function tex(w,h,draw,srgb=true){const c=document.createElement('canvas');c.width=w;c.height=h;draw(c.getContext('2d'),w,h);const t=new THREE.CanvasTexture(c);if(srgb)t.colorSpace=THREE.SRGBColorSpace;t.anisotropy=4;return t}
const LOOP=192;   // metres before the world repeats; far beyond what the dark lets you see

function buildWorld(scene,quality){
  const W={scroll:0,uS:{value:0},uL:{value:1},life:1},W0=new THREE.Group();scene.add(W0);
  /* ground: one plane; the shader draws lanes, granules, wear and puddles, and slides them by uS */
  const gm=std('#fff',1);
  gm.onBeforeCompile=s=>{s.uniforms.uS=W.uS;
    s.vertexShader=s.vertexShader.replace('#include <common>','#include <common>\nvarying vec3 vW;').replace('#include <begin_vertex>','#include <begin_vertex>\nvW=(modelMatrix*vec4(position,1.)).xyz;');
    s.fragmentShader=s.fragmentShader.replace('#include <common>','#include <common>\nvarying vec3 vW;uniform float uS;float gW,gH,gA;'+NOISE)
     .replace('#include <color_fragment>',`
      vec3 g=vec3(vW.x,0.,mod(vW.z+uS,${LOOP}.));float ds=length(vViewPosition),fw=fwidth(vW.x),fz=fwidth(vW.z);
      float big=vn(g*.35+3.)*.6+vn(g*1.3)*.4,fine=vn(g*vec3(90.,1.,90.)),nr=1.-smoothstep(4.,14.,ds);
      gA=step(abs(vW.x),4.94);
      vec3 rub=mix(vec3(.17,.028,.018),vec3(.095,.017,.014),big);rub*=mix(1.,.55+.9*fine,nr);
      vec3 asp=vec3(.018,.019,.021)*(.6+.8*big)*mix(1.,.5+fine,nr);
      vec3 col=mix(asp,rub,gA);
      float lx=abs(fract(vW.x/1.22)-.5);lx=(.5-lx)*1.22;float ln=(1.-smoothstep(.025,.03+fw,lx))*step(abs(vW.x),4.95);
      float worn=smoothstep(.28,.62,vn(g*2.1+9.)*.6+vn(g*vec3(17.,1.,17.))*.4);ln*=.25+.75*worn;
      col=mix(col,vec3(.62,.58,.5),ln*.85);
      float seam=(1.-smoothstep(.01,.014+fz,abs(mod(g.z,12.)-6.)));col*=1.-.5*seam*gA;
      gW=smoothstep(.50,.66,vn(g*.42+20.)*.7+vn(g*1.7+4.)*.3);col*=mix(1.,.45,gW);
      gH=mix(fine*.006*nr,0.,gW);diffuseColor.rgb=col;`)
     .replace('#include <roughnessmap_fragment>','float roughnessFactor=mix(.62,.07,gW);')
     .replace('#include <normal_fragment_maps>','normal=bumpN(normal,-vViewPosition,gH+gW*(vn(g*vec3(14.,1.,14.)+vec3(0.,uS*.6,0.))*.0022));')};
  const ground=new THREE.Mesh(new THREE.PlaneGeometry(120,190),gm);ground.rotation.x=-Math.PI/2;ground.position.z=-70;ground.receiveShadow=true;W0.add(ground);

  /* things that slide past and wrap */
  const slide=[];const put=(o,z,len=LOOP)=>{slide.push({o,z,len});W0.add(o);return o};
  // words worn into the paint
  ['DOOM','DESPAIR','REGRET','DEPRESSION','BURNOUT','DOOM','DESPAIR','REGRET'].forEach((w,i)=>{
    const t=tex(1024,256,(x,a,b)=>{x.fillStyle='#fff';x.textAlign='center';x.textBaseline='middle';x.font='800 230px Figtree,Arial,sans-serif';const m=x.measureText(w).width;x.save();x.translate(a/2,b/2+8);x.scale(Math.min(1.25,980/m),1);x.fillText(w,0,0);x.restore();
      x.globalCompositeOperation='destination-out';for(let k=0;k<2600;k++){x.globalAlpha=Math.random()*.8;x.beginPath();x.arc(Math.random()*a,Math.random()*b,Math.random()**3*13,0,7);x.fill()}});
    const m=new THREE.Mesh(new THREE.PlaneGeometry(6.6,3.6),std('#8d877b',.7,0,{map:t,transparent:true,opacity:.62,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-2}));m.rotation.x=-Math.PI/2;m.position.y=.006;m.receiveShadow=true;put(m,i*24)});
  // empty stands
  const M4=new THREE.Matrix4(),Q=new THREE.Quaternion(),S=new V3(1,1,1),stands=new THREE.Group();
  const SL=96,rows=8,mods=8,step=new THREE.InstancedMesh(new THREE.BoxGeometry(1,.42,11.6),std('#23262b',.85),rows*mods*2),sg=new THREE.BoxGeometry(.4,.05,.42);
  const back=new THREE.BoxGeometry(.05,.42,.42);back.translate(.2,.22,0);const seatG=mergeG([sg,back]),seat=new THREE.InstancedMesh(seatG,std('#fff',.5),rows*mods*2*11);let a=0,b=0;const C=new THREE.Color();
  for(const sd of[-1,1])for(let m=0;m<mods;m++)for(let r=0;r<rows;r++){const x=sd*(9.6+r*.95),y=.5+r*.44,z=m*12;step.setMatrixAt(a++,M4.compose(new V3(x,y-.2,z),Q.identity(),S));
    for(let k=0;k<11;k++){const g=hash(a*17+k)<.07;Q.setFromAxisAngle(new V3(0,1,0),sd<0?Math.PI:0);seat.setMatrixAt(b,M4.compose(new V3(x,y+(g?-.9:.28),z-5.2+k*1.02),Q,S));seat.setColorAt(b++,sd<0?C.set('#2c3138'):C.set(['#a33a2c','#b98324','#2d6f8f','#8d3f74','#2f7d5b'][(r+k+m)%5]).multiplyScalar(.8))}}
  step.frustumCulled=seat.frustumCulled=false;stands.add(step,seat);W0.add(stands);W.stands=stands;
  // rail
  const rail=new THREE.InstancedMesh(new THREE.CylinderGeometry(.03,.03,1,6),std('#6b6f75',.45,.8),260);a=0;for(const sd of[-1,1]){for(let i=0;i<48;i++)rail.setMatrixAt(a++,M4.compose(new V3(sd*7.6,.5,i*2),Q.identity(),S));for(let i=0;i<8;i++){for(const y of[.95,.5]){Q.setFromAxisAngle(new V3(1,0,0),Math.PI/2);rail.setMatrixAt(a++,M4.compose(new V3(sd*7.6,y,i*12),Q,new V3(1,12,1)))}}}rail.count=a;rail.frustumCulled=false;stands.add(rail);

  /* floodlight towers: each has a day it stops working */
  const glow=tex(128,128,x=>{const g=x.createRadialGradient(64,64,2,64,64,64);g.addColorStop(0,'#fff');g.addColorStop(.18,'#fff8');g.addColorStop(1,'#fff0');x.fillStyle=g;x.fillRect(0,0,128,128)});W.glow=glow;
  const steel=std('#3b3e43',.5,.8),coneM=new THREE.ShaderMaterial({transparent:true,depthWrite:false,blending:THREE.AdditiveBlending,side:THREE.DoubleSide,uniforms:{k:{value:1}},vertexShader:'varying vec2 u;varying vec3 n,v;void main(){u=uv;n=normalMatrix*normal;vec4 p=modelViewMatrix*vec4(position,1.);v=-p.xyz;gl_Position=projectionMatrix*p;}',fragmentShader:'varying vec2 u;varying vec3 n,v;uniform float k;void main(){float f=abs(dot(normalize(n),normalize(v)));gl_FragColor=vec4(vec3(.75,.85,1.)*pow(max(u.y,0.),2.6)*f*f*.075*k*smoothstep(1.,6.,length(v)),1.);}'});
  W.towers=[];const step16=16,nT=LOOP/step16;
  for(let i=0;i<nT;i++){const sd=i%2?1:-1,g=new THREE.Group(),z=i*step16,p=new THREE.Mesh(new THREE.CylinderGeometry(.11,.2,13,8),steel);p.position.y=6.5;g.add(p);
    const head=new THREE.Group();head.position.set(-sd*.35,12.8,0);head.lookAt(new V3(-sd*8,-6,3));g.add(head);const pl=new THREE.Mesh(new THREE.BoxGeometry(2.9,1.7,.18),steel);head.add(pl);
    const lm=new THREE.MeshBasicMaterial({color:'#fff'}),lg=new THREE.InstancedMesh(new THREE.CircleGeometry(.29,18),lm,8);for(let k=0;k<8;k++)lg.setMatrixAt(k,M4.makeTranslation(-1.05+k%4*.7,-.4+(k>>2)*.8,.1));head.add(lg);
    const sp=new THREE.Sprite(new THREE.SpriteMaterial({map:glow,color:'#cfe0ff',blending:THREE.AdditiveBlending,depthWrite:false,transparent:true}));sp.scale.setScalar(6);sp.position.copy(head.position);sp.position.z+=.4;g.add(sp);
    const cn=new THREE.Mesh(new THREE.ConeGeometry(6.5,15,28,1,true),coneM.clone());cn.geometry.translate(0,-7.5,0);cn.position.copy(head.position);cn.rotation.z=-sd*.52;g.add(cn);
    g.position.x=sd*8.3;put(g,z);W.towers.push({g,lm,sp,cn,sd,z,on:1,die:.06+.86*((i*7)%nT)/nT,fl:0})}

  /* the fair on the right: strings of coloured bulbs, and balloons nobody is holding */
  const bulbs=[],bc=['#ff3f6e','#ffc43a','#37d07f','#3aa7ff','#b36bff'].map(c=>new THREE.Color(c));
  for(let i=0;i<16;i++){const z0=i*12,q=9;if(i<8)for(let k=0;k<q;k++){const t=k/q;bulbs.push([5.9,3.9-Math.sin(t*Math.PI)*.75,z0+t*12,(i*q+k)])}
    const p=new THREE.Mesh(new THREE.CylinderGeometry(.035,.05,4,6),steel);p.position.set(5.9,2,0);put(p,z0);
    if(i%2==0){const bl=new THREE.Group();[[0,0,0],[.35,.25,.1],[-.3,.35,-.1]].forEach((o,k)=>{const g=new THREE.SphereGeometry(.24,20,16);g.scale(1,1.2,1);const m=new THREE.Mesh(g,std(bc[(i/2+k)%5],.18));m.position.set(o[0],4.7+o[1],o[2]);m.userData.k=k;bl.add(m);const l=new THREE.Mesh(new THREE.CylinderGeometry(.004,.004,1.1,3),steel);l.position.set(o[0]*.5,4.0+o[1]*.5,o[2]);l.rotation.z=-o[0]*.7;bl.add(l)});bl.position.x=5.9;put(bl,z0+.1)}}
  const bm=new THREE.InstancedMesh(new THREE.SphereGeometry(.075,10,8),new THREE.MeshBasicMaterial({color:'#fff'}),bulbs.length);bm.frustumCulled=false;bulbs.forEach((p,i)=>{bm.setMatrixAt(i,M4.makeTranslation(p[0],p[1],p[2]));bm.setColorAt(i,bc[p[3]%5])});stands.add(bm);
  // halo for bulbs
  const hp=new THREE.BufferGeometry();hp.setAttribute('position',new THREE.BufferAttribute(new Float32Array(bulbs.flatMap(p=>p.slice(0,3))),3));const hc=new Float32Array(bulbs.length*3);hp.setAttribute('color',new THREE.BufferAttribute(hc,3));
  const halo=new THREE.Points(hp,new THREE.PointsMaterial({map:glow,size:1.5,vertexColors:true,blending:THREE.AdditiveBlending,transparent:true,depthWrite:false,opacity:.5}));halo.frustumCulled=false;stands.add(halo);
  const s2=stands.clone();stands.children.forEach((o,i)=>{if(o.isInstancedMesh){s2.children[i].instanceMatrix=o.instanceMatrix;s2.children[i].instanceColor=o.instanceColor}});s2.position.z=-SL;W0.add(s2);W.st2=s2;
  // the string of bulbs dies one at a time; order is fixed
  const order=bulbs.map((_,i)=>hash(i+.5));

  /* moving lamps: the nearest working tower on each side actually lights the track */
  const mk=(sh)=>{const l=new THREE.SpotLight('#dfe8ff',0,46,.62,.75,1.35);l.castShadow=sh;if(sh){l.shadow.mapSize.set(quality>1?2048:1024,quality>1?2048:1024);l.shadow.camera.near=3;l.shadow.camera.far=34;l.shadow.bias=-.0006;l.shadow.normalBias=.03;l.shadow.radius=3}scene.add(l,l.target);return l};
  W.sl=mk(true);W.sr=mk(false);
  W.fair=new THREE.PointLight('#ff9a5a',0,16,1.7);W.fair.position.set(5,3.4,4);scene.add(W.fair);
  W.hemi=new THREE.HemisphereLight('#5f7596','#2a100c',.55);scene.add(W.hemi);
  W.key=new THREE.DirectionalLight('#b9c8e4',.9);W.key.position.set(-2.5,5,12);scene.add(W.key,W.key.target);

  W.face=new THREE.PointLight('#c4d2ea',0,7.5,1.5);W.face.position.set(-.8,2.3,9.4);scene.add(W.face);
  /* rain, drawn as streaks */
  const nR=quality>1?900:500,rp=new Float32Array(nR*6),rs=new Float32Array(nR*2);for(let i=0;i<nR;i++){const x=(Math.random()-.5)*16,y=Math.random()*9,z=Math.random()*22-9;rp.set([x,y,z,x,y,z],i*6);rs[i*2+1]=1}
  const rg=new THREE.BufferGeometry();rg.setAttribute('position',new THREE.BufferAttribute(rp,3));rg.setAttribute('e',new THREE.BufferAttribute(rs,1));
  W.rain=new THREE.LineSegments(rg,new THREE.ShaderMaterial({transparent:true,depthWrite:false,blending:THREE.AdditiveBlending,uniforms:{t:{value:0},a:{value:.2}},vertexShader:'attribute float e;uniform float t;varying float v;void main(){vec3 p=position;float s=12.+fract(p.x*7.3)*5.;p.y=mod(p.y-t*s,9.)+e*.42;p.x+=e*.03;p.z-=e*.12;v=1.-e;gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);}',fragmentShader:'uniform float a;varying float v;void main(){gl_FragColor=vec4(vec3(.62,.72,.9)*a*(.35+.65*v),1.);}'}));W.rain.frustumCulled=false;scene.add(W.rain);

  W.onDie=()=>{};
  W.update=(dt,t,speed,life)=>{
    W.life=life;W.scroll=(W.scroll+speed*dt)%LOOP;W.uS.value=W.scroll;const sc=W.scroll;
    for(const s of slide){let z=((s.z-sc)%LOOP+LOOP)%LOOP;if(z>26)z-=LOOP;s.o.position.z=z;s.o.visible=z>-90}
    const z=-(sc%SL);stands.position.z=z+(z<-SL+18?SL:0);s2.position.z=stands.position.z-SL;
    let L=null,R=null,lw=0,rw=0;
    for(const w of W.towers){const want=life>w.die?1:0;if(!want&&w.on==1){w.on=.999;w.fl=1.1;const zz=w.g.position.z;if(zz>-45&&zz<16)W.onDie(w)}
      if(w.on<1){w.fl-=dt;w.v=w.fl>0?(Math.sin(t*17+w.z)>.1?.55:.12)*w.fl:0}else w.v=1;if(want&&w.on<1){w.on=1}
      const v=w.v,far=w.g.position.z;w.lm.color.setRGB(3.4*v+.015,3.7*v+.015,4.2*v+.018);w.sp.material.opacity=.75*v;w.sp.visible=w.cn.visible=v>.02;w.cn.material.uniforms.k.value=v*(.4+.6*life);
      const k=v*Math.exp(-(((far-3.5)/9)**2));if(w.sd<0){if(k>lw){lw=k;L=w}}else if(k>rw){rw=k;R=w}}
    const aim=(l,w,k)=>{if(!w){l.intensity=0;return}l.position.set(w.sd*7.9,12.6,w.g.position.z);l.target.position.set(-w.sd*.6,0,w.g.position.z*.35+1.6);l.intensity=300*k*(.4+.6*life)};aim(W.sl,L,lw);aim(W.sr,R,rw*.8);
    W.hemi.intensity=.20*life**1.5;W.key.intensity=.40*life**1.2;W.face.intensity=9*life**.85;scene.environmentIntensity=.17*life**1.4;
    let lit=0;for(let i=0;i<bulbs.length;i++){const on=order[i]<life*1.12-.1?1:0,tw=on*(.75+.25*Math.sin(t*2.2+i*1.7)),c=bc[bulbs[i][3]%5];lit+=on;C.copy(c).multiplyScalar(.03+2.6*tw);bm.setColorAt(i,C);hc.set([c.r*tw,c.g*tw,c.b*tw],i*3)}
    bm.instanceColor.needsUpdate=true;hp.attributes.color.needsUpdate=true;W.fair.intensity=11*lit/bulbs.length;
    W.rain.material.uniforms.t.value=t;W.rain.material.uniforms.a.value=(.02+.2*life)*Math.min(1,life*40);W.uL.value=life;
  };
  return W;
}
function mergeG(list){const g=new THREE.BufferGeometry(),P=[],N=[],U=[],I=[];let o=0;for(let x of list){if(!x.index){const n=x.attributes.position.count;x.setIndex([...Array(n).keys()])}P.push(...x.attributes.position.array);N.push(...x.attributes.normal.array);U.push(...(x.attributes.uv?x.attributes.uv.array:new Float32Array(x.attributes.position.count*2)));I.push(...Array.from(x.index.array,i=>i+o));o+=x.attributes.position.count}
  g.setAttribute('position',new THREE.Float32BufferAttribute(P,3));g.setAttribute('normal',new THREE.Float32BufferAttribute(N,3));g.setAttribute('uv',new THREE.Float32BufferAttribute(U,2));g.setIndex(I);return g}

/* ---------- what they are still holding ---------- */
const PROPS=(()=>{
  const B=(w,h,d,m,x=0,y=0,z=0,r)=>{const g=new THREE.BoxGeometry(w,h,d),o=new THREE.Mesh(g,m);o.position.set(x,y,z);if(r)o.rotation.set(...r);return o};
  const Cy=(a,b,h,m,x=0,y=0,z=0,r,n=20)=>{const o=new THREE.Mesh(new THREE.CylinderGeometry(a,b,h,n),m);o.position.set(x,y,z);if(r)o.rotation.set(...r);return o};
  const G=(...o)=>{const g=new THREE.Group();g.add(...o);g.traverse(q=>{if(q.isMesh)q.castShadow=true});return g};
  const screen=(draw,k=1.1)=>{const t=tex(256,170,draw);return new THREE.MeshStandardMaterial({color:'#000',emissive:'#fff',emissiveMap:t,emissiveIntensity:k,roughness:.15})};
  const paper=draw=>std('#c9c3b6',.85,0,{map:tex(256,340,draw),side:2});
  const text=(x,l,c,s=13)=>{x.fillStyle=c;x.font=`600 ${s}px monospace`;l.forEach((q,i)=>x.fillText(q,12,24+i*(s+5)))};
  const M={teacher(){const y=std('#e8a818',.4);return G(Cy(.03,.03,.42,y,0,0,0,0,6),Cy(.03,.004,.09,std('#d9b083',.8),0,-.255,0,0,6),Cy(.0085,.001,.026,std('#111',.5),0,-.287,0,0,6),Cy(.031,.031,.035,std('#b9bcc0',.3,.9),0,.225,0),Cy(.03,.03,.045,std('#e2718a',.8),0,.262,0))},
   programmer(){const al=std('#a9adb3',.32,.85),s=screen((x,w,h)=>{x.fillStyle='#07101a';x.fillRect(0,0,w,h);text(x,['while (alive) {','  ship();','  // TODO: rest','}','> replaced 1 file','> replaced 1 dev'],'#5dffb0',16)},1.5);return G(B(.4,.018,.28,al,0,0,0),B(.35,.004,.13,std('#15171a',.6),0,.011,-.03),B(.4,.27,.012,al,0,.13,-.16,[-.25,0,0]),B(.37,.235,.004,s,0,.132,-.151,[-.25,0,0]))},
   accountant(){const k=std('#d8d5cc',.5),a=[B(.17,.03,.26,std('#2a2c30',.4),0,0,0),B(.14,.006,.055,std('#93a890',.2,0,{emissive:'#6f9c70',emissiveIntensity:.25}),0,.017,-.085)];for(let i=0;i<16;i++)a.push(B(.028,.014,.026,i==15?std('#d8452c',.5):k,-.052+i%4*.035,.018,-.03+(i>>2)*.037));return G(...a)},
   lawyer(){const w=std('#5a2d16',.28),b=std('#c69a3e',.25,.9);return G(Cy(.016,.02,.34,w,0,-.06,0),Cy(.058,.058,.17,w,0,.13,0,[0,0,Math.PI/2]),Cy(.06,.06,.022,b,.05,.13,0,[0,0,Math.PI/2]),Cy(.06,.06,.022,b,-.05,.13,0,[0,0,Math.PI/2]))},
   designer(){const a=[];['#e4483c','#eda32e','#f2dc4c','#3fa66b','#2f79c2','#8a4fb0'].forEach((c,i)=>{const p=new THREE.Group();p.add(B(.085,.26,.003,std('#f4f2ec',.6),0,.13,0),B(.085,.17,.004,std(c,.5),0,.17,.001));p.rotation.z=.75-i*.3;p.position.z=i*.004;a.push(p)});return G(...a)},
   journalist(){const m=std('#1a1b1e',.45,.4),h=new THREE.Mesh(new THREE.SphereGeometry(.05,20,14),std('#5a5e64',.5,.8));h.position.y=.15;return G(Cy(.022,.016,.24,m),h,Cy(.052,.052,.016,std('#a9adb3',.25,.9),0,.14,0),B(.075,.06,.075,std('#b3261e',.5),0,.085,0))},
   manager(){const w=std('#f3f0e8',.2),t=new THREE.Mesh(new THREE.TorusGeometry(.045,.013,10,20),w);t.position.x=.075;return G(Cy(.06,.055,.15,w),t,Cy(.052,.052,.004,std('#24110a',.1),0,.074,0),B(.075,.03,.004,std('#1a1a1a',.6),0,0,.058))},
   student(){const p=std('#efe8d8',.9),c=std('#7a2d3a',.6);return G(B(.2,.012,.27,c,-.098,.0,0,[0,0,.22]),B(.2,.012,.27,c,.098,0,0,[0,0,-.22]),B(.185,.03,.25,p,-.095,.022,0,[0,0,.2]),B(.185,.03,.25,p,.095,.022,0,[0,0,-.2]))},
   professor(){const f=std('#15161a',.9),t=std('#d1a43a',.6);return G(B(.32,.012,.32,f,0,.05,0,[0,.5,0]),Cy(.1,.11,.09,f),Cy(.004,.004,.17,t,.15,-.03,.05),Cy(.012,.018,.06,t,.15,-.14,.05))},
   analyst(){return G(B(.28,.36,.004,paper((x,w,h)=>{x.fillStyle='#f5f2ea';x.fillRect(0,0,w,h);x.fillStyle='#222';x.font='700 20px sans-serif';x.fillText('Jobs outlook',18,36);['#2f79c2','#3fa66b','#eda32e','#e4483c'].forEach((c,i)=>{const b=[190,130,74,12][i];x.fillStyle=c;x.fillRect(24+i*54,290-b,38,b)});x.strokeStyle='#c22';x.lineWidth=5;x.beginPath();x.moveTo(30,80);x.lineTo(110,140);x.lineTo(160,220);x.lineTo(225,285);x.stroke()})),B(.3,.38,.008,std('#6b4a2b',.7),0,0,-.007),B(.09,.03,.02,std('#b9bcc0',.3,.9),0,.185,.006))},
   translator(){return G(B(.2,.27,.075,std('#1f4a3c',.6)),B(.185,.25,.08,std('#e9e1cd',.9),.012,0,0),B(.202,.272,.012,std('#1f4a3c',.6),0,0,.038),B(.15,.05,.003,std('#c69a3e',.35,.8,{map:tex(256,85,(x,w,h)=>{x.fillStyle='#fff';x.fillRect(0,0,w,h);x.fillStyle='#222';x.font='700 54px sans-serif';x.fillText('A 文 я ñ',24,62)})}),0,.05,.046))},
   architect(){const b=std('#2a5c9e',.8,0,{side:2,map:tex(256,256,(x,w,h)=>{x.fillStyle='#7fb0ea';x.fillRect(0,0,w,h);x.strokeStyle='#fff';x.lineWidth=3;x.strokeRect(30,40,120,90);x.strokeRect(80,130,140,80);for(let i=0;i<256;i+=16){x.globalAlpha=.25;x.beginPath();x.moveTo(i,0);x.lineTo(i,256);x.moveTo(0,i);x.lineTo(256,i);x.stroke()}})});return G(Cy(.035,.035,.56,b,0,0,0,[0,0,1.2]),Cy(.032,.032,.5,b,.02,.045,.03,[0,0,1.32]),Cy(.036,.036,.03,std('#b03a2a',.7),0,0,0,[0,0,1.2]))},
   assistant(){const s=screen((x,w,h)=>{x.fillStyle='#0c0d12';x.fillRect(0,0,w,h);x.fillStyle='#ff7a2a';x.beginPath();x.roundRect(14,16,170,42,14);x.fill();x.fillStyle='#fff';x.font='600 17px sans-serif';x.fillText('How can I help?',26,43);x.fillStyle='#2b2f3a';x.beginPath();x.roundRect(110,72,132,42,14);x.fill();x.fillStyle='#fff';x.fillText('RUN',156,99)},2);return G(B(.105,.2,.012,std('#101114',.25,.5)),B(.096,.186,.004,s,0,0,.007))},
   librarian(){const a=[['#7a2d3a',.21,.05,0],['#23506b',.2,.04,.1],['#8a6b2a',.19,.045,-.08],['#3c5a35',.18,.035,.16]];let y=-.06;const o=[];a.forEach(([c,w,h,r])=>{o.push(B(w,h,.27,std(c,.6),0,y+h/2,0,[0,r,0]),B(w-.015,h-.014,.275,std('#e9e1cd',.9),.01,y+h/2,0,[0,r,0]));y+=h});return G(...o)}};
  const pose={teacher:[.6,0,.5],programmer:[1.1,0,0],accountant:[1.2,.2,0],lawyer:[.4,0,-.4],designer:[0,.2,0],journalist:[.3,0,.2],manager:[0,-.6,.15],student:[1,0,0],professor:[.5,0,.2],analyst:[-.1,.2,.1],translator:[-.1,.3,.1],architect:[0,.4,0],assistant:[-.15,0,0],librarian:[.25,.3,0]};
  return{make(id){const g=M[id](),o=new THREE.Group();g.rotation.set(...pose[id]);g.scale.setScalar(1.3);o.add(g);return o}}})();

/* soft particles: smoke, ash, embers, confetti light */
class Puffs{
  constructor(scene,n,add,map){this.n=n;this.i=0;const g=new THREE.BufferGeometry();this.p=new Float32Array(n*3).fill(-99);this.c=new Float32Array(n*4);this.s=new Float32Array(n);this.v=new Float32Array(n*3);this.l=new Float32Array(n);this.L=new Float32Array(n).fill(1);this.a0=new Float32Array(n);this.gr=new Float32Array(n);this.sg=new Float32Array(n);
    g.setAttribute('position',new THREE.BufferAttribute(this.p,3));g.setAttribute('col',new THREE.BufferAttribute(this.c,4));g.setAttribute('sz',new THREE.BufferAttribute(this.s,1));this.g=g;
    this.u={map:{value:map},h:{value:800}};this.m=new THREE.Points(g,new THREE.ShaderMaterial({transparent:true,depthWrite:false,blending:add?THREE.AdditiveBlending:THREE.NormalBlending,uniforms:this.u,vertexShader:'attribute vec4 col;attribute float sz;varying vec4 c;uniform float h;void main(){c=col;vec4 p=modelViewMatrix*vec4(position,1.);gl_PointSize=min(sz*h/max(.3,-p.z),900.);gl_Position=projectionMatrix*p;}',fragmentShader:'uniform sampler2D map;varying vec4 c;void main(){gl_FragColor=vec4(c.rgb,c.a*texture2D(map,gl_PointCoord).a);}'}));this.m.frustumCulled=false;scene.add(this.m)}
  add(x,y,z,vx,vy,vz,life,size,grow,r,g,b,a,grav=0){const i=this.i=(this.i+1)%this.n;this.p.set([x,y,z],i*3);this.v.set([vx,vy,vz],i*3);this.l[i]=this.L[i]=life;this.s[i]=size;this.sg[i]=grow;this.gr[i]=grav;this.c.set([r,g,b,a],i*4);this.a0[i]=a}
  step(dt){for(let i=0;i<this.n;i++){if(this.l[i]<=0)continue;this.l[i]-=dt;const k=Math.max(0,this.l[i]/this.L[i]);this.v[i*3+1]-=this.gr[i]*dt;for(let q=0;q<3;q++)this.p[i*3+q]+=this.v[i*3+q]*dt;this.s[i]+=this.sg[i]*dt;this.c[i*4+3]=this.a0[i]*k*Math.min(1,(1-k)*8);if(this.l[i]<=0)this.p[i*3+1]=-99}
    for(const n of['position','col','sz'])this.g.attributes[n].needsUpdate=true}
}
