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
    vrMessage(t("vrFail",{error:error.name}));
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
  const settings={distance:2.5,width:3.6,height:-.3,opacity:70,response:55,quality:1,vibration:25};
  try{
    const saved=JSON.parse(localStorage.getItem("solar-horizon"));
    for(const key in settings) if(Number.isFinite(saved?.[key])) settings[key]=saved[key];
  }catch{}
  const controls=[
    ["width","width",2,5,.2," m"],["distance","distance",1.6,5,.1," m"],
    ["height","height",-1,1,.1," m"],["opacity","opacity",0,100,5,"%"],
    ["vibration","vibration",0,100,5,"%"],
    ["response","response",0,100,5,"%"],["quality","quality",0,2,1,""]
  ];
  function adjust(key,delta){
    const [,name,min,max,step]=controls[key];
    const ticks=Math.round(settings[name]/step)+delta;
    settings[name]=clamp(Math.round(ticks*step*10)/10,min,max);
    if(delta && name==="vibration")pulse(.8);
    panel.scale.setScalar(settings.width);
    panel.position.set(0,settings.height,-settings.distance);
    if(delta)try{localStorage.setItem("solar-horizon",JSON.stringify(settings))}catch{}
  }
  controls.forEach((_,i)=>adjust(i,0));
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
  let pending=null, page="";
  const categories={general:["language"],video:["fx"],controls:["smoothing"],
    audio:["muted","sfx","music","shuffle","prev","nextTrack","toggle"],powers:[0,2]};
  function settingRows(){
    if(page==="settings"){
      return [...Object.keys(categories).map(id=>[t(id),()=>{page=id;indexVR=0}]),[t("back"),back]];
    }
    return [...categories[page].map(key=>{
      function change(delta){
        if(key==="language"){
          const ids=["auto",...Object.keys(languages)];
          setLanguage(ids[(ids.indexOf(preference)+delta+ids.length)%ids.length]);
          if(state==="pause")dialog("pause");
          return;
        }
        if(key==="prev"||key==="nextTrack"){changeTrack(key==="prev"?-1:1);return}
        if(key==="toggle"){toggleMusic();return}
        if(key==="music"){mediaCommand(delta>0?"up":"down");return}
        if(typeof options[key]==="boolean")options[key]=!options[key];
        else{
          const [min,max]=ranges[key]||[0,100];
          options[key]=clamp(options[key]+delta*(ranges[key]?1:5),min,max);
        }
        sync();save();
      }
      const value=key==="language"?languages[preference]||t("auto"):
        typeof options[key]==="boolean"?t(options[key]?"on":"off"):
        options[key]===undefined?"":options[key]+(key===0?" s":key===2?" "+t("balls"):"%");
      return [(names[key]||t(key))+(value?"   ‹ "+value+" ›":""),()=>change(1),change];
    }),[t("back"),back]];
  }
  function ask(fn){
    if(state!=="pause"){fn();return}
    pending=fn;indexVR=0;
  }
  function back(){
    if(page){page=page==="settings"?"":"settings";indexVR=0;return}
    if(pending){pending=null;indexVR=0;return}
    if(state==="next")return;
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
    if(page)return settingRows();
    if(pending)return [[t("cancel"),back],[t("discard"),()=>{const fn=pending;pending=null;fn()}]];
    if(state==="next")return [[$("resume").textContent,()=>$("resume").click()]];
    if(tuning)return [...controls.map(([title,key,,,step,unit],i)=>{
      const v=settings[key];
      const value=key==="quality"?[t("low"),t("high"),"Ultra"][v]:v.toFixed(step<1?1:0)+unit;
      return [t(title)+"   ‹ "+value+" ›",()=>adjust(i,1)];
    }),[t("back"),back]];
    const list=[];
    if(state==="menu")list.push([t("classic"),()=>start(false)],[t("endless"),()=>start(true)]);
    else {
      if(state==="pause"||state==="next")list.push([state==="pause"?t("resume"):t("next"),()=>$("resume").click()]);
      list.push([t("restart"),()=>ask(()=>start(infinite))],[t("menu"),()=>ask(menu)]);
    }
    list.push([t("settings"),()=>{page="settings";indexVR=0}],[t("watch"),contemplate],[t("adjust"),()=>{tuning=true;indexVR=0}],
      [t("exit"),exitVR]);
    return list;
  }
  function syncState(){
    if(state===lastState)return;
    indexVR=0;tuning=false;page="";lastState=state;
    if(state==="ready"||state==="menu")sparks.length=fragments.count=0;
  }
  function action(command){
    syncState();
    if((pending||page)&&command==="hide")return;
    if(state==="next"&&command!=="ok")return;
    if((hidden||active())&&["left","right","up","down"].includes(command)){
      mediaCommand(command);return;
    }
    if(command==="center"){center=true;return}
    if(command==="pause"){back();return}
    if(command==="hide"){contemplate();return}
    if(hidden){

      if(command==="ok")contemplate();
      return;
    }
    if(active()){
      if(command==="ok")launch();
      return;
    }
    const list=items();
    if(command==="up"||command==="down")indexVR=(indexVR+list.length+(command==="up"?-1:1))%list.length;
    if(page && ["left","right"].includes(command))list[indexVR]?.[2]?.(command==="left"?-1:1);
    if(tuning && indexVR<controls.length && ["left","right"].includes(command))adjust(indexVR,command==="left"?-1:1);
    if(command==="ok")list[indexVR]?.[1]();
  }
  function overlay(){
    if(active()||hidden)return;
    const list=items();
    const title=page?t(page):tuning?"HORIZON":state==="menu"?"SOLAR BREAK":$("title").textContent;
    box(295,25,690,670,"#090722ea",24,"#9471f5");
    label(title.toUpperCase(),640,101,53,"#ff94cc","center",634);
    label(tuning||page?"A  ‹  "+t("tune")+"  ›  D":state==="menu"?"H O R I Z O N":$("result").textContent,640,145,21,"#91f9ff","center",640);
    list.forEach(([name],i)=>{
      const y=tuning||list.length>7?159+i*56:182+i*59;
      if(indexVR===i)box(385,y,510,51,"#38285e",12,"#65ffff");
      const item=tuning && controls[i];
      const slider=item && item[5]==="%";
      label(name,640,y+(slider?26:34),slider?22:25,indexVR===i?"#91ffff":"#e6dfff","center",480);
      if(slider){
        const x=465+350*settings[item[1]]/100;
        line(ctx,465,y+40,815,y+40,"#655886",4);
        line(ctx,465,y+40,x,y+40,"#b586ff",4);
        box(x-6,y+34,12,12,"#a6ffff",6);
      }
    });
    if(state==="next")return;
    label(t("vrNav"),640,632,18);
    label(t("vrKeys"),640,666,16,"#d2bffb");
  }
  let buttons=new Map();
  function poll(now){
    const current=new Map();
    axis=aimAxis=0;
    let direction="";
    function readPad(pad,hand,id){
      if(!pad)return;
      const xr=!!hand;
      const offset=xr && pad.axes.length>=4?2:0;
      const x=pad.axes[offset]||0,y=pad.axes[offset+1]||0;
      const right=xr&&hand==="right";
      const aim=right?x:!xr?pad.axes[2]:0;
      if(active()&&Math.abs(aim)>.16)aimAxis=aim;
      if(!right&&Math.abs(x)>.16 && active()){
        const value=Math.sign(x)*(Math.abs(x)-.16)/.84;
        if(Math.abs(value)>Math.abs(axis))axis=value;
        haptic=pad.hapticActuators?.[0]||pad.vibrationActuator;
      }
      if(!active()||hidden){
        if(Math.abs(y)>.6)direction=y<0?"up":"down";
        else if(Math.abs(x)>.6)direction=x<0?"left":"right";
      }
      const old=buttons.get(id)||[];
      const mapping=xr?(hand==="left"?{3:"center",5:"hide"}:{0:"ok",4:"ok",5:"pause"}):
        {0:"ok",1:"pause",3:"hide",7:"ok",8:"center",9:"pause",12:"up",13:"down",14:"left",15:"right"};
      const pressed=pad.buttons.map(b=>b.pressed);
      current.set(id,pressed);
      if(!xr||hand==="left"){
        if(laserAim?.source===id)haptic=pad.hapticActuators?.[0]||pad.vibrationActuator;
        laserPad(id,pressed,old,xr);
      }
      for(const [k,v] of Object.entries(mapping)){
        const volume=["up","down"].includes(v);
        if(volume&&pressed[k]&&old[k]&&now<old.repeatAt)pressed.repeatAt=old.repeatAt;
        if(pressed[k]&&(!old[k]||(volume&&now>=old.repeatAt))){
          if(volume)pressed.repeatAt=now+(old[k]?140:400);
          haptic=pad.hapticActuators?.[0]||pad.vibrationActuator;
          if(!xr&&Number(k)>=12)mediaCommand(v);
          else action(v);
        }
      }
    }
    // A fresh Gamepad object may still describe the same held button.
    for(const pad of navigator.getGamepads?.()||[])if(pad?.mapping==="standard")readPad(pad,null,pad.index);
    for(const source of session?.inputSources||[])readPad(source.gamepad,source.handedness,source);
    if(laserAim&&buttons.has(laserAim.source)&&!current.has(laserAim.source))laserAim=null;
    buttons=current;
    if(!direction)nav=0;
    else if(now>=nav){action(direction);nav=now+245}
  }
  const events=new AbortController();
  const listen=(type,fn)=>window.addEventListener(type,fn,{capture:true,signal:events.signal});
  listen("keydown",e=>{
    const command={KeyR:"center",KeyP:"pause",Escape:"pause",KeyC:"hide",Enter:"ok",
      Space:"ok"}[e.code]||(!active()&&!hidden&&menuKeys[e.code]);
    if(!command)return;
    e.preventDefault();e.stopImmediatePropagation();
    if(!e.repeat||((active()||hidden)&&["up","down"].includes(command)))action(command);
  });
  listen("mousemove",e=>{
    if(!active()||axis||keyboardDirection())return;
    const rect=canvas.getBoundingClientRect();
    paddle.target=clamp((e.clientX-rect.left)*W/rect.width,0,W);
    if(!options.smoothing)positionPaddle(paddle.target);
  });
  listen("mousedown",e=>{
    e.preventDefault();
    if(e.button===2&&active())return;
    action(e.button===1||e.button===2?"pause":"ok");
  });
  listen("click",e=>{
    if(e.isTrusted){e.preventDefault();e.stopImmediatePropagation()}
  });
  listen("wheel",e=>active()?aimBy(-Math.sign(e.deltaY)*Math.PI/90):action(e.deltaY>0?"down":"up"));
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
    toastTexture.dispose();
    aimAxis=0;
    window.horizon=null;
    $("vr").disabled=false;
    keys.clear();
    if(active())dialog("pause");
    last=performance.now();accumulator=0;
    draw(last);
  }
  const controller={burst,pulse,get axis(){return axis},get opacity(){return settings.opacity/100}};
  // A separate transparent surface also works while the board is hidden.
  const toastTexture=new T.CanvasTexture(toast);
  toastTexture.colorSpace=T.SRGBColorSpace;
  toastTexture.generateMipmaps=false;
  toastTexture.minFilter=T.LinearFilter;
  const popup=new T.Mesh(new T.PlaneGeometry(.84,.3),
    new T.MeshBasicMaterial({map:toastTexture,transparent:true,depthWrite:false}));
  popup.renderOrder=3;
  world.add(popup);
  function updatePanel(now){
    popup.visible=paintToast(performance.now());
    if(popup.visible){
      toastTexture.needsUpdate=true;
      popup.position.set(1.04,-.66,-2.1);
      if(!hidden){
        popup.position.set(settings.width*.32,settings.height-settings.width*.17,-settings.distance+.025);
        popup.scale.setScalar(settings.width*.35);
      }else popup.scale.setScalar(1);
    }
    if(hidden){ last=now; return }
    const key=[state,indexVR,tuning,!!pending,page,language,preference,page&&JSON.stringify(options),settings.width,settings.distance,settings.height,
      settings.opacity,settings.vibration,settings.response,settings.quality].join("/");
    if(!active() && key===panelKey){last=now;return}
    tick(now);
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
      vrMessage(t("renderFail")+" • "+error.message);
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
        vrMessage(t("timeout"));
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
