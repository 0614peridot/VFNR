import { createWalker, setupDoors } from './room-navigation.js';
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { PointerLockControls } from 'three/addons/controls/PointerLockControls.js';
import { VRButton } from 'three/addons/webxr/VRButton.js';
import data from './iron-wire-data.json';
import { HALF_LIVES, simulationHours, activityLevels, nextStage } from './iron-wire-simulation.js';
import { createXRHandControls } from './xr-hand-controls.js';
import { TutorialExperience } from './tutorial/tutorial-experience.ts';
import '../design-system/build/tokens.css';

const $ = id => document.getElementById(id);
const scene = new THREE.Scene();
scene.background = new THREE.Color('#a7bcc8');
const camera = new THREE.PerspectiveCamera(70, innerWidth / innerHeight, 0.05, 400);
const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setPixelRatio(Math.min(devicePixelRatio, 1.5));
renderer.setSize(innerWidth, innerHeight);
renderer.xr.enabled = true;
renderer.xr.setReferenceSpaceType('local-floor');
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = .9;
document.body.prepend(renderer.domElement);
const rig = new THREE.Group();
rig.add(camera);scene.add(rig);
const controls = new PointerLockControls(camera, renderer.domElement);
scene.add(new THREE.HemisphereLight(0xe4f5ff, 0x8b8c8b, 1.1));
const sun = new THREE.DirectionalLight(0xffffff, 1.5);sun.position.set(10, 30, 10);scene.add(sun);
const fill = new THREE.PointLight(0xffffff, 45, 22);fill.position.set(17, 13, 26);scene.add(fill);
const meshes = [];
const keys = new Set();
const samplePoint = new THREE.Vector3(17.4897, 10.4291, 26.1583);
const bridgePoint = new THREE.Vector3(6.1228, 9.4514, 24.2369);
const start = new THREE.Vector3(16.2, 11.1, 25);
const ray = new THREE.Raycaster();

const direction = new THREE.Vector3(), right = new THREE.Vector3(), movement = new THREE.Vector3();

let stage='intro', accepted=false, carried=false, paddle=null, roomRoot=null;
let opened=false, loaded=false, xrStart=null, graph=null, lastChart=0, notice='';
const coolingPoint=new THREE.Vector3(4.33915,8.05669,26.87695);
const corePoint=new THREE.Vector3(5.49371,2.10146,24.36051);
const pathNodes=[], coolingNodes=[];
let handController=null, walker=null, doors=null;
const graphRows=[];
const tutorial=new TutorialExperience({
  scene,
  desktopParent:document.body,
  onFinish:()=>{if(!renderer.xr.isPresenting)$('enter').hidden=false;},
});
$('enter').hidden=true;
const xrHands=createXRHandControls({
  renderer,scene,camera,meshes,
  // Same places and look targets as the desktop keys 1–4 (see teleport()). Core = bridge position, facing the core.
  getSpots:()=>({
    lobby:{x:start.x,y:start.y-1.65,z:start.z,lookAt:samplePoint.clone().add(new THREE.Vector3(0,.6,0))},
    bridge:{x:bridgePoint.x-.65,y:bridgePoint.y,z:bridgePoint.z-.7,lookAt:bridgePoint},
    core:{x:bridgePoint.x-.65,y:bridgePoint.y,z:bridgePoint.z-.7,lookAt:corePoint},
    cooling:{x:coolingPoint.x,y:bridgePoint.y,z:coolingPoint.z-.8,lookAt:coolingPoint},
  }),
  isSuppressed:()=>opened||tutorial.isActive(),
  onStatus:text=>{notice=text;},
  tutorial,
});
function currentPosition(){return renderer.xr.isPresenting ? renderer.xr.getCamera().getWorldPosition(new THREE.Vector3()) : camera.position.clone();}
function place(position, lookAt) {
  if(renderer.xr.isPresenting){
    rig.position.copy(position);rig.position.y-=1.65;camera.position.set(0,0,0);
  } else {rig.position.set(0,0,0);camera.position.copy(position);camera.lookAt(lookAt);}
  camera.updateMatrixWorld(true);keys.clear();if(walker&&!renderer.xr.isPresenting)walker.settle();
}
function teleport(key) {
  if(key==='1'||key==='0')place(start,samplePoint.clone().add(new THREE.Vector3(0,.6,0)));
  if(key==='2')place(bridgePoint.clone().add(new THREE.Vector3(-.65,1.65,-.7)),bridgePoint);
  if(key==='3')place(bridgePoint.clone().add(new THREE.Vector3(-.65,1.65,-.7)),corePoint);
  if(key==='4')place(new THREE.Vector3(coolingPoint.x,bridgePoint.y+1.65,coolingPoint.z-.8),coolingPoint);
}
function setVisible(nodes, visible){for(const n of nodes)n.visible=visible;}
function updateVisibility(){
  setVisible(pathNodes,stage==='bridge');
  setVisible(coolingNodes,['coolingIntro','coolingPlace'].includes(stage));
  if(paddle){paddle.visible=!['intro','q1','q2','q3','q4','q5','q6'].includes(stage);}
}
function message(){
  return ({bridge:carried?'Carry the sample to the bridge. Press 2 to go there, then E to place it.':'Point at the prepared sample and click or press E to pick it up.',
    insert:'At the bridge: press E to lower the sample into the core.',
    coolingPlace:carried?'Keep the sample submerged. Press 4 for the cooling area, then E to place it.':'Press E near the bridge to retrieve the sample for cooling.',
    complete:'Iron Wire experiment complete. Esc opens the menu; reset to repeat.'})[stage] || 'E: show current experiment question or instructions';
}
function closeQuiz(){opened=false;$('quiz').hidden=true;$('enter').hidden=false;keys.clear();}
function resumeScene(){opened=false;$('quiz').hidden=true;keys.clear();if(!renderer.xr.isPresenting)controls.lock();}
function advance(){stage=nextStage(stage);accepted=false;updateVisibility();}
function showMessage(title,body){$('question').textContent=title;$('feedback').textContent=body;$('next').hidden=false;}
function renderQuestion(){
  $('answers').replaceChildren();$('feedback').textContent='';$('next').hidden=true;
  $('chart').hidden=true;$('export').hidden=true;accepted=false;
  if(/^q[1-8]$/.test(stage)){
    const q=data.questions[stage.slice(1)];$('question').textContent=q.prompt;
    for(const option of q.options){
      const button=document.createElement('button');button.textContent=option.label;
      button.addEventListener('click',()=>{
        if(accepted)return;accepted=option.id===q.correct;
        $('feedback').textContent=option.hint || (accepted?'Correct!':'Try another answer.');
        $('next').hidden=!accepted;
        if(accepted)for(const btn of $('answers').children)btn.disabled=true;
      });$('answers').append(button);
    }return;
  }
  if(stage==='intro')showMessage('Iron Wire Experiment',data.instructions.ExperimentDescription);
  else if(stage==='inserted')showMessage('Sample inserted',"Excellent! The sample is now inside the core, and we're ready to irradiate the sample. Press 'Continue' to proceed.");
  else if(stage==='coolingIntro')showMessage('Sample cooling',data.instructions.CoolingBody);
  else if(stage==='coolingReady')showMessage('Sample cooldown',data.instructions.WaitForCoolingBody);
  else if(stage==='irradiation'||stage==='cooling'){
    $('question').textContent=stage==='irradiation'?'Irradiation observation':'Sample cooldown';
    $('chart').hidden=false;$('export').hidden=false;drawChart();
    if(graph?.done)$('next').hidden=false;
  } else if(stage==='complete'){
    showMessage('Experiment complete',"You have now completed the experiment. Irradiation and cooling data can be downloaded below.");
    $('next').hidden=true;$('export').hidden=false;
  } else {$('question').textContent='Iron Wire experiment';$('feedback').textContent=message();}
}
function openQuiz(){
  if(opened||renderer.xr.isPresenting)return;
  opened=true;controls.unlock();keys.clear();$('enter').hidden=true;$('quiz').hidden=false;renderQuestion();
}
function startGraph(kind){
  graph={kind,seconds:0,total:kind==='irradiation'?1:120,scale:kind==='irradiation'?60:7000,done:false,
    start:kind==='cooling'?activityLevels(1):null};
  recordGraph(0);openQuiz();
}
function recordGraph(hours){
  graphRows.push({phase:graph.kind,hours,levels:activityLevels(hours,graph.start)});
}
function graphTick(dt){
  if(!graph||graph.done)return;
  graph.seconds+=dt;
  const h=Math.min(graph.total,simulationHours(graph.seconds,graph.scale));
  const last=graphRows.at(-1);
  if(!last||last.phase!==graph.kind||h-last.hours>=graph.total/300||h===graph.total)recordGraph(h);
  if(h>=graph.total){graph.done=true;if(opened)$('next').hidden=false;}
  if(opened&&performance.now()-lastChart>100){drawChart();lastChart=performance.now();}
}
function drawChart(){
  if(!graph)return;
  const canvas=$('chart'),ctx=canvas.getContext('2d');const w=canvas.width,h=canvas.height;
  const entries=graphRows.filter(r=>r.phase===graph.kind),colors=['#ffd166','#66d9ff','#ef8aff','#7de5a3'];
  const max=Math.max(1e-12,...entries.flatMap(r=>Object.values(r.levels)));
  ctx.fillStyle='#091c29';ctx.fillRect(0,0,w,h);ctx.font='14px system-ui';ctx.fillStyle='#e6f3ff';
  for(let i=0;i<=4;i++){
    const yy=35+i*(h-95)/4;ctx.strokeStyle='#344653';ctx.beginPath();ctx.moveTo(85,yy);ctx.lineTo(w-20,yy);ctx.stroke();
    ctx.fillText((max*(1-i/4)).toExponential(2),5,yy+5);
    ctx.fillText((graph.total*i/4).toFixed(graph.kind==='cooling'?0:2),85+i*(w-110)/4,h-38);
  }
  Object.keys(HALF_LIVES).forEach((isotope,i)=>{
    ctx.strokeStyle=colors[i];ctx.beginPath();entries.forEach((r,j)=>{
      const x=85+r.hours/graph.total*(w-110),y=35+(1-r.levels[isotope]/max)*(h-95);
      if(j)ctx.lineTo(x,y);else ctx.moveTo(x,y);
    });ctx.stroke();ctx.fillStyle=colors[i];ctx.fillText(isotope,100+i*125,h-10);
  });
  const time=entries.at(-1)?.hours||0;
  $('feedback').textContent=`${time.toFixed(2)} / ${graph.total} simulated hours · ${graph.done?'Complete — press Continue.':'Running…'} Activity level uses the original Blueprint formula (dimensionless).`;
}
function downloadData(){
  const lines=['phase,simulated_hours,Mn-54,Fe-59,Mn-56,Na-24'];
  for(const r of graphRows)lines.push([r.phase,r.hours,...Object.keys(HALF_LIVES).map(k=>r.levels[k])].join(','));
  const url=URL.createObjectURL(new Blob([lines.join('\n')],{type:'text/csv'}));
  const a=document.createElement('a');a.href=url;a.download='iron-wire-activity.csv';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
}
$('next').addEventListener('click',()=>{
  if(/^q/.test(stage)&&!accepted)return;
  if(['irradiation','cooling'].includes(stage)&&!graph?.done)return;
  advance();
  if(stage==='bridge'){
    paddle.position.copy(samplePoint);notice=data.instructions.Step1ConfirmationMessage;resumeScene();
  }else if(stage==='coolingPlace'){notice=data.instructions.CoolingBody;resumeScene();}
  else if(stage==='irradiation'||stage==='cooling'){
    // The assistant Blueprint passes fixed durations (1h,120h) and scales (60,7000).
    // Keep those source values; the accepted MCQ answers agree with them.
    opened=false;startGraph(stage);
  }else renderQuestion();
});
function horizontalDistance(a,b){return Math.hypot(a.x-b.x,a.z-b.z);}
function pickup(){
  carried=true;handController=null;notice='Sample picked up.';
  // The source rod is 16.5m long. Hide it only during desktop transport so it
  // cannot obscure the view; retain it when placed at bridge/core.
  paddle.getObjectByName('PaddleHandle').visible=false;
}
function putAt(position){carried=false;handController=null;scene.attach(paddle);paddle.position.copy(position);paddle.quaternion.identity();paddle.getObjectByName('PaddleHandle').visible=true;}
function interact(){
  if(!loaded||opened||renderer.xr.isPresenting)return;
  if(doors?.toggle(camera))return;
  const pos=currentPosition();
  if(stage==='bridge'){
    if(!carried){if(pos.distanceTo(paddle.position)<4)pickup();else notice='Move closer to the sample, or press 1 to return to the table.';}
    else if(pos.distanceTo(bridgePoint)<3){putAt(bridgePoint);advance();notice=data.instructions.InsertionBody;}
    else notice='Carry the sample to the bridge. Press 2 for the bridge shortcut.';
  }else if(stage==='insert'){
    if(horizontalDistance(pos,bridgePoint)<3){
      // core_sample_target was not retained as a named marker in the export.
      // Core1Trigger is used as the prototype insertion destination.
      putAt(corePoint);advance();openQuiz();
    }else notice='Return to the bridge (2) to insert the sample.';
  }else if(stage==='coolingPlace'){
    if(!carried){
      if(horizontalDistance(pos,bridgePoint)<3){pickup();notice='Sample retrieved. Move to the cooling area (4).';}
      else notice='Return to the bridge (2) to retrieve the sample.';
    }else if(horizontalDistance(pos,coolingPoint)<2.5){putAt(coolingPoint.clone().add(new THREE.Vector3(0,-1.5,0)));advance();openQuiz();}
    else notice='Move to a cooling location (4), then press E to place the sample.';
  }else if(stage!=='intro'||pos.distanceTo(samplePoint)<4)openQuiz();
}
$('close').addEventListener('click',closeQuiz);
$('export').addEventListener('click',downloadData);
$('reset').addEventListener('click',()=>{
  stage='intro';graph=null;graphRows.length=0;carried=false;opened=false;notice='';
  if(paddle){putAt(samplePoint);updateVisibility();}
  $('quiz').hidden=true;teleport('1');$('enter').hidden=false;
});
$('play').addEventListener('click',()=>{if(loaded&&!tutorial.isActive())controls.lock();});
controls.addEventListener('lock',()=>{$('enter').hidden=true;});
controls.addEventListener('unlock',()=>{keys.clear();if(!opened&&!renderer.xr.isPresenting)$('enter').hidden=false;});
window.addEventListener('blur',()=>keys.clear());
document.addEventListener('keydown',event=>{
  if(event.target.closest('input,textarea'))return;
  if(event.code==='Escape'&&opened){closeQuiz();return;}
  if(!controls.isLocked||opened||renderer.xr.isPresenting)return;
  keys.add(event.code);
  if(event.repeat)return;
  if(event.code==='KeyE'||event.code==='Space'){event.preventDefault();interact();}
  if(/^Digit[0-4]$/.test(event.code))teleport(event.code.slice(5));
});
document.addEventListener('keyup',event=>keys.delete(event.code));
renderer.domElement.addEventListener('click',()=>{
  if(!controls.isLocked||opened||!paddle||carried||stage!=='bridge')return;
  ray.setFromCamera(new THREE.Vector2(0,0),camera);ray.far=4;
  if(ray.intersectObject(paddle,true).length)interact();
});
addEventListener('resize',()=>{
  if(renderer.xr.isPresenting)return;
  camera.aspect=innerWidth/innerHeight;camera.updateProjectionMatrix();renderer.setSize(innerWidth,innerHeight);
});
renderer.xr.addEventListener('sessionstart',()=>{
  xrStart=camera.position.clone();controls.unlock();$('enter').hidden=true;$('quiz').hidden=true;
  tutorial.setXRMode(true);
  rig.position.set(0,0,0);rig.rotation.set(0,0,0);camera.position.set(0,0,0);camera.quaternion.identity();
  xrHands.start({x:xrStart.x,y:xrStart.y-1.65,z:xrStart.z});
});
renderer.xr.addEventListener('sessionend',()=>{
  xrHands.stop();tutorial.setXRMode(false);if(xrStart)place(xrStart,samplePoint);
  $('enter').hidden=tutorial.isActive();
});

const loader=new GLTFLoader();
loader.load(new URL('./models/vfnr-room.glb',document.baseURI).href,gltf=>{
  const room=gltf.scene;roomRoot=room;
  room.traverse(object=>{
    if(!object.isMesh)return;
    // Start-experiment actors contain highlight blocks, spheres and lines.
    // Their original runtime visibility/material logic is absent from the FBX.
    // Exclude only that named subtree, not generic cubes used by real fixtures.
    let ancestor=object;
    while(ancestor && ancestor!==room){
      if(/^BP_StartExperiment/.test(ancestor.name)){
        object.visible=false;
        return;
      }
      ancestor=ancestor.parent;
    }
    object.castShadow=false;object.receiveShadow=false;
    const materials=Array.isArray(object.material)?object.material:[object.material];
    for(const mat of materials){if(mat)mat.side=THREE.DoubleSide;}
    meshes.push(object);
  });
  scene.add(room);room.updateMatrixWorld(true);
  // Missing Unreal material maps cannot be reconstructed from this export.
  // Transparent water/glass must not act as a floor or a solid wall.
  for(const object of meshes){
    const materials=Array.isArray(object.material)?object.material:[object.material];
    object.userData.nonSolid=materials.every(m=>/water|glass|trigger|indicator/i.test(m?.name||''));
  }
  doors=setupDoors(room,scene,meshes);
  walker=createWalker(camera,meshes);
  const path=room.getObjectByName('Path_ExpRoom_to_Bridge');if(path)pathNodes.push(path);
  for(const name of ['CoolingDropoffArrow','CoolingDropoffArrow2']){const n=room.getObjectByName(name);if(n)coolingNodes.push(n);}
  updateVisibility();
  // Prefer the actual marker positions retained from the Unreal scene.
  for(const [name,dest] of [['IronWireSampleSpawnLocation',samplePoint],['IronWire_SampleBridgeLocator',bridgePoint]]){
    const node=room.getObjectByName(name);if(node)node.getWorldPosition(dest);
  }
  start.copy(samplePoint).add(new THREE.Vector3(-1.3,.7,-1.15));
  place(start,samplePoint.clone().add(new THREE.Vector3(0,.6,0)));
  loader.load(new URL('./models/sample-paddle.glb',document.baseURI).href,asset=>{
    paddle=asset.scene;paddle.name='BP_SamplePaddle';scene.add(paddle);paddle.position.copy(samplePoint);
    updateVisibility();loaded=true;$('play').disabled=false;
    $('load').textContent='Room and original paddle loaded. Enter scene, then press E to begin the Iron Wire activity.';
  },undefined,error=>{console.error(error);$('load').textContent='Paddle load failed. Copy public/models/sample-paddle.glb from the update, then refresh.';});
  $('load').textContent='Environment loaded. Loading original paddle…';
  document.querySelector('#vr').append(VRButton.createButton(renderer,{requiredFeatures:['hand-tracking']}));
},progress=>{
  if(progress.total)$('load').textContent='Loading environment: '+Math.round(progress.loaded/progress.total*100)+'%';
},error=>{
  console.error(error);$('load').textContent='Could not load models/vfnr-room.glb. Check first-asset/public/models and refresh.';
  $('hud').textContent='Environment load failed.';
});
function move(delta) {
  camera.getWorldDirection(direction);direction.y=0;direction.normalize();
  right.crossVectors(direction,camera.up).normalize();movement.set(0,0,0);
  if(keys.has('KeyW'))movement.add(direction);
  if(keys.has('KeyS'))movement.sub(direction);
  if(keys.has('KeyD'))movement.add(right);
  if(keys.has('KeyA'))movement.sub(right);
  if(movement.lengthSq())movement.normalize().multiplyScalar((keys.has('ShiftLeft')?2.5:1.65)*delta);
  walker?.move(movement);
}
let last=performance.now();
renderer.setAnimationLoop((now,frame)=>{
  const elapsed=Math.max(0,(now-last)/1000),delta=Math.min(elapsed,.04);last=now;
  if(loaded&&!opened&&!tutorial.isActive()&&!renderer.xr.isPresenting&&controls.isLocked)move(delta);
  if(renderer.xr.isPresenting)xrHands.update(now,frame);
  doors?.update(delta);
  graphTick(elapsed);
  if(loaded){
    if(carried&&paddle){
      camera.getWorldDirection(direction);
      paddle.position.copy(camera.position).addScaledVector(direction,1.2);paddle.position.y-=.75;
    }
    $('hud').textContent=renderer.xr.isPresenting?'Headset environment preview — complete activity is currently available on desktop':
      (doors?.aimed(camera)?'E: open / close door':message())+'\nWASD: move · Mouse: look · E/Space: interact · 1: table · 2: bridge · 3: core · 4: cooling · Esc: menu';
    $('task').textContent=notice||message();
  }
  renderer.render(scene,camera);
});
