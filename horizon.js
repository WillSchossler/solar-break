let analyser, spectrum;
function vrStage(stage){
  console.info("Horizon",stage);
  // The launcher's request log remains visible even if the tab stops responding.
  if(location.hostname==="127.0.0.1")
    fetch("/index.html?VR="+encodeURIComponent(stage),{method:"HEAD",cache:"no-store"}).catch(()=>{});
}
function connectMusic(){
  if (!audio || analyser) return;
  const source=audio.createMediaElementSource(music);
  source.connect(audio.destination);
  analyser=audio.createAnalyser();
  analyser.fftSize=2048;
  analyser.smoothingTimeConstant=.84;
  source.connect(analyser);
  spectrum=new Uint8Array(analyser.frequencyBinCount);
}
function vrMessage(message){
  $("vrStatus").hidden=false;
  $("vrStatus").textContent=message;
}
async function enterHorizon(preview=false){
  if(window.horizon || $("vr").disabled) return;
  $("vr").disabled=true;
  try {
    unlock();
    if(!preview && !navigator.xr) throw Error("WebXR indisponível");
    $("vrStatus").hidden=true;
    vrStage("01-WebGL");
    connectMusic();
    await runHorizon(preview);
  }catch(error){
    console.error(error);
    vrStage("erro-"+error.name);
    vrMessage("VR indisponível ("+error.name+"). Conecte o Quest pelo Virtual Desktop, confira o OpenXR e abra Solar Break VR.bat no Brave.");
  }finally{
    $("vr").disabled=false;
  }
}
$("vr").onclick=()=>enterHorizon();
if(location.hash==="#preview") enterHorizon(true);

async function runHorizon(preview){
  let session, referenceSpace, layer, target, requestId;
  const T=THREE;
  const surface=document.createElement("canvas");
  const context=surface.getContext("webgl2",{
    xrCompatible:!preview, powerPreference:"high-performance",
    antialias:false,alpha:false,stencil:false
  });
  if(!context) throw Error("WebGL 2 indisponível");
  const renderer=new T.WebGLRenderer({canvas:surface,context});
  const camera=new T.PerspectiveCamera(78,1,.03,180);
  const scene=new T.Scene(), world=new T.Group();
  scene.add(world);
  const landscape=buildLandscape(world);
  const panel=new T.Group();
  world.add(panel);
  // Bound uploads to 720p, independent of the desktop resolution.
  const board=document.createElement("canvas");
  board.width=W;
  board.height=H;
  const boardContext=board.getContext("2d");
  const texture=new T.CanvasTexture(board);
  texture.colorSpace=T.SRGBColorSpace;
  texture.generateMipmaps=false;
  texture.minFilter=T.LinearFilter;
  const screen=new T.Mesh(new T.PlaneGeometry(1,9/16),
    new T.MeshBasicMaterial({map:texture,transparent:true,side:T.DoubleSide}));
  panel.add(screen);
  // Cover the hard glass edge with a band filtered at each eye's pixel scale.
  const frame=new T.Mesh(new T.PlaneGeometry(1.05,9/16+.05),new T.ShaderMaterial({
    transparent:true, depthWrite:false, side:T.DoubleSide,
    vertexShader:`
      varying vec2 p;
      void main(){
        p=position.xy;
        gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
      }`,
    fragmentShader:`
      varying vec2 p;
      void main(){
        vec2 q=abs(p)-vec2(.5,.28125);
        float d=abs(max(q.x,q.y));
        float pixel=max(fwidth(d),.0001);
        float band=max(.003,1.4*pixel);
        float core=1.-smoothstep(band-.6*pixel,band+.6*pixel,d);
        float glow=exp(-d*182.)*.46;
        gl_FragColor=vec4(mix(vec3(.22,.01,.62),vec3(.42,.13,1.),core),max(core,glow));
        #include <colorspace_fragment>
      }`
  }));
  frame.renderOrder=1;
  frame.position.z=.0001;
  panel.add(frame);
  const settings={distance:2.5,width:3.6,height:-.3,opacity:70,response:55,quality:1,vibration:25,panelFPS:0,refresh:0};
  const caps=[0,30,36,40,45,60,72,80,90,120];
  let rates=[],initialRate,ratePending=false,rateError=false,nextDraw=0;
  async function changeRate(value){
    if(ratePending)return;
    ratePending=true;
    rateError=false;
    try{
      await session.updateTargetFrameRate(value||initialRate);
      settings.refresh=value;
      if(!ended)saveSettings();
    }catch{rateError=true}
    finally{ratePending=false}
  }
  function saveSettings(){
    try{localStorage.setItem("solar-horizon",JSON.stringify(settings))}catch{}
  }
  try{
    const saved=JSON.parse(localStorage.getItem("solar-horizon"));
    for(const key in settings) if(Number.isFinite(saved?.[key])) settings[key]=saved[key];
  }catch{}
  const controls=[
    ["Largura","width",2,5,.2," m"],["Distância","distance",1.6,5,.1," m"],
    ["Altura","height",-1,1,.1," m"],["Opacidade","opacity",0,100,5,"%"],
    ["Vibração","vibration",0,100,5,"%"],
    ["Música • reação","response",0,100,5,"%"],["Qualidade","quality",0,2,1,""]
  ];
  function adjust(key,delta){
    const [,name,min,max,step,,choices]=controls[key];
    if(choices){
      const next=choices[clamp(choices.indexOf(settings[name])+delta,0,choices.length-1)];
      if(name==="refresh"){changeRate(next);return}
      settings[name]=next;
      nextDraw=0;
      saveSettings();
      return;
    }
    const ticks=Math.round(settings[name]/step)+delta;
    settings[name]=clamp(Math.round(ticks*step*10)/10,min,max);
    if(delta && name==="vibration")pulse(.8);
    panel.scale.setScalar(settings.width);
    panel.position.set(0,settings.height,-settings.distance);
    if(delta)saveSettings();
  }
  controls.forEach((_,i)=>adjust(i,0));
  if(!caps.includes(settings.panelFPS))settings.panelFPS=0;
  controls.push(["FPS do painel","panelFPS",0,120,1,"",caps]);
  let center=true, hidden=false, tuning=false, indexVR=0, lastState="", ended=false;
  let panelKey="", frameCount=0, startupTimer;
  let axis=0, previous=0, nav=0, haptic, volumeTime=0;
  const levels=[0,0,0];
  const sparks=[];
  const shardShape=new T.OctahedronGeometry(.004);
  const fragments=new T.InstancedMesh(shardShape,new T.MeshBasicMaterial(),360);
  fragments.count=0;
  fragments.frustumCulled=false;
  panel.add(fragments);
  const transform=new T.Object3D();
  function burst(x,y,color,count){
    if(!options.fx)return;
    for(let i=0;i<count && sparks.length<[75,190,360][settings.quality];i++){
      sparks.push({x:x/W-.5,y:(H/2-y)/W,z:.002,
        vx:(Math.random()-.5)*.29,vy:Math.random()*.27-.08,
        vz:.04+Math.random()*.2,t:.35+Math.random()*.46,color});
    }
  }
  function animateSparks(dt){
    if(!active())return;
    let n=0;
    for(const s of sparks){
      s.t-=dt;
      if(s.t<=0)continue;
      s.x+=s.vx*dt;s.y+=s.vy*dt;s.z+=s.vz*dt;s.vy-=dt*.34;
      transform.position.set(s.x,s.y,s.z);
      transform.rotation.set(s.t*5,s.t*7,s.x*12);
      transform.scale.set(s.t,s.t*1.9,s.t);
      transform.updateMatrix();
      fragments.setMatrixAt(n,transform.matrix);
      fragments.setColorAt(n,new T.Color(s.color));
      sparks[n++]=s;
    }
    sparks.length=fragments.count=n;
    fragments.instanceMatrix.needsUpdate=true;
    if(fragments.instanceColor)fragments.instanceColor.needsUpdate=true;
  }
  let lastPulse=-Infinity;
  function pulse(weight){
    const strength=weight*settings.vibration/100;
    const now=performance.now();
    if(!haptic || !strength || now-lastPulse<65)return;
    lastPulse=now;
    try{
      const effect=haptic.pulse ? haptic.pulse(strength,28) :
        haptic.playEffect?.("dual-rumble",{duration:28,strongMagnitude:strength,weakMagnitude:strength});
      effect?.catch(()=>{});
    }catch{}
  }
  function contemplate(){
    if(active()) dialog("pause");
    hidden=!hidden;
    panel.visible=!hidden;
    if(hidden && url && music.paused)playMusic();
  }
  function back(){
    if(hidden)contemplate();
    else if(tuning){tuning=false;indexVR=0}
    else if(active())dialog("pause");
    else if(state==="pause")resume();
    else if(state==="menu")exitVR();
    else menu();
  }
  function exitVR(){
    if(session)session.end().catch(cleanup);
    else cleanup();
  }
  function items(){
    if(tuning)return [...controls.map(([title,key,,,step,unit],i)=>{
      const v=settings[key];
      const value=key==="quality"?["Econômico","Alto","Ultra"][v]:
        key==="panelFPS"?(v||"Auto"):
        key==="refresh"?(ratePending?"Aplicando…":(v?v+" Hz":"Auto")+(rateError?" · recusado":"")):
        v.toFixed(step<1?1:0)+unit;
      return [title+"   ‹ "+value+" ›",()=>adjust(i,1)];
    }),["Voltar",back]];
    const list=[];
    if(state==="menu")list.push(["Clássico",()=>start(false)],["Infinito",()=>start(true)]);
    else {
      if(state==="pause"||state==="next")list.push([state==="pause"?"Continuar":"Próxima fase",()=>$("resume").click()]);
      list.push(["Reiniciar",()=>start(infinite)],["Menu principal",menu]);
    }
    list.push(["Contemplar ambiente",contemplate],["Ajustar painel e efeitos",()=>{tuning=true;indexVR=0}],
      ["Sair do VR",exitVR]);
    return list;
  }
  function syncState(){
    if(state===lastState)return;
    indexVR=0;tuning=false;lastState=state;
    if(state==="ready"||state==="menu")sparks.length=fragments.count=0;
  }
  function action(command){
    syncState();
    if(command==="center"){center=true;return}
    if(command==="pause"){back();return}
    if(command==="hide"){contemplate();return}
    if(hidden){
      if(command==="left"||command==="right")changeTrack(command==="left"?-1:1);
      if(command==="ok")contemplate();
      return;
    }
    if(active()){
      if(command==="ok")launch();
      if(command==="shot")fire();
      return;
    }
    const list=items();
    if(command==="up"||command==="down")indexVR=(indexVR+list.length+(command==="up"?-1:1))%list.length;
    if(tuning && indexVR<controls.length && ["left","right"].includes(command))adjust(indexVR,command==="left"?-1:1);
    if(command==="ok")list[indexVR]?.[1]();
  }
  function overlay(){
    if(active()||hidden)return;
    const list=items();
    const title=tuning?"HORIZON":state==="menu"?"SOLAR BREAK":$("title").textContent;
    box(295,25,690,670,"#090722ea",24,"#9471f5");
    label(title.toUpperCase(),640,101,53,"#ff94cc");
    label(tuning?"←  AJUSTAR  →":state==="menu"?"H O R I Z O N":$("result").textContent,640,145,21,"#91f9ff");
    list.forEach(([name],i)=>{
      const y=tuning?154+i*46:182+i*59;
      if(indexVR===i)box(385,y,510,tuning?44:51,"#38285e",12,"#65ffff");
      const item=tuning && controls[i];
      const slider=item && item[5]==="%";
      label(name,640,y+(slider?26:34),slider?22:25,indexVR===i?"#91ffff":"#e6dfff");
      if(slider){
        const x=465+350*settings[item[1]]/100;
        line(ctx,465,y+40,815,y+40,"#655886",4);
        line(ctx,465,y+40,x,y+40,"#b586ff",4);
        box(x-6,y+34,12,12,"#a6ffff",6);
      }
    });
    label("↑ ↓  Escolher    •    A / Enter  Confirmar    •    B / P  Pausa",640,632,18);
    label("X / LT / F  Laser    •    Select / L3 (Quest) / R  Centralizar    •    Y / C  Contemplar",640,666,16,"#d2bffb");
  }
  const buttons=new WeakMap();
  function poll(now){
    axis=0;
    let direction="";
    function readPad(pad,hand){
      if(!pad)return;
      const xr=!!hand;
      const offset=xr && pad.axes.length>=4?2:0;
      const x=pad.axes[offset]||0,y=pad.axes[offset+1]||0;
      if(Math.abs(x)>.16 && active()){
        const value=Math.sign(x)*(Math.abs(x)-.16)/.84;
        if(Math.abs(value)>Math.abs(axis))axis=value;
        haptic=pad.hapticActuators?.[0]||pad.vibrationActuator;
      }
      if(!active()||hidden){
        if(Math.abs(y)>.6)direction=y<0?"up":"down";
        else if(Math.abs(x)>.6)direction=x<0?"left":"right";
      }
      const old=buttons.get(pad)||[];
      const mapping=xr?(hand==="left"?{0:"shot",3:"center",4:"shot",5:"hide"}:{0:"ok",4:"ok",5:"pause"}):
        {0:"ok",1:"pause",2:"shot",3:"hide",6:"shot",7:"ok",8:"center",9:"pause",12:"up",13:"down",14:"left",15:"right"};
      const pressed=pad.buttons.map(b=>b.pressed);
      buttons.set(pad,pressed);
      for(const [k,v] of Object.entries(mapping)){
        if(pressed[k]&&!old[k]){
          haptic=pad.hapticActuators?.[0]||pad.vibrationActuator;
          action(v);
        }
      }
    }
    for(const pad of navigator.getGamepads?.()||[])if(pad?.mapping==="standard")readPad(pad);
    for(const source of session?.inputSources||[])readPad(source.gamepad,source.handedness);
    if(!direction)nav=0;
    else if(now>=nav){action(direction);nav=now+245}
  }
  const events=new AbortController();
  const listen=(type,fn)=>window.addEventListener(type,fn,{capture:true,signal:events.signal});
  listen("keydown",e=>{
    const command={KeyR:"center",KeyP:"pause",Escape:"pause",KeyC:"hide",Enter:"ok",
      Space:"ok",KeyF:"shot",ArrowUp:"up",ArrowDown:"down",
      ArrowLeft:"left",ArrowRight:"right"}[e.code];
    if(!command || (active() && ["left","right"].includes(command)))return;
    e.preventDefault();e.stopImmediatePropagation();
    if(!e.repeat)action(command);
  });
  listen("mousemove",e=>{
    if(!active()||axis||keyboardDirection())return;
    const rect=canvas.getBoundingClientRect();
    paddle.target=clamp((e.clientX-rect.left)*W/rect.width,0,W);
    if(!options.smoothing)positionPaddle(paddle.target);
  });
  listen("mousedown",e=>{
    e.preventDefault();
    action(e.button===2?"shot":"ok");
  });
  listen("click",e=>{
    if(e.isTrusted){e.preventDefault();e.stopImmediatePropagation()}
  });
  listen("wheel",e=>action(e.deltaY>0?"down":"up"));
  listen("contextmenu",e=>e.preventDefault());
  function cleanup(){
    if(ended)return;
    ended=true;
    clearTimeout(startupTimer);
    events.abort();
    if(session && requestId !== undefined)session.cancelAnimationFrame(requestId);
    if(target)renderer.setRenderTarget(null);
    renderer.setAnimationLoop(null);
    renderer.domElement.remove();
    scene.traverse(o=>{o.geometry?.dispose();o.material?.dispose()});
    fragments.dispose();
    texture.dispose();
    renderer.dispose();
    window.horizon=null;
    $("vr").disabled=false;
    keys.clear();
    if(active())dialog("pause");
    last=performance.now();accumulator=0;
    draw(last);
  }
  const controller={burst,pulse,get axis(){return axis},get opacity(){return settings.opacity/100}};
  function updatePanel(now){
    if(hidden){ last=now; return }
    const key=[state,indexVR,tuning,settings.width,settings.distance,settings.height,
      settings.opacity,settings.vibration,settings.response,settings.quality,settings.panelFPS,
      settings.refresh,ratePending,rateError].join("/");
    if(!active() && key===panelKey){last=now;return}
    // Only throttle the 2D texture. Continue physics and stereo tracking every frame.
    if(active() && settings.panelFPS){
      const period=1000/settings.panelFPS;
      if(key===panelKey && now+.5<nextDraw){
        tick(now,false);
        if(active())return;
        draw(now);
      }else{
        nextDraw=(key!==panelKey || now-nextDraw>=period?now:nextDraw)+period;
        tick(now);
      }
    }else tick(now);
    overlay();
    boardContext.clearRect(0,0,W,H);
    boardContext.drawImage(canvas,0,0,W,H);
    texture.needsUpdate=true;
    panelKey=key;
  }
  // XRWebGLLayer supplies one shared framebuffer. Clear it once, then
  // draw each eye into its own viewport using the headset's projection.
  function renderEyes(pose){
    renderer.setRenderTargetFramebuffer(target,layer.framebuffer);
    renderer.setRenderTarget(target);
    renderer.clear();
    for(const view of pose.views){
      const viewport=layer.getViewport(view);
      camera.matrix.fromArray(view.transform.matrix);
      camera.matrix.decompose(camera.position,camera.quaternion,camera.scale);
      camera.projectionMatrix.fromArray(view.projectionMatrix);
      camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert();
      renderer.setViewport(viewport.x,viewport.y,viewport.width,viewport.height);
      renderer.render(scene,camera);
    }
  }
  let receivedFrame=false;
  function loop(now,xrFrame){
    if(!receivedFrame){
      vrStage("06-frame");
      receivedFrame=true;
    }
    const pose=xrFrame?.getViewerPose(referenceSpace);
    if(session && !pose?.views.length)return;
    if(!frameCount)vrStage("06a-pose");
    const dt=clamp((now-previous)/1000,0,.05);
    previous=now;
    poll(now);
    if(ended)return;
    if(center){
      if(pose){
        world.position.copy(pose.transform.position);
        world.quaternion.copy(pose.transform.orientation);
      }
      center=false;
    }
    syncState();
    updatePanel(now);
    animateSparks(dt);
    if(now-volumeTime>=33){
      volumeTime=now;
      const gain=options.fx && analyser && !music.paused && !options.muted?settings.response/100:0;
      if(gain)analyser.getByteFrequencyData(spectrum);
      const bands=[1,10,90,420];
      for(let i=0;i<3;i++){
        let sum=0;
        if(gain)for(let j=bands[i];j<bands[i+1];j++)sum+=spectrum[j];
        levels[i]+=(gain*sum/(255*(bands[i+1]-bands[i]))-levels[i])*.34;
      }
    }
    const combo=options.fx && active()?Math.max(0,...balls.map(b=>multiplier(b.chain)-1))/4:0;
    landscape(now/1000,...levels,settings.quality,combo);
    if(!frameCount)vrStage("06b-desenhar");
    if(session)renderEyes(pose);
    else renderer.render(scene,camera);
    frameCount++;
    if(frameCount===1)vrStage("07-render");
    if(frameCount===10){
      clearTimeout(startupTimer);
      vrStage("08-running");
    }
  }
  function onFrame(now,frame){
    if(ended)return;
    try{
      loop(now,frame);
      if(session && !ended)requestId=session.requestAnimationFrame(onFrame);
    }catch(error){
      console.error(error);
      vrStage("frame-error-"+error.name);
      vrMessage("Erro de renderização VR • "+error.message);
      exitVR();
    }
  }
  try{
    if(!preview){
      vrStage("02-preparar");
      // Compile shaders before handing the display to the headset.
      camera.aspect=16/9;
      camera.updateProjectionMatrix();
      renderer.setSize(320,180,false);
      renderer.render(scene,camera);
      vrStage("03-sessao");
      session=await navigator.xr.requestSession("immersive-vr");
      vrStage("04-conectar");
      session.addEventListener("end",cleanup,{once:true});
      session.addEventListener("visibilitychange",()=>{
        if(session.visibilityState!=="visible" && active())dialog("pause");
      });
      startupTimer=setTimeout(()=>{
        if(ended || frameCount>=10)return;
        vrStage("timeout-"+frameCount);
        vrMessage("O visor não iniciou. Confira a última etapa VR na janela do servidor.");
        exitVR();
      },15000);
      if(!context.getContextAttributes()?.xrCompatible)await context.makeXRCompatible();
      referenceSpace=await session.requestReferenceSpace("local");
      if(ended)return;
      layer=new XRWebGLLayer(session,context,{
        antialias:false,alpha:false,depth:true,stencil:false,framebufferScaleFactor:.72
      });
      session.updateRenderState({baseLayer:layer,depthNear:.03,depthFar:180});
      target=new T.WebGLRenderTarget(layer.framebufferWidth,layer.framebufferHeight,{
        colorSpace:T.SRGBColorSpace
      });
      target.isXRRenderTarget=true;
      renderer.autoClear=false;
      vrStage("05-camada-"+session.visibilityState);
      initialRate=session.frameRate;
      rates=Array.from(session.supportedFrameRates||[]).sort((a,b)=>a-b);
      if(session.updateTargetFrameRate && rates.length>1 && rates.includes(initialRate)){
        controls.push(["Visor","refresh",0,0,1,"",[0,...rates]]);
        if(!rates.includes(settings.refresh))settings.refresh=0;
        if(settings.refresh && settings.refresh!==initialRate)changeRate(settings.refresh);
      }
    }else{
      renderer.domElement.id="preview";
      document.body.append(renderer.domElement);
      function size(){
        camera.aspect=innerWidth/innerHeight;
        camera.updateProjectionMatrix();
        renderer.setSize(innerWidth,innerHeight);
      }
      size();listen("resize",size);
    }
    window.horizon=controller;
    if(session){
      requestId=session.requestAnimationFrame(onFrame);
      vrStage("05b-solicitado");
    }else renderer.setAnimationLoop(onFrame);
  }catch(error){
    if(session)session.end().catch(()=>{});
    cleanup();
    throw error;
  }
}
