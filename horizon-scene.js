// Units in metres. The entire landscape can rotate with a reclined viewer.
function buildLandscape(world) {
  const T = THREE;
  const rng = randomFor("horizon-sunset");
  const uniforms = {
    clock: {value: 0}, sunPower:{value:0}, high:{value:0}, horizonPower:{value:0},
    peakPower:{value:0},count:{value:0},
    packets:{value:Array.from({length:7},()=>new T.Vector3())}
  };
  function surface(geometry, fragmentShader, deform="") {
    const mesh = new T.Mesh(geometry, new T.ShaderMaterial({
      uniforms, side:T.DoubleSide,
      vertexShader: `
        varying vec3 pos;
        uniform int count;
        uniform vec3 packets[7];
        void main(){
          pos = position;
          ${deform}
          gl_Position = projectionMatrix * modelViewMatrix * vec4(pos,1.);
        }`,
      fragmentShader: `
        varying vec3 pos;
        uniform float clock, sunPower, horizonPower;
        void main(){
          ${fragmentShader}
          #include <colorspace_fragment>
        }`
    }));
    world.add(mesh);
    return mesh;
  }
  surface(new T.SphereGeometry(130,64,40), `
    vec3 d=normalize(pos);
    vec2 uv=d.xy/max(.1,-d.z)-vec2(0.,.29);
    float r=length(uv);
    float glow=exp(-max(0.,r-.35)*7.)*smoothstep(0.,.7,-d.z);
    vec3 sky=mix(vec3(.001,.001,.012),vec3(.21,.012,.33),exp(-abs(d.y)*6.));
    float breath=sin(clock*.46);
    sky+=glow*vec3(.38,.024,.07)*(.9+breath*.09+sunPower*.58);
    sky+=vec3(.28,.024,.16)*horizonPower*exp(-abs(d.y)*12.);
    float h=clamp(uv.y/.76+.5,0.,1.);
    float stripe=uv.y*19.-clock*.075+.035*sin(uv.x*14.+clock*.72);
    float aa=max(fwidth(stripe)*.6,.002);
    float gap=max(0.,.66-h*.96);
    float edge=abs(fract(stripe)-.5);
    float mask=mix(1.,smoothstep(gap*.5-aa,gap*.5+aa,edge),smoothstep(0.,aa,gap));
    float rim=max(fwidth(r),.0001);
    if(d.z<0. && r<.38+rim) {
      vec3 sun=mix(vec3(1.,.006,.21), vec3(1.,.22,.055), smoothstep(.2,.76,h));
      sun=mix(sun,vec3(1.,.83,.34),smoothstep(.7,1.,h));
      sun.g+=.022*(1.+sin(h*16.-clock*.64+uv.x*4.));
      sky=mix(sky,sun,mask*(1.-smoothstep(.38-rim,.38+rim,r)));
    }
    gl_FragColor=vec4(sky,1.);
  `);
  // A logarithmic mesh gives the viewer dense sampling nearby without
  // spending vertices at the distant edge. Displace only the vertical axis.
  const ground=new T.PlaneGeometry(2,2,160,160);
  const attr=ground.attributes.position;
  const spread=v=>Math.sinh(v*3.6)*90/Math.sinh(3.6);
  for(let i=0;i<attr.count;i++)attr.setXY(i,spread(attr.getX(i)),spread(attr.getY(i)));
  const floor = surface(ground, `
    vec2 p=pos.xy/1.25;
    vec2 width=max(fwidth(p),vec2(.0001));
    vec2 g=abs(fract(p-.5)-.5)/width;
    float line=1.-smoothstep(.2,1.3,min(g.x,g.y));
    float dist=length(p);
    float crest=smoothstep(.0,.35,pos.z);
    vec3 ink=mix(vec3(.18,.025,.7),vec3(1.,.025,.48),crest);
    gl_FragColor=vec4(mix(vec3(.004,.002,.025)+ink*line*(.55+crest*.7),
      vec3(.12,.012,.18),smoothstep(6.,47.,dist)),1.);
  `, `
    float r=length(position.xy);
    float sum=0.;
    // Each pulse begins at the horizon and decelerates towards the viewer.
    for(int i=0;i<7;i++){
      if(i>=count)break;
      float d=(r-packets[i].x)*packets[i].y;
      if(abs(d)<3.5)sum+=packets[i].z*(1.-1.5*d*d)*exp(-d*d);
    }
    float envelope=smoothstep(3.,8.,r)*(1.-smoothstep(32.,50.,r));
    pos.z=.68*envelope*sum/(.85+abs(sum));
  `);
  floor.rotation.x=-Math.PI/2;
  floor.position.y=-2.2;
  for(let layer=0;layer<3;layer++){
    const verts=[], indices=[];
    const segments=112, radius=44-layer*10;
    for(let i=0;i<segments;i++){
      const a=i*Math.PI*2/segments;
      const valley= Math.min(1,Math.abs(Math.sin(a))*1.6);
      const height=(.025+valley*(.055+rng()*.18)-layer*.04)*radius;
      for(let k=0;k<3;k++){
        const angle=a+(k===1?.018:0);
        const r=radius-k*(2+rng()*2);
        verts.push(Math.sin(angle)*r,[height,height*.32-1,-2.4][k],-Math.cos(angle)*r);
        if(k<2){
          const j=i*3+k, next=(i+1)%segments*3+k;
          indices.push(j,next,j+1,j+1,next,next+1);
        }
      }
    }
    const geo=new T.BufferGeometry();
    geo.setAttribute('position',new T.Float32BufferAttribute(verts,3));
    // Only local maxima of the top ring move. Share the weight across
    // adjacent faces before expanding indices for the wireframe.
    const weights=new Float32Array(segments*3);
    for(let i=0;i<segments;i++){
      const y=verts[i*9+1];
      if(y>verts[((i+segments-1)%segments)*9+1]&&y>verts[((i+1)%segments)*9+1])
        weights[i*3]=Math.max(0,y)*.23*(1-layer*.12);
    }
    geo.setAttribute("lift",new T.BufferAttribute(weights,1));
    geo.setIndex(indices);
    // Shade the edges inside each opaque triangle, in pixel units per eye.
    const faces=geo.toNonIndexed();
    const bary=new Float32Array(indices.length*3);
    for(let i=0;i<indices.length;i++)bary[i*3+i%3]=1;
    faces.setAttribute("bary",new T.BufferAttribute(bary,3));
    const intensity={value:.34};
    geo.dispose();
    world.add(new T.Mesh(faces,new T.ShaderMaterial({
      side:T.DoubleSide,
      uniforms:{intensity,peakPower:uniforms.peakPower,baseColor:{value:new T.Color([0x56265e,0x301747,0x150f32][layer])},
        neon:{value:new T.Color(layer===2?0x8c62ff:0xff74db)}},
      vertexShader:`
        attribute vec3 bary;
        attribute float lift;
        uniform float peakPower;
        varying vec3 coords;
        void main(){
          coords=bary;
          vec3 point=position;
          point.y+=lift*peakPower;
          gl_Position=projectionMatrix*modelViewMatrix*vec4(point,1.);
        }`,
      fragmentShader:`
        varying vec3 coords;
        uniform vec3 baseColor,neon;
        uniform float intensity;
        void main(){
          vec3 d=coords/max(fwidth(coords),vec3(.000001));
          float edge=1.-smoothstep(.15,1.05,min(d.x,min(d.y,d.z)));
          gl_FragColor=vec4(mix(baseColor,neon,intensity*edge),1.);
          #include <colorspace_fragment>
        }`
    })));
  }
  const coords=[];
  for(let i=0;i<3600;i++){
    const a=rng()*2*Math.PI, y=rng(), radius=Math.sqrt(1-y*y);
    const x=Math.cos(a)*radius,z=Math.sin(a)*radius;
    if(z<0 && Math.hypot(x/-z,y/-z-.29)<.39)continue;
    coords.push(80*x,80*y,80*z);
  }
  const starsGeo=new T.BufferGeometry();
  starsGeo.setAttribute("position",new T.Float32BufferAttribute(coords,3));
  const stars=new T.Points(starsGeo,new T.ShaderMaterial({
    uniforms,transparent:true,depthWrite:false,
    vertexShader:`uniform float clock,high; varying float light;
      void main(){
        light=.66+.29*sin(clock*1.7+position.y*13.)+high*.35;
        gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
        gl_PointSize=(1.3+1.8*fract(position.x*3.))*light;
      }`,
    fragmentShader:`varying float light;
      void main(){gl_FragColor=vec4(.86,.8,1.,light*(1.-smoothstep(.1,.5,length(gl_PointCoord-.5))));}`
  }));
  world.add(stars);
  const meteor=new T.Line(new T.BufferGeometry().setFromPoints([
    new T.Vector3(),new T.Vector3(5,2,0)
  ]),new T.LineBasicMaterial({color:0xffcbef,transparent:true}));
  world.add(meteor);
  const dustGeo=new T.BufferGeometry(), dustCoords=[];
  for(let i=0;i<470;i++) dustCoords.push((rng()-.5)*24,rng()*10-2,(rng()-.5)*24);
  dustGeo.setAttribute('position',new T.Float32BufferAttribute(dustCoords,3));
  const dust=new T.Points(dustGeo,new T.PointsMaterial({
    color:0xffacf2,size:.019,transparent:true,depthWrite:false,opacity:.55
  }));
  world.add(dust);
  return (time,signal,waves,gain,quality)=>{
    uniforms.clock.value=options.fx?time:0;
    uniforms.sunPower.value=Math.max(0,signal.glow);
    uniforms.horizonPower.value=Math.max(0,signal.skyline);
    uniforms.high.value=Math.max(0,signal.sparkle);
    uniforms.peakPower.value=signal.peaks;
    uniforms.count.value=waves.length;
    for(let i=0;i<waves.length;i++){
      const age=Math.max(0,time-waves[i].start);
      const radius=48*Math.exp(-2.75*age);
      const fade=Math.min(1,age*12)*Math.min(1,Math.max(0,(1.12-age)*7));
      uniforms.packets.value[i].set(radius,1/(1.1+radius*.135),waves[i].strength*gain*fade);
    }
    dust.visible=options.fx;
    dust.rotation.y=time*.009;
    dust.position.y=.25*Math.sin(time*.33);
    dustGeo.setDrawRange(0,[90,270,470][quality]);
    starsGeo.setDrawRange(0,Math.floor(coords.length/3*[.4,.75,1][quality]));
    const phase=(time+9)%14;
    meteor.visible=options.fx && phase<1.6;
    meteor.position.set(27-phase*26,24-phase*10,-45);
    meteor.material.opacity=.82*Math.sin(phase*Math.PI/1.6);
  };
}
